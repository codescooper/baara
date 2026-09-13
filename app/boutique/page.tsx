import BaaraApp from "../components/BaaraApp";
import { requireChatGPTUser } from "../chatgpt-auth";
import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getShopAccess } from "../lib/shop-access";

export const dynamic = "force-dynamic";

export default async function BoutiquePage({ searchParams }: { searchParams: Promise<{ view?: string; demande?: string }> }) {
  const user = await requireChatGPTUser("/boutique");
  const access = await getShopAccess(user);
  if (process.env.BAARA_BILLING_ENFORCED === "true") {
    const subscription = await env.DB.prepare("SELECT status, current_period_end FROM subscriptions WHERE owner_id = ? LIMIT 1").bind(access.ownerId).first<{ status: string; current_period_end: string | null }>();
    const expired = subscription?.current_period_end && new Date(subscription.current_period_end) <= new Date();
    if (subscription?.status !== "active" || expired) redirect("/abonnement");
  }
  const params = await searchParams;
  return <BaaraApp initialView={params.view === "aide" ? "aide" : "accueil"} helpCategory={params.demande === "barra-fort" ? "Demande BARRA+FORT" : undefined} />;
}
