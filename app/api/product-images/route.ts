import { env } from "../../../server/runtime.ts";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";
import { fileMatchesDeclaredType, IMAGE_TOO_LARGE_MESSAGE, IMAGE_TYPE_MESSAGE, IMAGE_UNREADABLE_MESSAGE, parseBoundedForm } from "../../lib/upload-guard";

const MAX_IMAGE_BYTES = 2_500_000;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Connectez-vous pour ajouter une photo." }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.manageCatalog) return Response.json({ error: "Ce profil ne peut pas modifier le catalogue." }, { status: 403 });
  if (!isSameOrigin(request)) return Response.json({ error: "Requête refusée." }, { status: 403 });

  // The body is bounded BEFORE form parsing and before buffering: an oversized upload is
  // refused without ever being held in memory (AUDIT S3).
  const bounded = await parseBoundedForm(request, MAX_IMAGE_BYTES);
  if (bounded.status === "too-large") return Response.json({ error: IMAGE_TOO_LARGE_MESSAGE }, { status: 413 });
  if (bounded.status === "unreadable") return Response.json({ error: IMAGE_UNREADABLE_MESSAGE }, { status: 400 });

  const photo = bounded.form.get("photo");
  if (!(photo instanceof File) || !ACCEPTED_TYPES.has(photo.type)) {
    return Response.json({ error: IMAGE_TYPE_MESSAGE }, { status: 415 });
  }
  if (!photo.size || photo.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: IMAGE_TOO_LARGE_MESSAGE }, { status: 413 });
  }
  // The declared MIME type is not evidence: the bytes decide.
  if (!(await fileMatchesDeclaredType(photo))) {
    return Response.json({ error: IMAGE_TYPE_MESSAGE }, { status: 415 });
  }

  const id = crypto.randomUUID();
  const key = `product-images/${access.ownerId}/${id}`;
  const quota = (name: string, fallback: number) => {
    const value = Number(process.env[name]);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
  };
  try {
    await env.BUCKET.putWithQuota(`product-images/${access.ownerId}`, key, photo, {
      bytes: quota('BAARA_SHOP_IMAGE_QUOTA_BYTES', 100 * 1024 * 1024),
      count: quota('BAARA_SHOP_IMAGE_QUOTA_COUNT', 500),
    }, { httpMetadata: { contentType: photo.type } });
  } catch (error) {
    if ((error as Error).message === 'shop_storage_quota') return Response.json({ error: 'Quota de photos atteint. Supprimez des photos inutilisées avant un nouvel ajout.', code: 'shop_storage_quota' }, { status: 413 });
    const code = (error as NodeJS.ErrnoException)?.code;
    const diagnostic = code && /^(EACCES|EPERM|EROFS|ENOSPC|EDQUOT|ENOENT|EIO)$/.test(code) ? code : 'INTEGRITY_OR_CONFIGURATION';
    console.error('BARAFORT product image upload failed', diagnostic);
    return Response.json({ error: 'Stockage des photos indisponible. Réessayez dans un instant.', code: 'image_storage_unavailable' }, { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
  }
  return Response.json({ imageUrl: `/api/product-images/${id}` }, { status: 201 });
}
