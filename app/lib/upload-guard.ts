// Upload hardening (AUDIT S3): the previous code buffered the whole multipart body before
// checking its size, so an authenticated account could exhaust memory or disk. The body is
// now bounded twice — a declared Content-Length is refused immediately, and the stream is
// abandoned as soon as the cap is crossed — and the file type is decided by the bytes
// rather than by the declared MIME value.

export const IMAGE_TOO_LARGE_MESSAGE = "La photo est trop lourde. Maximum : 2,5 Mo.";
export const IMAGE_TYPE_MESSAGE = "Utilisez une photo JPG, PNG ou WebP.";
export const IMAGE_UNREADABLE_MESSAGE = "Photo illisible.";

// Multipart boundaries, part headers and field names travel with the file.
const FORM_OVERHEAD_BYTES = 8 * 1024;

export type BoundedBody = { status: "ok"; bytes: Uint8Array; size: number } | { status: "too-large" } | { status: "unreadable" };

export const sniffImageType = (bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WEBP"
  ) return "image/webp";
  return null;
};

export const readBoundedBody = async (request: Request, maxBytes: number, overheadBytes = FORM_OVERHEAD_BYTES): Promise<BoundedBody> => {
  const cap = maxBytes + overheadBytes;
  const declared = Number(request.headers.get("content-length") || "");
  if (Number.isFinite(declared) && declared > cap) {
    await request.body?.cancel().catch(() => undefined);
    return { status: "too-large" };
  }
  if (!request.body) return { status: "unreadable" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      size += item.value.byteLength;
      if (size > cap) {
        await reader.cancel().catch(() => undefined);
        return { status: "too-large" };
      }
      chunks.push(item.value);
    }
  } catch {
    return { status: "unreadable" };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { status: "ok", bytes, size };
};

export type BoundedFormResult =
  | { status: "ok"; form: FormData; size: number }
  | { status: "too-large" }
  | { status: "unreadable" };

export const parseBoundedForm = async (request: Request, maxBytes: number): Promise<BoundedFormResult> => {
  const body = await readBoundedBody(request, maxBytes);
  if (body.status !== "ok") return body;
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) return { status: "unreadable" };
  try {
    const form = await new Response(body.bytes as unknown as BodyInit, { headers: { "content-type": contentType } }).formData();
    return { status: "ok", form, size: body.size };
  } catch {
    return { status: "unreadable" };
  }
};

export const fileMatchesDeclaredType = async (file: File): Promise<boolean> =>
  sniffImageType(new Uint8Array(await file.slice(0, 16).arrayBuffer())) === file.type;

