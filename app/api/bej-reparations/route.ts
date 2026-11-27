import { inspectionCycle, type Phase } from "../../lib/workshop-inspections";
import { randomBytes, createHash } from "node:crypto";
import { env } from "../../../server/runtime";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { getWorkshopAccess } from "../../lib/workshop-access";
import { changeRepair, openRepair, publicRepair, RepairError, uuidOK, type Repair } from "../../lib/bej-repairs";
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
  if (!access) throw new RepairError(403,"Atelier réservé au propriétaire d’un atelier électronique actif.");
  return access;
};
function fail(error:unknown) {
  if(error instanceof RepairError) return json({error:error.message},error.code);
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
    const {owner,actor,stock} = await auth();
    const time=new Date().toISOString(), conn=env.DB;
    if (body.action === "add-model" || body.action === "save-part") {
      if (body.action === "add-model") addModel(conn,owner,body.brand,body.model);
      else savePart(conn,owner,stock,body);
      return json({models:listModels(conn,owner), products:stock, parts:listParts(conn,owner)});
    }
    if (!uuidOK(body.id)) return json({error:"Identifiant invalide."},400);
    const select=conn.prepare("SELECT payload, rev FROM bej_repairs WHERE owner = ? AND id = ?");
    const row=await select.bind(owner,body.id).first<Row>();
    if (body.action === "depot") {
      if (row) return json({repair:JSON.parse(row.payload)});
      const deviceModel = body.deviceModel ? listModels(conn,owner).find(model => model.id === body.deviceModel) : undefined;
      if (body.deviceModel && !deviceModel) return json({error:"Choisissez un modèle de cette boutique."},400);
      const detail = typeof body.device === "string" ? body.device.trim() : "";
      const device = deviceModel ? deviceModel.brand + " " + deviceModel.model + (detail ? " · " + detail : "") : body.device;
      const repair={...openRepair({...body,device},randomBytes(16).toString("hex"),actor,time,deviceModel ? 245 : 100),inspectionRequired:true,...(deviceModel ? {deviceModel} : {})};
      await conn.prepare("INSERT OR IGNORE INTO bej_repairs (owner,id,token_hash,rev,payload,updated) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM bej_repairs WHERE owner = ?) < 200").bind(owner,repair.id,tokenHash(repair.token),repair.rev,JSON.stringify(repair),time,owner).run();
      const stored=await select.bind(owner,repair.id).first<Row>();
      return stored ? json({repair:JSON.parse(stored.payload)},201) : json({error:"Dépôt non enregistré : vérifiez le nombre de dossiers avant de réessayer."},409);
    }
    if (body.action !== "statut") return json({error:"Action inconnue."},400);
    if (!row) return json({error:"Dossier introuvable."},404);
    const current=JSON.parse(row.payload) as Repair;
    const repair=changeRepair(current,body,actor,time);
    if (repair===current) return json({repair});
    const phase:Phase|null=repair.status==="reparation"?"reception":
      ["restitue","sansReparation"].includes(repair.status)?"restitution":null;
    if(current.inspectionRequired&&phase){
      const approved=await conn.prepare("SELECT 1 FROM workshop_device_inspections WHERE owner=? AND repair_id=? AND phase=? AND cycle=? AND validated_at IS NOT NULL")
        .bind(owner,repair.id,phase,inspectionCycle(phase,current.events)).first();
      if(!approved)return json({error:phase==="reception"?"Validez d’abord les contrôles de réception avant d’intervenir.":"Validez d’abord les contrôles après la dernière intervention, avant la restitution."},409);
    }

    const changed=await conn.prepare("UPDATE bej_repairs SET payload=?, rev=?, updated=? WHERE owner=? AND id=? AND rev=?").bind(JSON.stringify(repair),repair.rev,time,owner,repair.id,current.rev).run();
    return changed.meta.changes===1 ? json({repair}) : json({error:"Ce dossier a changé. Actualisez avant de réessayer."},409);
  } catch(e) { return fail(e); }
}
