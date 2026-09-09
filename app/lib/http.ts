type ApiErrorPayload = { error?: string };

export async function readApiJson<T extends object>(
  response: Response,
  fallbackMessage = "Le service ne répond pas correctement. Réessayez dans un instant.",
): Promise<T> {
  const raw = await response.text();
  let data: T | ApiErrorPayload = {};

  if (raw) {
    try {
      data = JSON.parse(raw) as T | ApiErrorPayload;
    } catch {
      throw new Error(fallbackMessage);
    }
  }
  if (!response.ok) {
    const message = "error" in data && typeof data.error === "string" ? data.error : fallbackMessage;
    throw new Error(message);
  }

  return data as T;
}
