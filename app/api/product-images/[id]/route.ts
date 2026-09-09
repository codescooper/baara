import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { isSameOrigin } from "../../../lib/local-auth";

const validId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getChatGPTUser();
  if (!user) return new Response(null, { status: 401 });
  const { id } = await params;
  if (!validId(id)) return new Response(null, { status: 404 });
  const object = await env.BUCKET.get(`product-images/${user.userId}/${id}`);
  if (!object) return new Response(null, { status: 404 });
  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType || "image/webp",
      "Cache-Control": "private, max-age=3600",
      ETag: object.httpEtag,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée." }, { status: 403 });
  const { id } = await params;
  if (!validId(id)) return Response.json({ error: "Photo introuvable" }, { status: 404 });
  await env.BUCKET.delete(`product-images/${user.userId}/${id}`);
  return Response.json({ ok: true });
}
