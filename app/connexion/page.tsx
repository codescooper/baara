import { redirect } from "next/navigation";

import { chatGPTSignInPath, getChatGPTUser } from "../chatgpt-auth";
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

  if (await getChatGPTUser()) redirect("/");

  const params = await searchParams;
  return <LocalSignIn signedOut={params.deconnexion === "1"} />;
}
