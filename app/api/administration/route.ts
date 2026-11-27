import { env } from "../../../server/runtime.ts";
import { isAdminUserId } from "../../lib/admin";
import { clean, denied, platformAdmin, privateJson, readAction } from "../../lib/platform-backoffice";

export async function GET(request:Request) {
  const actor=await platformAdmin();
  if(!actor) return denied();
  const input=new URL(request.url).searchParams;
  const section=input.get("section");
  const query=clean(input.get("q"),100);
  const search="%"+query.replace(/[\\%_]/g,"\\$&")+"%";
  const raw=Number(input.get("page")||0);
  const offset=Number.isInteger(raw)&&raw>=0 ? Math.min(10000,raw)*40 : 0;
  const db=env.DB;
  if(section==="boutiques") {
    const {results}=await db.prepare(`SELECT s.owner_id AS id, s.owner_email AS email, json_extract(s.payload,'$.shop.name') AS name, json_extract(s.payload,'$.shop.activity') AS activity, s.updated_at AS updated
      FROM user_snapshots s WHERE json_type(s.payload,'$.shop')='object' AND (s.owner_email LIKE ? ESCAPE '\\' OR json_extract(s.payload,'$.shop.name') LIKE ? ESCAPE '\\')
      ORDER BY s.updated_at DESC,s.owner_id LIMIT 40 OFFSET ?`).bind(search,search,offset).all();
    return privateJson({rows:results});
  }
  if(section==="comptes") {
    const {results}=await db.prepare(`SELECT u.id,u.name,u.email,u.created_at AS created,CASE WHEN b.user_id IS NULL THEN 0 ELSE 1 END AS suspended
      FROM local_users u LEFT JOIN platform_suspensions b ON b.user_id=u.id
      WHERE u.email LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\' ORDER BY u.created_at DESC,u.id LIMIT 40 OFFSET ?`).bind(search,search,offset).all<{id:string;email:string;name:string;created:string;suspended:number}>();
    return privateJson({rows:results.map(row=>({...row,admin:isAdminUserId(row.id)}))});
  }
  if(section!=="activite") return privateJson({error:"Section inconnue."},400);
  const [shops,accounts,events,types,audit]=await Promise.all([
    db.prepare("SELECT count(*) AS n FROM user_snapshots WHERE json_type(payload,'$.shop')='object'").first(),
    db.prepare("SELECT count(*) AS n FROM local_users").first(),
    db.prepare("SELECT count(*) AS n,count(DISTINCT owner_id) AS active FROM transaction_events WHERE created_at>=datetime('now','-7 days')").first(),
    db.prepare("SELECT event_type AS type,count(*) AS n FROM transaction_events WHERE created_at>=datetime('now','-7 days') GROUP BY event_type ORDER BY n DESC").all(),
    db.prepare("SELECT a.action,a.created_at AS date,u.email AS actor,COALESCE(v.email,i.email,json_extract(a.detail,'$.email')) AS target,json_extract(a.detail,'$.reason') AS reason FROM platform_admin_audit a LEFT JOIN local_users u ON u.id=a.actor_id LEFT JOIN local_users v ON v.id=a.target_id LEFT JOIN beta_invites i ON i.admin_ref=a.target_id ORDER BY a.id DESC LIMIT 40").all(),
  ]);
  return privateJson({shops,accounts,events,types:types.results,audit:audit.results});
}

export async function PATCH(request:Request) {
  const actor=await platformAdmin();
  if(!actor) return denied();
  const body=await readAction(request);
  const id=clean(body?.id,100),reason=clean(body?.reason,220);
  if(!id||reason.length<8||!(body?.action==="suspend"||body?.action==="restore")) return privateJson({error:"Compte, action ou motif invalide (8 caractères minimum)."},400);
  if(isAdminUserId(id)) return privateJson({error:"Un administrateur ne peut pas être suspendu ici."},403);
  const db=env.DB;
  if(!await db.prepare("SELECT 1 FROM local_users WHERE id=?").bind(id).first()) return privateJson({error:"Compte introuvable."},404);
  const change=body.action==="suspend";
  // Each mutation and its audit are committed in one SQLite transaction.
  const conn=db.connection;
  conn.exec("BEGIN IMMEDIATE");
  try {
    const op=change ? conn.prepare("INSERT OR IGNORE INTO platform_suspensions(user_id,reason) VALUES(?,?)").run(id,reason) :
      conn.prepare("DELETE FROM platform_suspensions WHERE user_id=?").run(id);
    if(op.changes!==1) {conn.exec("ROLLBACK");return privateJson({error:"Le compte est déjà dans cet état."},409);}
    if(change)conn.prepare("DELETE FROM local_sessions WHERE user_id=?").run(id);
    conn.prepare("INSERT INTO platform_admin_audit(actor_id,target_id,action,detail) VALUES(?,?,?,?)")
      .run(actor.userId,id,change?"Compte suspendu":"Compte réactivé",JSON.stringify({reason}));
    conn.exec("COMMIT");
  } catch(error) {conn.exec("ROLLBACK");throw error;}
  return privateJson({ok:true});
}
