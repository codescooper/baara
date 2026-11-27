import { env } from "../../../server/runtime.ts";
import { notFound } from "next/navigation";
import { money } from "../../lib/utils";

export const dynamic = "force-dynamic";

type QrProduct = { product_name: string; shop_name: string; price: number; currency: string; unit: string; active: number; updated_at: string };

export default async function ProductQrPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[0-9a-f-]{20,64}$/i.test(code)) notFound();
  const product = await env.DB.prepare("SELECT product_name, shop_name, price, currency, unit, active, updated_at FROM product_qr_catalog WHERE qr_id=? AND active=1 LIMIT 1").bind(code).first<QrProduct>();
  if (!product) notFound();
  await env.DB.prepare("UPDATE product_qr_catalog SET scan_count=scan_count+1, last_scanned_at=CURRENT_TIMESTAMP WHERE qr_id=?").bind(code).run();
  const updatedAt = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(product.updated_at) ? product.updated_at : `${product.updated_at.replace(" ", "T")}Z`);
  return <main className="public-product"><span className="brand-mark">B</span><p className="eyebrow">PRODUIT VÉRIFIÉ PAR BARAFOR</p><h1 style={{ overflowWrap: "anywhere", maxWidth: "calc(100vw - 50px)" }}>{product.product_name}</h1><strong>{money(product.price, product.currency)}</strong><p>Prix pour {product.unit}</p><section><small>Boutique</small><b>{product.shop_name}</b></section><small>Fiche actualisée le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" }).format(updatedAt)}</small></main>;
}
