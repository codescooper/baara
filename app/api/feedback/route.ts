import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { readBoundedBody } from "../../lib/upload-guard";
import { isAdminUserId } from "../../lib/admin";

const VALID_STATUSES = new Set(["new", "reviewing", "resolved"]);

const privateHeaders = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => Response.json({error},{status,headers:privateHeaders});
async function parseBody(request:Request):Promise<Record<string,unknown>|null>{
  const body=await readBoundedBody(request,16_384,0);
  if(body.status!=="ok")return null;
  try{
    const parsed:unknown=JSON.parse(new TextDecoder().decode(body.bytes));
    return parsed && typeof parsed==="object" && !Array.isArray(parsed) ? parsed as Record<string,unknown> : null;
  }catch{return null;}
}

export async function GET(request:Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (new URL(request.url).searchParams.get("scope") === "mine" || !isAdminUserId(user.userId)) {
    const own = await env.DB.prepare(
      "SELECT id, category, message, status, response, created_at, updated_at FROM pilot_feedback WHERE owner_id = ? ORDER BY id DESC LIMIT 50",
    ).bind(user.userId).all();
    return Response.json({ feedback: own.results }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const [feedback, shops, events] = await env.DB.batch([
    env.DB.prepare(
      "SELECT id, owner_email, category, message, status, response, created_at, updated_at FROM pilot_feedback ORDER BY id DESC LIMIT 100"
    ),
    env.DB.prepare("SELECT COUNT(*) AS total FROM user_snapshots"),
    env.DB.prepare(
      "SELECT COUNT(*) AS total, COUNT(DISTINCT owner_id) AS active_users FROM transaction_events WHERE created_at >= datetime('now','-7 days')"
    ),
  ]);

  return Response.json(
    {
      feedback: feedback.results,
      shops: Number((shops.results[0] as { total?: number })?.total || 0),
      events: Number((events.results[0] as { total?: number })?.total || 0),
      activeUsers: Number(
        (events.results[0] as { active_users?: number })?.active_users || 0
      ),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });

  if(!isSameOrigin(request))return fail("Requête refusée.",403);
  const body=await parseBody(request);
  if(!body)return fail("Demande invalide ou trop longue.",400);

  const category =
    typeof body.category === "string" ? body.category.trim().slice(0, 40) : "";
  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";

  if (!category || !message || message.length < 10)
    return Response.json(
      { error: "Décrivez le problème en quelques mots" },
      { status: 400 }
    );

  await env.DB.prepare(
    "INSERT INTO pilot_feedback(owner_id, owner_email, category, message, status, created_at) VALUES(?, ?, ?, ?, 'new', CURRENT_TIMESTAMP)"
  )
    .bind(user.userId, user.email, category, message)
    .run();

  return Response.json({ ok: true }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getChatGPTUser();
  if (!user)
    return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (!isAdminUserId(user.userId))
    return Response.json({ error: "Accès réservé" }, { status: 403 });

  if(!isSameOrigin(request))return fail("Requête refusée.",403);
  const body=await parseBody(request);
  if(!body)return fail("Réponse invalide ou trop longue.",400);
  if(typeof body.id!=="number"||!Number.isSafeInteger(body.id)||body.id<=0||
    typeof body.status!=="string"||!VALID_STATUSES.has(body.status)||
    (body.response!==undefined&&typeof body.response!=="string"))return fail("Mise à jour invalide.",400);
  const response=typeof body.response==="string"?body.response.trim():"";
  if(response.length>2000)return fail("La réponse est limitée à 2 000 caractères.",400);
  const updated=await env.DB.prepare(
    "UPDATE pilot_feedback SET status=?, response=COALESCE(?, response), updated_at=CURRENT_TIMESTAMP WHERE id=? RETURNING id, status, response, updated_at"
  ).bind(body.status,response||null,body.id).first();
  if(!updated)return fail("Ce retour est introuvable. Actualisez la liste.",404);
  return Response.json({ok:true,feedback:updated},{headers:privateHeaders});
}
