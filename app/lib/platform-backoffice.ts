import { env } from "../../server/runtime.ts";
import { isAdminUserId } from "./admin";
import { getChatGPTUser } from "../chatgpt-auth";
import { isSameOrigin } from "./local-auth";
import { readBoundedBody } from "./upload-guard";

export const privateJson = (data:unknown,status=200) =>
  Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export const denied = () => privateJson({error:"Accès réservé à l’administration Barrafort."},403);
export async function platformAdmin() {
  const user=await getChatGPTUser();
  return user?.authProvider==="local" && isAdminUserId(user.userId) ? user : null;
}
export async function readAction(request:Request) {
  if(!isSameOrigin(request)) return null;
  const raw=await readBoundedBody(request,4096,0);
  if(raw.status!=="ok") return null;
  try { const body=JSON.parse(new TextDecoder().decode(raw.bytes));
    return body && typeof body==="object" && !Array.isArray(body) ? body as Record<string,unknown> : null;
  } catch { return null; }
}
export const auditWrite=(actor:string,target:string,action:string,detail:unknown)=>
  env.DB.prepare("INSERT INTO platform_admin_audit(actor_id,target_id,action,detail) VALUES(?,?,?,?)")
    .bind(actor,target,action,JSON.stringify(detail));
export const clean=(x:unknown,max:number)=>typeof x==="string" && x.trim().length<=max ? x.trim() : "";
