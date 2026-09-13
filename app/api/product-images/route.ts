import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { getShopAccess } from "../../lib/shop-access";

const MAX_IMAGE_BYTES = 2_500_000;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Connectez-vous pour ajouter une photo." }, { status: 401 });
  const access = await getShopAccess(user);
  if (!access.permissions.manageCatalog) return Response.json({ error: "Ce profil ne peut pas modifier le catalogue." }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée." }, { status: 403 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Photo illisible." }, { status: 400 });
  }
  const photo = form.get("photo");
  if (!(photo instanceof File) || !ACCEPTED_TYPES.has(photo.type)) {
    return Response.json({ error: "Utilisez une photo JPG, PNG ou WebP." }, { status: 415 });
  }
  if (!photo.size || photo.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: "La photo est trop lourde. Maximum : 2,5 Mo." }, { status: 413 });
  }

  const id = crypto.randomUUID();
  const key = `product-images/${access.ownerId}/${id}`;
  await env.BUCKET.put(key, photo.stream(), { httpMetadata: { contentType: photo.type } });
  return Response.json({ imageUrl: `/api/product-images/${id}` }, { status: 201 });
}
