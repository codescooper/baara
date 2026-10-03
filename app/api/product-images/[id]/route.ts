import { env } from "../../../../server/runtime.ts";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { isSameOrigin } from "../../../lib/local-auth";
import { getShopAccess, isShopAccessDenied } from "../../../lib/shop-access";

const validId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  const { id } = await params;
  if (!validId(id)) return new Response(null, { status: 404 });
  const object = await env.BUCKET.get(`product-images/${access.ownerId}/${id}`);
  if (!object) return new Response(null, { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType || "image/webp",
      "Cache-Control": "private, no-store",
      ETag: object.httpEtag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return new Response(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  if (!access.permissions.manageCatalog) return Response.json({ error: "Accès refusé" }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée." }, { status: 403 });
  const { id } = await params;
  if (!validId(id)) return Response.json({ error: "Photo introuvable" }, { status: 404 });
  await env.BUCKET.delete(`product-images/${access.ownerId}/${id}`);
  return Response.json({ ok: true });
}
