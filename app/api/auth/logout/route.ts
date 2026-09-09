import { cookies } from "next/headers";

import {
  deleteLocalSession,
  expiredLocalSessionCookie,
  isSameOrigin,
} from "../../../lib/local-auth";

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return Response.json({ error: "Route indisponible" }, { status: 404 });
  }
  if (!isSameOrigin(request)) {
    return Response.json({ error: "Requête refusée" }, { status: 403 });
  }

  const token = (await cookies()).get("baara-session")?.value;
  if (token) await deleteLocalSession(token);

  return new Response(null, {
    status: 303,
    headers: {
      Location: "/connexion?deconnexion=1",
      "Set-Cookie": expiredLocalSessionCookie(),
    },
  });
}
