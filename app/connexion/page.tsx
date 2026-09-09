import { redirect } from "next/navigation";

import { chatGPTSignInPath } from "../chatgpt-auth";
import LocalSignIn from "./LocalSignIn";

export const dynamic = "force-dynamic";

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ deconnexion?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") {
    redirect(chatGPTSignInPath("/"));
  }

  const params = await searchParams;
  return <LocalSignIn signedOut={params.deconnexion === "1"} />;
}
