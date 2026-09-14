import { redirect } from "next/navigation";

import { getChatGPTUser } from "../chatgpt-auth";
import LocalSignIn from "./LocalSignIn";

export const dynamic = "force-dynamic";

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ deconnexion?: string; mode?: string; return_to?: string; invitation?: string; email?: string; code?: string }>;
}) {
  const params = await searchParams;
  if (await getChatGPTUser()) redirect("/boutique");
  const returnTo = params.return_to?.startsWith("/") && !params.return_to.startsWith("//") ? params.return_to : "/boutique";
  const initialMode = params.mode === "register" ? "register" : params.mode === "reset" ? "reset" : "login";
  return <LocalSignIn signedOut={params.deconnexion === "1"} initialMode={initialMode} returnTo={returnTo} invitation={params.invitation || ""} initialEmail={params.email || ""} initialResetCode={params.code || ""} />;
}
