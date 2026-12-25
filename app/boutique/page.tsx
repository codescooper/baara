import BaaraApp from "../components/BaaraApp";
import type { View } from "../types";
import { requireChatGPTUser } from "../chatgpt-auth";
import { env } from "../../server/runtime.ts";
import { redirect } from "next/navigation";
import { getShopAccess, isShopAccessDenied } from "../lib/shop-access";
import SuspendedAccessNotice from "../components/SuspendedAccessNotice";

export const dynamic = "force-dynamic";

export default async function BoutiquePage({ searchParams }: { searchParams: Promise<{ view?: string; demande?: string }> }) {
  const user = await requireChatGPTUser("/boutique");
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return <SuspendedAccessNotice message={access.message} />;
  if (process.env.BAARA_BILLING_ENFORCED === "true") {
    const subscription = await env.DB.prepare("SELECT status, current_period_end FROM subscriptions WHERE owner_id = ? LIMIT 1").bind(access.ownerId).first<{ status: string; current_period_end: string | null }>();
    const expired = subscription?.current_period_end && new Date(subscription.current_period_end) <= new Date();
    if (subscription?.status !== "active" || expired) redirect("/abonnement");
  }
  const params = await searchParams;
  const allowedViews: View[] = ["accueil", "caisse", "stock", "qr", "partage", "depenses", "credit", "journal", "outils", "equipe", "aide", "atelier", "bilan", "reglages"];
  const initialView = allowedViews.includes(params.view as View) ? params.view as View : "accueil";
  return <BaaraApp initialView={initialView} helpCategory={params.demande === "barra-fort" ? "Demande BARRA+FORT" : undefined} />;
}
