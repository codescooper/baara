import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isAdminUserId } from "../../lib/admin";
import { createInviteCode, hashInviteCode } from "../../lib/beta-invites";
import { normalizeEmail } from "../../lib/local-auth";
import { auditWrite, privateJson, readAction } from "../../lib/platform-backoffice";

export async function GET() {
  const user = await getChatGPTUser();
  if (!user || !isAdminUserId(user.userId)) return privateJson({ error: "Accès réservé" },403);
  const result = await env.DB.prepare(`SELECT admin_ref AS id,email,expires_at,created_at,used_at,
    CASE WHEN used_by IS NOT NULL THEN 'used' WHEN revoked_at IS NOT NULL THEN 'revoked'
    WHEN expires_at<=CURRENT_TIMESTAMP THEN 'expired' ELSE 'unused' END AS status
    FROM beta_invites ORDER BY created_at DESC,admin_ref LIMIT 100`).all();
  return privateJson({invites:result.results});
}
export async function POST(request: Request) {
  const user=await getChatGPTUser();
  if(!user||!isAdminUserId(user.userId))return privateJson({error:"Accès réservé"},403);
  const body=await readAction(request);
  const email=typeof body?.email==="string"?normalizeEmail(body.email):"";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>160)return privateJson({error:"Adresse e-mail invalide"},400);
  const code=createInviteCode(),hash=await hashInviteCode(code),id=crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO beta_invites(code_hash,email,created_by,expires_at,admin_ref) VALUES(?,?,?,datetime('now', '+14 days'),?)").bind(hash,email,user.userId,id),
    auditWrite(user.userId,id,"Invitation créée",{email}),
  ]);
  return privateJson({code,email,expiresInDays:14},201);
}
export async function DELETE(request: Request) {
  const user=await getChatGPTUser();
  if(!user||!isAdminUserId(user.userId))return privateJson({error:"Accès réservé"},403);
  const body=await readAction(request);
  const id=typeof body?.id==="string"?body.id:"";
  if(!/^[0-9a-f-]{32,36}$/.test(id))return privateJson({error:"Invitation invalide"},400);
  try{
    await env.DB.batch([
      env.DB.prepare("UPDATE beta_invites SET revoked_at=CURRENT_TIMESTAMP,expires_at=CURRENT_TIMESTAMP WHERE admin_ref=? AND used_by IS NULL AND revoked_at IS NULL AND expires_at>CURRENT_TIMESTAMP").bind(id),
      auditWrite(user.userId,id,"Invitation révoquée",{}),
    ],0);
  }catch(error) {
    if(error instanceof Error&&error.message==="required_statement_no_change")return privateJson({error:"Invitation introuvable, déjà utilisée, expirée ou révoquée."},409);
    throw error;
  }
  return privateJson({ok:true});
}
