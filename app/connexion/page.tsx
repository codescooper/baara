import { redirect } from "next/navigation";

import { getChatGPTUser } from "../chatgpt-auth";
import { normalizeResetCode } from "../lib/password-resets";
import LocalSignIn from "./LocalSignIn";

export const dynamic = "force-dynamic";

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ deconnexion?: string; session?: string; mode?: string; return_to?: string; invitation?: string; email?: string; code?: string; google_error?: string }>;
}) {
  const params = await searchParams;
  const currentUser = await getChatGPTUser();
  const linkedReset = params.mode === "reset" && Boolean(params.email && params.code);
  if (currentUser && !linkedReset) redirect(params.return_to === "/administration" ? "/administration" : "/boutique");
  const returnTo = params.return_to?.startsWith("/") && !params.return_to.startsWith("//") ? params.return_to : "/boutique";
  const initialMode = params.mode === "register" ? "register" : params.mode === "reset" ? "reset" : "login";
  return <LocalSignIn signedOut={params.deconnexion === "1"} sessionExpired={params.session === "expired"} initialMode={initialMode} returnTo={returnTo} invitation={params.invitation || ""} initialEmail={params.email || ""} initialResetCode={normalizeResetCode(params.code || "")} switchingAccount={Boolean(currentUser && linkedReset)} googleError={params.google_error || ""} googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true"} />;
}
