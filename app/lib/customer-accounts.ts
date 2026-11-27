import {randomBytes} from "node:crypto";
import type {LocalDatabase} from "../../server/sqlite.ts";
import {hashPassword,hashSessionToken,randomHex,secureEqual} from "./auth-crypto.ts";
import {CustomerProblem} from "./customer-ledger.ts";
export const clientCookie="barafor-customer-session";
const cookieAttrs=()=>"; Path=/; HttpOnly; SameSite=Strict"+(process.env.NODE_ENV==="production"?"; Secure":"");
export const clientSessionCookie=(value:string)=>clientCookie+"="+value+cookieAttrs()+"; Max-Age="+(7*86400);
export const clearedClientSessionCookie=()=>clientCookie+"="+cookieAttrs()+"; Max-Age=0";
const parseId=(value:unknown)=>typeof value==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)?value:"";
export const validClientRef=parseId;
const generic=()=>new CustomerProblem(401,"Identifiant, code ou mot de passe invalide.");
const sessionToken=()=>randomBytes(32).toString("base64url");
type Account={owner_id:string;customer_id:string;pass_hash:string|null;salt:string|null;activation_hash:string|null;activation_expires_at:string|null;name:string};
function byId(db:LocalDatabase,id:string) {
  return db.connection.prepare(`SELECT a.*,c.name FROM customer_accounts a JOIN shop_customers c ON c.owner_id=a.owner_id AND c.id=a.customer_id
    WHERE a.customer_id=? AND c.status='verified'`).get(id) as Account|undefined;
}
export async function issueCustomerActivation(db:LocalDatabase,owner:string,actor:string,idInput:unknown,attestation:unknown){
  const id=parseId(idInput);
  if(!id||attestation!==true)throw new CustomerProblem(400,"Confirmez la remise du code au client vérifié.");
  const code=randomBytes(24).toString("base64url"),hash=await hashSessionToken(code);
  try {
    await db.batch([
      db.prepare(`INSERT INTO customer_accounts(owner_id,customer_id,activation_hash,activation_expires_at)
        SELECT owner_id,id,?,datetime('now','+1 day') FROM shop_customers WHERE owner_id=? AND id=? AND status='verified'
        ON CONFLICT(customer_id) DO UPDATE SET activation_hash=excluded.activation_hash, activation_expires_at=excluded.activation_expires_at
        WHERE customer_accounts.owner_id=excluded.owner_id AND customer_accounts.pass_hash IS NULL`).bind(hash,owner,id),
      db.prepare("INSERT INTO customer_activity_audit(owner_id,actor_id,action,record_id,customer_id) VALUES(?,?,'activation_issued',?,?)").bind(owner,actor,id,id),
    ],0);
  }catch(e){if(e instanceof Error&&e.message==="required_statement_no_change")throw new CustomerProblem(409,"Fiche non vérifiée ou compte déjà activé.");throw e;}
  return {client:id,code};
}
export async function activateCustomer(db:LocalDatabase,idInput:unknown,codeInput:unknown,passwordInput:unknown){
  const id=parseId(idInput),code=typeof codeInput==="string"&&/^[\w-]{32}$/.test(codeInput)?codeInput:"";
  const password=typeof passwordInput==="string"?passwordInput:"";
  if(password.length<12||password.length>128)throw new CustomerProblem(400,"Choisissez un mot de passe entre 12 et 128 caractères.");
  if(!id||!code)throw generic();
  const a=byId(db,id);
  const hash=await hashSessionToken(code);
  if(!a?.activation_hash||!secureEqual(hash,a.activation_hash)||a.pass_hash)throw generic();
  const salt=randomHex(16),pass=await hashPassword(password,salt),token=sessionToken(),sessionHash=await hashSessionToken(token);
  try{
    await db.batch([
      db.prepare(`UPDATE customer_accounts SET pass_hash=?,salt=?,activation_hash=NULL,activation_expires_at=NULL
        WHERE owner_id=? AND customer_id=? AND pass_hash IS NULL AND activation_hash=? AND activation_expires_at>CURRENT_TIMESTAMP
        AND EXISTS(SELECT 1 FROM shop_customers c WHERE c.owner_id=customer_accounts.owner_id AND c.id=customer_accounts.customer_id AND c.status='verified')`).bind(pass,salt,a.owner_id,id,hash),
      db.prepare("INSERT INTO customer_sessions(token_hash,owner_id,customer_id,expires_at) VALUES(?,?,?,datetime('now','+7 days'))").bind(sessionHash,a.owner_id,id),
      db.prepare("INSERT INTO customer_activity_audit(owner_id,actor_id,action,record_id,customer_id) VALUES(?,?,'activated',?,?)").bind(a.owner_id,id,id,id),
    ],0);
  }catch(e){if(e instanceof Error&&e.message==="required_statement_no_change")throw generic();throw e;}
  return token;
}
export async function loginCustomer(db:LocalDatabase,idInput:unknown,passwordInput:unknown){
  const id=parseId(idInput),password=typeof passwordInput==="string"?passwordInput:"";
  const a=id?byId(db,id):undefined;
  const digest=await hashPassword(password.slice(0,128),a?.salt??"00000000000000000000000000000000");
  if(!a?.pass_hash||password.length>128||!secureEqual(digest,a.pass_hash))throw generic();
  const token=sessionToken();
  await db.prepare("INSERT INTO customer_sessions(token_hash,owner_id,customer_id,expires_at) VALUES(?,?,?,datetime('now','+7 days'))")
    .bind(await hashSessionToken(token),a.owner_id,a.customer_id).run();
  return token;
}
export async function getCustomerSession(db:LocalDatabase,token:unknown){
  if(typeof token!=="string"||!/^[\w-]{43}$/.test(token))return null;
  return db.prepare(`SELECT s.owner_id,s.customer_id,c.name FROM customer_sessions s JOIN shop_customers c
    ON c.owner_id=s.owner_id AND c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP AND c.status='verified'`)
    .bind(await hashSessionToken(token)).first<{owner_id:string;customer_id:string;name:string}>();
}
export async function disconnectCustomer(db:LocalDatabase,token:unknown){
  if(typeof token==="string"&&/^[\w-]{43}$/.test(token))await db.prepare("DELETE FROM customer_sessions WHERE token_hash=?")
    .bind(await hashSessionToken(token)).run();
}
export function customerPurchases(db:LocalDatabase,owner:string,customer:string){
  return db.prepare(`SELECT r.qr_token AS token,r.receipt_id AS id,r.total,r.currency,r.created_at AS date
    FROM customer_activity a JOIN receipt_qr_catalog r ON a.owner_id=r.owner_id AND a.record_id=r.qr_token
    WHERE a.owner_id=? AND a.customer_id=? AND a.kind='sale' AND r.cancelled=0
    ORDER BY r.created_at DESC,r.qr_token LIMIT 100`).bind(owner,customer).all();
}
