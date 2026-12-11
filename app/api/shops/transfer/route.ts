import { getChatGPTUser } from "../../../chatgpt-auth";
import { isSameOrigin } from "../../../lib/local-auth";
import { transferStock } from "../../../lib/stock-transfer";

// Multi-boutiques (lot 4): stock moved between two shops of the same owner.
export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée" }, { status: 403 });
  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "Données invalides" }, { status: 400 }); }
  let result;
  try { result = await transferStock(user, body); }
  catch (error) {
    if (error instanceof Error && error.message === "operation_busy") return Response.json({ error: "Le magasin est occupé. Réessayez dans un instant." }, { status: 503 });
    throw error;
  }
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers: { "Cache-Control": "private, no-store" } });
  return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
}
