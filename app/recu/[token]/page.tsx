import { env } from "../../../server/runtime.ts";
import { notFound } from "next/navigation";
import { money } from "../../lib/utils";

export const dynamic = "force-dynamic";

type PublicReceipt = { receipt_id: string; shop_name: string; currency: string; total: number; payment_method: string; items_json: string; cancelled: number; created_at: string };
type PublicItem = { name: string; qty: number; price: number };

export default async function PublicReceiptPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  const receipt = await env.DB.prepare("SELECT receipt_id, shop_name, currency, total, payment_method, items_json, cancelled, created_at FROM receipt_qr_catalog WHERE qr_token=? LIMIT 1").bind(token).first<PublicReceipt>();
  if (!receipt) notFound();
  let items: PublicItem[] = [];
  try { items = JSON.parse(receipt.items_json) as PublicItem[]; } catch { items = []; }
  const createdAt = new Date(receipt.created_at);
  return <main className="public-receipt">
    <header><span className="brand-mark">B</span><div><p className="eyebrow">REÇU VÉRIFIÉ PAR BARAFOR</p><h1>{receipt.shop_name}</h1></div></header>
    <section className={`public-receipt-card ${receipt.cancelled ? "cancelled" : ""}`}>
      <div className="receipt-status"><span>{receipt.cancelled ? "×" : "✓"}</span><div><b>{receipt.cancelled ? "Reçu annulé" : "Paiement enregistré"}</b><small>{receipt.receipt_id}</small></div></div>
      <div className="public-receipt-lines">{items.map((item, index) => <p key={`${item.name}-${index}`}><span>{item.qty} × {item.name}</span><b>{money(item.qty * item.price, receipt.currency)}</b></p>)}</div>
      <div className="public-receipt-total"><span>Total</span><strong>{money(receipt.total, receipt.currency)}</strong></div>
      <dl><div><dt>Paiement</dt><dd>{receipt.payment_method}</dd></div><div><dt>Date</dt><dd>{Number.isNaN(createdAt.getTime()) ? receipt.created_at : new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(createdAt)}</dd></div></dl>
    </section>
    <p className="public-receipt-note">Ce reçu est conservé par BARAFOR. Revenez avec le même QR pour le consulter.</p>
  </main>;
}
