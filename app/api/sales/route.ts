import { getChatGPTUser } from "../../chatgpt-auth";
import { getShopAccess, isShopAccessDenied, shopAccessDeniedResponse } from "../../lib/shop-access";
import { salesPage } from "../../lib/sales-archive";
import type { Receipt } from "../../types";

const PAGE = 30;

// Sales history page by page, newest first. The shop copy only holds recent sales; this
// is how older ones are read. Same visibility rules as the sales in the shop copy.
export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Authentification requise" }, { status: 401 });
  const access = await getShopAccess(user);
  if (isShopAccessDenied(access)) return shopAccessDeniedResponse(access);
  if (!access.permissions.viewDailyBalance && !access.permissions.cancelSales)
    return Response.json({ error: "Ce profil ne peut pas consulter l'historique des ventes." }, { status: 403 });
  const params = new URL(request.url).searchParams;
  const before = params.get("before") || "";
  const id = params.get("id") || "";
  const cursor = before && id ? { createdAt: before.slice(0, 40), id: id.slice(0, 80) } : null;
  const { sales, next } = await salesPage<Receipt>(access.ownerId, cursor, PAGE);
  return Response.json({
    sales: access.permissions.viewSensitiveFinance ? sales : sales.map((sale) => ({ ...sale, items: (sale.items || []).map((item) => ({ ...item, cost: undefined })) })),
    next,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
