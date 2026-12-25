import { inspectionCycle, type Phase } from "../../lib/workshop-inspections";
import { randomBytes, createHash } from "node:crypto";
import { env } from "../../../server/runtime";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { getWorkshopAccess } from "../../lib/workshop-access";
import { isDeviceCategory } from "../../lib/device-catalog";
import { changeRepair, openRepair, paymentMethod, publicRepair, RepairError, takePart, uuidOK, type Repair } from "../../lib/bej-repairs";
import { partsCost, repairSale, stockOf, withPartTaken, withSale, type ShopCopy } from "../../lib/workshop-ledger";
import { archiveStatements } from "../../lib/sales-archive";
import { recentSales } from "../../lib/sales-window";
import { appendAccessAudit } from "../../lib/access-audit";
import { withKeyLock } from "../../../server/locks.ts";
import { addModel, listModels, listParts, savePart } from "../../lib/workshop-parts-store";
import { readBoundedBody } from "../../lib/upload-guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const json = (data:unknown,status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
type Row = { payload:string; rev:number };
const tokenHash = (t:string) => createHash("sha256").update(t).digest("hex");
const auth = async () => {
  const user = await getChatGPTUser();
  if (!user) throw new RepairError(401,"Connectez-vous pour ouvrir l’atelier.");
  const access = await getWorkshopAccess(user);
  if (!access) throw new RepairError(403,"Atelier réservé au propriétaire d’un atelier électronique actif et aux membres de son équipe autorisés « Réparation / SAV ».");
  return access;
};
function fail(error:unknown) {
  if(error instanceof RepairError) return json({error:error.message},error.code);
  if(error instanceof Error && error.message==="operation_busy") return json({error:"Boutique occupée : réessayez dans un instant."},503);
  return json({error:"Service indisponible. Vérifiez avant de relancer."},500);
}
export async function GET(request:Request) {
  try {
    const {owner,stock} = await auth();
    const {results: rows} = await env.DB.prepare("SELECT payload, rev FROM bej_repairs WHERE owner = ? ORDER BY updated DESC LIMIT 200").bind(owner).all<Row>();
    const repairs = rows.map(row=>JSON.parse(row.payload));
    if (new URL(request.url).searchParams.get("catalog") !== "1") return json({repairs});
    return json({repairs, models:listModels(env.DB,owner), products:stock, parts:listParts(env.DB,owner)});
  } catch(e) { return fail(e); }
}
export async function POST(request:Request) {
  try {
    if (!isSameOrigin(request)) return json({error:"Requête refusée."},403);
    let body:Record<string,unknown>;
    try {
      const raw=await readBoundedBody(request,8192,0);
      if (raw.status !== "ok") throw new Error(); body=JSON.parse(new TextDecoder().decode(raw.bytes));
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    } catch { return json({error:"Données non valides."},400); }
    if (body.action === "suivi") {
      if (typeof body.token !== "string" || !/^[0-9a-f]{32}$/.test(body.token)) return json({error:"Code de suivi introuvable."},404);
      const row = await env.DB.prepare("SELECT payload FROM bej_repairs WHERE token_hash = ?").bind(tokenHash(body.token)).first<Row>();
      return row ? json(publicRepair(JSON.parse(row.payload))) : json({error:"Code de suivi introuvable."},404);
    }
    const access = await auth();
    const {owner,actor,stock} = access;
    // A member using the workshop through a temporary right leaves a trace in the access report.
    const traceGrant = async (area:string) => { for (const grantId of access.grantIds) await appendAccessAudit({ownerId:owner,memberId:access.memberId,subjectUserId:access.userId,actorUserId:access.userId,actorEmail:access.email,action:"temporary_privilege_used",permissionKey:"manageRepairs",grantId,after:{area},reason:"Utilisation de l’atelier"}); };
    const time=new Date().toISOString(), conn=env.DB;
    if (body.action === "add-model" || body.action === "save-part") {
      if (body.action === "add-model") addModel(conn,owner,body.brand,body.model,body.category ?? "mobile");
      else savePart(conn,owner,stock,body);
      await traceGrant("catalogue atelier");
      return json({models:listModels(conn,owner), products:stock, parts:listParts(conn,owner)});
    }
    if (!uuidOK(body.id)) return json({error:"Identifiant invalide."},400);
    const select=conn.prepare("SELECT payload, rev FROM bej_repairs WHERE owner = ? AND id = ?");
    if (body.action === "depot") {
      const row=await select.bind(owner,body.id).first<Row>();
      if (row) return json({repair:JSON.parse(row.payload)});
      const deviceModel = body.deviceModel ? listModels(conn,owner).find(model => model.id === body.deviceModel) : undefined;
      if (body.deviceModel && !deviceModel) return json({error:"Choisissez un modèle de cette boutique."},400);
      const detail = typeof body.device === "string" ? body.device.trim() : "";
      const device = deviceModel ? deviceModel.brand + " " + deviceModel.model + (detail ? " · " + detail : "") : body.device;
      const category = deviceModel?.category ?? (isDeviceCategory(body.category) ? body.category : undefined);
      const repair={...openRepair({...body,device},randomBytes(16).toString("hex"),actor,time,deviceModel ? 245 : 100),inspectionRequired:true,...(deviceModel ? {deviceModel} : {}),...(category ? {category} : {})};
      await conn.prepare("INSERT OR IGNORE INTO bej_repairs (owner,id,token_hash,rev,payload,updated) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM bej_repairs WHERE owner = ?) < 200").bind(owner,repair.id,tokenHash(repair.token),repair.rev,JSON.stringify(repair),time,owner).run();
      const stored=await select.bind(owner,repair.id).first<Row>();
      if (stored) await traceGrant("dépôt");
      return stored ? json({repair:JSON.parse(stored.payload)},201) : json({error:"Dépôt non enregistré : vérifiez le nombre de dossiers avant de réessayer."},409);
    }
    if (body.action !== "statut" && body.action !== "piece") return json({error:"Action inconnue."},400);
    // Stock and cash changes rewrite the shop copy: same lock as /api/sync, one transaction.
    return await withKeyLock(`sync:${owner}`, async () => {
      const row=await select.bind(owner,body.id).first<Row>();
      if (!row) return json({error:"Dossier introuvable."},404);
      const current=JSON.parse(row.payload) as Repair;
      const shopRow=await conn.prepare("SELECT payload, updated_at FROM user_snapshots WHERE owner_id = ?").bind(owner).first<{payload:string;updated_at:string}>();
      if (!shopRow) return json({error:"Boutique introuvable."},404);
      let copy=JSON.parse(shopRow.payload) as ShopCopy;
      const savedAt=new Date(Math.max(Date.parse(time), Date.parse(shopRow.updated_at) + 1 || 0)).toISOString();
      const updateRepair=(repair:Repair)=>conn.prepare("UPDATE bej_repairs SET payload=?, rev=?, updated=? WHERE owner=? AND id=? AND rev=?").bind(JSON.stringify(repair),repair.rev,time,owner,repair.id,current.rev);
      const updateCopy=()=>conn.prepare("UPDATE user_snapshots SET payload=?, updated_at=? WHERE owner_id=?").bind(JSON.stringify(copy),savedAt,owner);
      const commit=async (statements:ReturnType<typeof updateRepair>[])=>{
        try { await conn.batch(statements,0); return true; }
        catch(e) { if (e instanceof Error && e.message==="required_statement_no_change") return false; throw e; }
      };

      if (body.action === "piece") {
        const productId = typeof body.productId === "number" ? body.productId : Number.NaN;
        const before = stockOf(copy,productId);
        const repair=takePart(current,body,before,actor,time);
        if (repair===current) return json({repair});
        const part=repair.parts![repair.parts!.length-1];
        copy=withPartTaken(copy,part.productId,part.qty);
        if (!await commit([updateRepair(repair),updateCopy()])) return json({error:"Ce dossier a changé. Actualisez avant de réessayer."},409);
        await appendAccessAudit({ownerId:owner,memberId:access.memberId,subjectUserId:access.userId,actorUserId:access.userId,actorEmail:access.email,action:"stock_adjusted",
          reason:"Pièce utilisée en réparation · " + repair.device.slice(0,80),after:[{product:part.name,before:before!.stock,after:before!.stock-part.qty,delta:-part.qty}],metadata:{repairId:repair.id,role:access.role,actorName:actor,savedAt}});
        await traceGrant("pièce utilisée");
        return json({repair,stock:stockOf(copy,part.productId)});
      }

      const repair=changeRepair(current,body,actor,time);
      if (repair===current) return json({repair});
      const phase:Phase|null=repair.status==="reparation"?"reception":
        ["restitue","sansReparation"].includes(repair.status)?"restitution":null;
      if(current.inspectionRequired&&phase){
        const approved=await conn.prepare("SELECT 1 FROM workshop_device_inspections WHERE owner=? AND repair_id=? AND phase=? AND cycle=? AND validated_at IS NOT NULL")
          .bind(owner,repair.id,phase,inspectionCycle(phase,current.events)).first();
        if(!approved)return json({error:phase==="reception"?"Validez d’abord les contrôles de réception avant d’intervenir.":"Validez d’abord les contrôles après la dernière intervention, avant la restitution."},409);
      }
      // Handing back against payment records the sale in the cash register.
      if (repair.status==="restitue" && repair.paid>0) {
        if (!access.canCollect) return json({error:"Encaisser le règlement demande l’accès à la caisse. Faites restituer l’appareil par une personne autorisée à encaisser."},403);
        const method=paymentMethod(body.method);
        const sale=repairSale(repair,method,time,partsCost(copy,repair));
        const paidRepair:Repair={...repair,sale:{id:sale.id,method,amount:sale.total,at:time}};
        copy=withSale(copy,sale);
        if (Array.isArray(copy.sales)) copy.sales=recentSales(copy.sales);
        const shopName=String(copy.shop?.name || access.shopName).slice(0,160), currency=String(copy.shop?.currency || access.currency).slice(0,12);
        const receipt=conn.prepare("INSERT INTO receipt_qr_catalog(qr_token, owner_id, receipt_id, shop_name, currency, total, payment_method, items_json, cancelled, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, 0, ?, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING")
          .bind(sale.qrToken,owner,sale.id,shopName,currency,sale.total,method,JSON.stringify(sale.items.map(({name,qty,price})=>({name,qty,price}))),time);
        if (!await commit([updateRepair(paidRepair),updateCopy(),...archiveStatements(owner,[sale],savedAt),receipt])) return json({error:"Ce dossier a changé. Actualisez avant de réessayer."},409);
        await traceGrant("restitution encaissée");
        return json({repair:paidRepair});
      }
      if (!await commit([updateRepair(repair)])) return json({error:"Ce dossier a changé. Actualisez avant de réessayer."},409);
      await traceGrant("statut " + repair.status);
      return json({repair});
    });
  } catch(e) { return fail(e); }
}
