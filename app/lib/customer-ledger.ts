import {createHash,randomBytes,randomUUID} from "node:crypto";
import type {LocalDatabase} from "../../server/sqlite.ts";

export class CustomerProblem extends Error {
  readonly status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
const hash=(x:string)=>createHash("sha256").update(x).digest("hex");
const GUEST="guest";
const idOk=(x:unknown): x is string=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const contact=(x:unknown)=>{
  if(typeof x!=="string")return "";
  const normalized=x.trim().toLowerCase();
  if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)&&normalized.length<=160)return normalized;
  const phone=normalized.replace(/[ ()-]/g,"");
  return /^\+[1-9]\d{7,14}$/.test(phone)?phone:"";
};
const clean=(x:unknown,n:number)=>typeof x==="string"&&x.trim().length<=n?x.trim():"";
const noLink=()=>new CustomerProblem(409,"Justificatif indisponible, expiré ou déjà attribué.");

export function customers(db:LocalDatabase,owner:string,q:string){
  const term="%"+q.replace(/[\\%_]/g,"\\$&")+"%";
  return db.connection.prepare(`SELECT c.id,c.name,c.contact,c.status,c.verified_at,
    (SELECT count(*) FROM customer_activity a JOIN receipt_qr_catalog r ON r.owner_id=a.owner_id AND r.qr_token=a.record_id
      WHERE a.owner_id=c.owner_id AND a.customer_id=c.id AND a.kind='sale' AND r.cancelled=0) AS purchases,
    (SELECT count(*) FROM customer_activity a WHERE a.owner_id=c.owner_id AND a.customer_id=c.id AND a.kind='repair') AS repairs
    FROM shop_customers c WHERE c.owner_id=? AND c.id<>'guest' AND (c.name LIKE ? ESCAPE '\\' OR c.contact LIKE ? ESCAPE '\\')
    ORDER BY c.created_at DESC,c.id LIMIT 60`).all(owner,term,term);
}
function transaction<T>(db:LocalDatabase,fn:()=>T){
  db.connection.exec("BEGIN IMMEDIATE");
  try{const out=fn();db.connection.exec("COMMIT");return out;}
  catch(e){db.connection.exec("ROLLBACK");throw e;}
}
function audit(db:LocalDatabase,owner:string,actor:string,action:string,record:string,customer:string,reason?:string){
  db.connection.prepare("INSERT INTO customer_activity_audit(owner_id,actor_id,action,record_id,customer_id,reason) VALUES(?,?,?,?,?,?)")
    .run(owner,actor,action,record,customer,reason||null);
}
export function createCustomer(db:LocalDatabase,owner:string,actor:string,nameInput:unknown,contactInput:unknown){
  const name=clean(nameInput,120),emailOrPhone=contact(contactInput);
  if(name.length<2||!emailOrPhone)throw new CustomerProblem(400,"Indiquez un nom et un e-mail valide ou un téléphone au format international, par exemple +225…");
  return transaction(db,()=>{
    const id=randomUUID();
    const out=db.connection.prepare("INSERT OR IGNORE INTO shop_customers(owner_id,id,name,contact,status) VALUES(?,?,?,?,'identified')")
      .run(owner,id,name,emailOrPhone);
    if(out.changes!==1)throw new CustomerProblem(409,"Ce contact a déjà une fiche dans cette boutique.");
    audit(db,owner,actor,"created",id,id);
    return id;
  });
}
export function verifyCustomer(db:LocalDatabase,owner:string,actor:string,id:unknown,attested:unknown){
  if(!idOk(id)||attested!==true)throw new CustomerProblem(400,"Confirmez la vérification du client en personne.");
  return transaction(db,()=>{
    const out=db.connection.prepare("UPDATE shop_customers SET status='verified',verified_at=CURRENT_TIMESTAMP WHERE owner_id=? AND id=? AND status='identified'").run(owner,id);
    if(out.changes!==1)throw new CustomerProblem(409,"Fiche introuvable ou déjà vérifiée.");
    audit(db,owner,actor,"verified_in_person",id,id);
  });
}
export function issueSaleProof(db:LocalDatabase,owner:string,actor:string,token:unknown){
  if(!idOk(token))throw new CustomerProblem(400,"Reçu invalide.");
  return transaction(db,()=>{
    const proof=randomBytes(24).toString("base64url");
    // La caisse remet le code en privé lors de la vente. L'ancienneté est observée
    // côté serveur, indépendamment de la date du reçu transmise par le navigateur.
    const out=db.connection.prepare(`UPDATE customer_activity SET proof_hash=?,proof_expires_at=datetime('now','+90 days')
      WHERE owner_id=? AND kind='sale' AND record_id=? AND customer_id='guest' AND proof_hash IS NULL
      AND datetime(created_at)>=datetime('now','-20 minutes') AND EXISTS (
        SELECT 1 FROM receipt_qr_catalog r WHERE r.owner_id=customer_activity.owner_id AND r.qr_token=customer_activity.record_id AND r.cancelled=0)`)
      .run(hash(proof),owner,token);
    if(out.changes!==1)throw noLink();
    audit(db,owner,actor,"sale_proof_issued",token,GUEST);
    return proof;
  });
}
export function claimSale(db:LocalDatabase,owner:string,actor:string,customer:unknown,proofInput:unknown){
  const proof=clean(proofInput,32);
  if(!idOk(customer)||!/^[A-Za-z0-9_-]{32}$/.test(proof))throw new CustomerProblem(400,"Code privé et fiche client vérifiée requis.");
  return transaction(db,()=>{
    const row=db.connection.prepare(`UPDATE customer_activity SET customer_id=?,proof_hash=NULL,proof_expires_at=NULL
      WHERE owner_id=? AND kind='sale' AND proof_hash=? AND proof_expires_at>CURRENT_TIMESTAMP AND customer_id='guest'
      AND EXISTS(SELECT 1 FROM shop_customers c WHERE c.owner_id=customer_activity.owner_id AND c.id=? AND c.status='verified')
      AND EXISTS(SELECT 1 FROM receipt_qr_catalog r WHERE r.owner_id=customer_activity.owner_id AND r.qr_token=customer_activity.record_id AND r.cancelled=0)
      RETURNING record_id`).get(customer,owner,hash(proof),customer);
    if(typeof row?.record_id!=="string")throw noLink();
    audit(db,owner,actor,"sale_claimed",row.record_id,customer);
  });
}
export function linkRepair(db:LocalDatabase,owner:string,actor:string,customer:unknown,record:unknown,attested:unknown){
  if(!idOk(customer)||!idOk(record)||attested!==true)throw new CustomerProblem(400,"Fiche client, référence du bon de dépôt et vérification en personne requises.");
  return transaction(db,()=>{
    const out=db.connection.prepare(`UPDATE customer_activity SET customer_id=?
      WHERE owner_id=? AND kind='repair' AND record_id=? AND customer_id='guest'
      AND EXISTS(SELECT 1 FROM shop_customers c WHERE c.owner_id=customer_activity.owner_id AND c.id=? AND c.status='verified')`).run(customer,owner,record,customer);
    if(out.changes!==1)throw noLink();
    audit(db,owner,actor,"repair_linked_in_person",record,customer);
  });
}
