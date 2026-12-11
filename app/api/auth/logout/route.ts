import { cookies } from "next/headers";

import {
  deleteLocalSession,
  expiredLocalSessionCookies,
  isSameOrigin,
  LEGACY_SESSION_COOKIE,
  sessionCookieName,
} from "../../../lib/local-auth";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Requête refusée" }, { status: 403 });
  }

  // Both names: a session opened before the __Host- cookie ends too.
  const store = await cookies();
  for (const name of new Set([sessionCookieName(), LEGACY_SESSION_COOKIE])) {
    const token = store.get(name)?.value;
    if (token) await deleteLocalSession(token);
  }

  const headers = new Headers({ Location: "/connexion?deconnexion=1" });
  for (const cookie of expiredLocalSessionCookies()) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
}
