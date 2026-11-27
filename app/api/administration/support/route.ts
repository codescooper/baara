import { env } from "../../../../server/runtime.ts";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { getShopAccess,isShopAccessDenied } from "../../../lib/shop-access";
import { auditWrite,clean,denied,platformAdmin,privateJson,readAction } from "../../../lib/platform-backoffice";
import { withKeyLock } from "../../../../server/locks.ts";

type Case={id:string;owner_id:string;requested_by:string;before_name:string;after_name:string;reason:string;status:string;created_at:string;expires_at:string|null};
const cases="SELECT id,owner_id,requested_by,before_name,after_name,reason,status,created_at,expires_at FROM platform_support_cases";
async function shopOwner() {
  const user=await getChatGPTUser();
  if(!user) return null;
  const access=await getShopAccess(user);
  return !isShopAccessDenied(access)&&access.role==="owner"&&access.ownerId===user.userId ? user : null;
}
const response=(rows:Case[])=>privateJson({rows:rows.map(row=>({id:row.id,before_name:row.before_name,after_name:row.after_name,reason:row.reason,expires_at:row.expires_at,status:row.status==="approved"&&row.expires_at&&Date.parse(row.expires_at)<=Date.now()?"expired":row.status}))});
export async function GET(request:Request) {
  const ownerMode=new URL(request.url).searchParams.get("mode")==="owner";
  const user=ownerMode?await shopOwner():await platformAdmin();
  if(!user)return denied();
  const stmt=ownerMode?env.DB.prepare(cases+" WHERE owner_id=? ORDER BY created_at DESC LIMIT 50").bind(user.userId):
    env.DB.prepare(cases+" WHERE requested_by=? ORDER BY created_at DESC LIMIT 100").bind(user.userId);
  return response((await stmt.all<Case>()).results);
}
export async function POST(request:Request) {
  const body=await readAction(request);
  if(!body)return privateJson({error:"Requête invalide."},400);
  const action=body.action;
  const db=env.DB;
  if(action==="request") {
    const admin=await platformAdmin();
    if(!admin)return denied();
    const owner=clean(body.owner,100),name=clean(body.name,100),reason=clean(body.reason,220);
    if(!owner||name.length<2||reason.length<8)return privateJson({error:"Nom ou motif invalide (8 caractères minimum pour le motif)."},400);
    const shop=await db.prepare("SELECT json_extract(payload,'$.shop.name') AS name FROM user_snapshots WHERE owner_id=?").bind(owner).first<{name:string|null}>();
    if(!shop?.name)return privateJson({error:"Boutique introuvable."},404);
    if(shop.name===name)return privateJson({error:"Aucune modification proposée."},409);
    const id=crypto.randomUUID();
    await db.batch([
      db.prepare("INSERT INTO platform_support_cases(id,owner_id,requested_by,before_name,after_name,reason) VALUES(?,?,?,?,?,?)")
        .bind(id,owner,admin.userId,shop.name,name,reason),
      auditWrite(admin.userId,owner,"Correction proposée",{id,reason}),
    ]);
    return privateJson({ok:true},201);
  }
  const id=clean(body.id,100);
  if(!id)return privateJson({error:"Demande introuvable."},404);
  if(action==="approve"||action==="decline") {
    const owner=await shopOwner();
    if(!owner)return denied();
    const conn=db.connection;
    conn.exec("BEGIN IMMEDIATE");
    try {
      const out=conn.prepare("UPDATE platform_support_cases SET status=?,expires_at=? WHERE id=? AND owner_id=? AND (status='pending' OR (status='approved' AND ?='declined'))")
        .run(action==="approve"?"approved":"declined",action==="approve"?new Date(Date.now()+30*60000).toISOString():null,id,owner.userId,action==="approve"?"approved":"declined");
      if(out.changes!==1){conn.exec("ROLLBACK");return privateJson({error:"Demande indisponible ou déjà traitée."},409);}
      conn.prepare("INSERT INTO platform_admin_audit(actor_id,target_id,action,detail) VALUES(?,?,?,?)")
        .run(owner.userId,owner.userId,action==="approve"?"Correction autorisée":"Correction refusée ou révoquée",JSON.stringify({id}));
      conn.exec("COMMIT");
    }catch(error){conn.exec("ROLLBACK");throw error;}
    return privateJson({ok:true});
  }
  if(action!=="apply")return privateJson({error:"Action inconnue."},400);
  const admin=await platformAdmin();
  if(!admin)return denied();
  const target=await db.prepare(cases+" WHERE id=? AND requested_by=?").bind(id,admin.userId).first<Case>();
  if(!target)return privateJson({error:"Demande introuvable."},404);
  return withKeyLock("sync:"+target.owner_id,async()=>{
    const conn=db.connection;
    conn.exec("BEGIN IMMEDIATE");
    try {
      const now=new Date().toISOString();
      const grant=conn.prepare(cases+" WHERE id=? AND status='approved' AND expires_at>? AND requested_by=?").get(id,now,admin.userId) as Case|undefined;
      if(!grant){conn.exec("ROLLBACK");return privateJson({error:"Accord absent, expiré, révoqué ou déjà utilisé."},409);}
      const old=conn.prepare("SELECT updated_at FROM user_snapshots WHERE owner_id=?").get(grant.owner_id);
      const savedAt=new Date(Math.max(Date.now(),Date.parse(String(old?.updated_at))+1||0)).toISOString();
      const update=conn.prepare("UPDATE user_snapshots SET payload=json_set(payload,'$.shop.name',?),updated_at=? WHERE owner_id=? AND json_extract(payload,'$.shop.name')=?")
        .run(grant.after_name,savedAt,grant.owner_id,grant.before_name);
      if(update.changes!==1){conn.exec("ROLLBACK");return privateJson({error:"Le nom de la boutique a changé depuis la demande. Demandez un nouvel accord."},409);}
      // The public QR identifiers stay unchanged; only their displayed name follows the correction.
      conn.prepare("UPDATE product_qr_catalog SET shop_name=?,updated_at=CURRENT_TIMESTAMP WHERE owner_id=?").run(grant.after_name,grant.owner_id);
      conn.prepare("UPDATE receipt_qr_catalog SET shop_name=?,updated_at=CURRENT_TIMESTAMP WHERE owner_id=?").run(grant.after_name,grant.owner_id);
      conn.prepare("UPDATE platform_support_cases SET status='applied' WHERE id=?").run(id);
      conn.prepare("INSERT INTO platform_admin_audit(actor_id,target_id,action,detail) VALUES(?,?,?,?)")
        .run(admin.userId,grant.owner_id,"Nom de boutique corrigé",JSON.stringify({id,before:grant.before_name,after:grant.after_name,reason:grant.reason}));
      conn.exec("COMMIT");
    }catch(error){conn.exec("ROLLBACK");throw error;}
    return privateJson({ok:true});
  });
}
