import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";

const allowed = new Set(["sale", "expense", "credit", "payment", "cancellation", "closure", "restore"]);
export async function GET(request: Request) {
  const user = await getChatGPTUser(); if (!user) return Response.json({ error:"Authentification requise" }, { status:401 });
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0,80) || ""; const like = `%${q}%`;
  const statement = q ? env.DB.prepare("SELECT id,event_type,label,amount,reference,metadata,created_at FROM transaction_events WHERE owner_id=? AND (label LIKE ? OR reference LIKE ?) ORDER BY id DESC LIMIT 100").bind(user.userId,like,like) : env.DB.prepare("SELECT id,event_type,label,amount,reference,metadata,created_at FROM transaction_events WHERE owner_id=? ORDER BY id DESC LIMIT 100").bind(user.userId);
  const result = await statement.all(); return Response.json({ events:result.results });
}
export async function POST(request: Request) {
  const user = await getChatGPTUser(); if (!user) return Response.json({ error:"Authentification requise" }, { status:401 });
  const body = await request.json() as { eventType?:string; label?:string; amount?:number; metadata?:unknown };
  if (!body.eventType || !allowed.has(body.eventType) || !body.label?.trim() || !Number.isFinite(body.amount ?? 0)) return Response.json({ error:"Opération invalide" }, { status:400 });
  const reference = `BR-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0,6).toUpperCase()}`; const metadata = JSON.stringify(body.metadata ?? {});
  await env.DB.prepare("INSERT INTO transaction_events(owner_id,owner_email,event_type,label,amount,reference,metadata,created_at) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP)").bind(user.userId,user.email,body.eventType,body.label.trim().slice(0,160),Math.round(body.amount ?? 0),reference,metadata.slice(0,20000)).run();
  return Response.json({ ok:true, reference }, { status:201 });
}
