import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getShopAccess, isShopAccessDenied } from "../../lib/shop-access";
import { auditWrite, clean, denied, platformAdmin, privateJson, readAction } from "../../lib/platform-backoffice";
import { expenseDay, isExpenseCategory, validExpenseAmounts } from "../../lib/backdated-expense";
import { shopTimeZone } from "../../lib/shop-time";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const bad = (error:string, status=400) => privateJson({error},status);

async function shopExpenseAccess() {
  const user=await getChatGPTUser();
  if(!user) return null;
  const shop=await getShopAccess(user);
  if(isShopAccessDenied(shop) || !shop.permissions.manageExpenses) return null;
  return {user,shop};
}

export async function GET(request:Request) {
  const url=new URL(request.url);
  const page=Number(url.searchParams.get("page")||"0");
  const offset=Number.isSafeInteger(page) && page>=0 ? Math.min(page,10000)*50 : 0;
  const adminView=url.searchParams.get("vue")==="admin";
  const db=env.DB;
  if(adminView) {
    if(!await platformAdmin()) return denied();
    const rows=await db.prepare(`SELECT d.id,d.occurred_on,d.recorded_at,d.label,d.category,d.amount,d.currency,d.reason,d.status,d.reviewed_at,d.review_note,
        json_extract(s.payload,'$.shop.name') AS shop_name FROM backdated_expenses d
        LEFT JOIN user_snapshots s ON s.owner_id=d.owner_id
        WHERE d.status<>'draft' ORDER BY (d.status='pending') DESC,d.recorded_at DESC,d.id LIMIT 50 OFFSET ?`).bind(offset).all();
    return privateJson({rows:rows.results});
  }
  const access=await shopExpenseAccess();
  if(!access) return denied();
  const rows=await db.prepare(`SELECT id,occurred_on,recorded_at,label,category,amount,currency,reason,status,reviewed_at,review_note
      FROM backdated_expenses WHERE owner_id=? ORDER BY occurred_on DESC,recorded_at DESC,id LIMIT 50 OFFSET ?`).bind(access.shop.ownerId,offset).all();
  const totals=await db.prepare(`SELECT occurred_on,currency,sum(amount) AS amount FROM backdated_expenses WHERE owner_id=? AND status='approved'
      GROUP BY occurred_on,currency ORDER BY occurred_on DESC LIMIT 60`).bind(access.shop.ownerId).all();
  return privateJson({rows:rows.results,totals:totals.results});
}

export async function POST(request:Request) {
  const access=await shopExpenseAccess();
  if(!access) return denied();
  if(request.headers.get("x-barafor-shop")!==access.shop.ownerId) return bad("La boutique active a changé. Rechargez la page.",412);
  const body=await readAction(request);
  if(!body) return bad("Requête ou taille invalide.");
  const id=clean(body.id,36);
  const country=await env.DB.prepare("SELECT json_extract(payload,'$.shop.country') AS country FROM user_snapshots WHERE owner_id=?").bind(access.shop.ownerId).first<{country:string|null}>();
  const date=expenseDay(body.occurredOn,new Date(),shopTimeZone(country));
  if(body.submitDraft===true) {
    const reason=clean(body.reason,220);
    if(!uuid.test(id)||reason.length<8)return bad("Vérifiez le motif avant de soumettre ce brouillon.");
    const updated=await env.DB.prepare("UPDATE backdated_expenses SET status='pending',reason=?,submitted_by=? WHERE id=? AND owner_id=? AND status='draft'")
      .bind(reason,access.user.userId,id,access.shop.ownerId).run();
    return updated.meta.changes===1 ? privateJson({id,status:"pending"}) : bad("Ce brouillon est introuvable ou déjà soumis.",409);
  }
  const label=clean(body.label,160);
  const reason=clean(body.reason,220);
  if(!uuid.test(id) || !date || !label || reason.length<8 || !isExpenseCategory(body.category) || !validExpenseAmounts(body.amount))
    return bad("Vérifiez la date passée, le montant entier, le motif et la catégorie.");
  const db=env.DB;
  const shop=await db.prepare("SELECT json_extract(payload,'$.shop.currency') AS currency FROM user_snapshots WHERE owner_id=? AND json_type(payload,'$.shop')='object'").bind(access.shop.ownerId).first<{currency:string}>();
  if(!shop || typeof shop.currency!=="string" || shop.currency.length>12) return bad("Boutique non configurée.",409);
  const result=await db.prepare(`INSERT OR IGNORE INTO backdated_expenses (id,owner_id,submitted_by,occurred_on,label,category,amount,currency,reason)
      VALUES(?,?,?,?,?,?,?,?,?)`).bind(id,access.shop.ownerId,access.user.userId,date,label,body.category,body.amount,shop.currency,reason).run();
  if(result.meta.changes===1) return privateJson({id,status:"pending"},201);
  const same=await db.prepare(`SELECT status FROM backdated_expenses WHERE id=? AND owner_id=? AND submitted_by=? AND occurred_on=?
      AND label=? AND category=? AND amount=? AND reason=?`).bind(id,access.shop.ownerId,access.user.userId,date,label,body.category,body.amount,reason).first<{status:string}>();
  return same ? privateJson({id,status:same.status}) : bad("La demande n’a pas été enregistrée. Rechargez le formulaire.",409);
}

export async function PATCH(request:Request) {
  const admin=await platformAdmin();
  if(!admin) return denied();
  const body=await readAction(request);
  if(!body) return bad("Requête ou taille invalide.");
  const id=clean(body.id,36);
  const decision=body.decision;
  const note=clean(body.note,220);
  if(!uuid.test(id) || (decision!=="approved"&&decision!=="rejected") || note.length<8) return bad("Décision ou motif invalide.");
  const db=env.DB;
  const row=await db.prepare(`SELECT d.owner_id,d.submitted_by,d.occurred_on,d.label,d.category,d.amount,d.currency,s.owner_email
      FROM backdated_expenses d JOIN user_snapshots s ON s.owner_id=d.owner_id WHERE d.id=?`).bind(id).first<{
        owner_id:string;submitted_by:string;occurred_on:string;label:string;category:string;amount:number;currency:string;owner_email:string;
      }>();
  if(!row) return bad("Demande introuvable.",404);
  // The reviewer must be different from the submitting actor and the tenant owner.
  if(row.submitted_by===admin.userId || row.owner_id===admin.userId) return bad("Une autre personne habilitée doit valider cette dépense.",403);
  const writes=[
    db.prepare(`UPDATE backdated_expenses SET status=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,review_note=? WHERE id=? AND status='pending'`)
      .bind(decision,admin.userId,note,id),
    auditWrite(admin.userId,row.owner_id,decision==="approved"?"Dépense antidatée approuvée":"Dépense antidatée refusée",{reason:note,expenseId:id,occurredOn:row.occurred_on}),
  ];
  if(decision==="approved") writes.push(db.prepare(`INSERT OR IGNORE INTO transaction_events(owner_id,owner_email,event_type,label,amount,reference,metadata)
    VALUES(?,?,'expense',?,?,?,?)`).bind(row.owner_id,admin.email,"Saisie après coup : "+row.label,row.amount,"backdated-expense:"+id,
      JSON.stringify({backdated:true,occurredOn:row.occurred_on,category:row.category,currency:row.currency})));
  try { await db.batch(writes,0); }
  catch (error) {
    if(error instanceof Error && error.message==="required_statement_no_change") return bad("Cette demande a déjà été traitée.",409);
    throw error;
  }
  return privateJson({id,status:decision});
}
