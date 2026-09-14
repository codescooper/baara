"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import Image from "next/image";
import type { Product, Shop } from "../types";
import { money } from "../lib/utils";
import { readApiJson } from "../lib/http";
import { ProductVisual } from "./ProductVisual";

type PrintFormat = "a4" | "roll";

export function QrLabels({ products, shop, onPrint }: { products: Product[]; shop: Shop; onPrint?: (format: PrintFormat, count: number) => void }) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(products.flatMap((product) => product.qrId ? [product.qrId] : [])));
  const [format, setFormat] = useState<PrintFormat>("a4");
  const [images, setImages] = useState<Record<string, string>>({});
  const [scanStats, setScanStats] = useState<Record<string, { count: number; last: string | null }>>({});
  const [browserOrigin, setBrowserOrigin] = useState("");
  const configuredOrigin = process.env.NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN || "";
  const publicOrigin = (configuredOrigin || browserOrigin).replace(/\/$/, "");
  const isBetaOrigin = !configuredOrigin && Boolean(browserOrigin);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setBrowserOrigin(window.location.origin));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all(products.filter((product) => product.qrId).map(async (product) => {
      const image = await QRCode.toDataURL(`${publicOrigin}/qr/${product.qrId}`, { errorCorrectionLevel: "M", margin: 1, width: 240 });
      return [product.qrId!, image] as const;
    })).then((entries) => { if (!cancelled) setImages(Object.fromEntries(entries)); });
    return () => { cancelled = true; };
  }, [products, publicOrigin]);

  useEffect(() => {
    fetch("/api/qr").then((response) => readApiJson<{ stats?: Array<{ qr_id: string; scan_count: number; last_scanned_at: string | null }> }>(response, "Impossible de charger les statistiques QR.")).then((data) => {
      setScanStats(Object.fromEntries((data.stats || []).map((item) => [item.qr_id, { count: item.scan_count, last: item.last_scanned_at }])));
    }).catch(() => undefined);
  }, [products]);

  const chosen = useMemo(() => products.filter((product) => product.qrId && selected.has(product.qrId)), [products, selected]);
  const toggle = (qrId: string) => setSelected((current) => { const next = new Set(current); if (next.has(qrId)) next.delete(qrId); else next.add(qrId); return next; });
  const selectAll = () => setSelected(new Set(products.flatMap((product) => product.qrId ? [product.qrId] : [])));
  const downloadSheet = () => {
    const escape = (value: string) => value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
    const labels = chosen.flatMap((product) => product.qrId && images[product.qrId] ? [`<article><img src="${images[product.qrId]}" alt=""><div><b>${escape(product.name)}</b><strong>${escape(money(product.price, shop.currency))}</strong><small>${escape(shop.name)} · ${escape(product.unit)}</small></div></article>`] : []).join("");
    if (!labels) return;
    const isRoll = format === "roll";
    const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>QR BARAFOR</title><style>@page{margin:7mm}*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;display:${isRoll ? "block" : "grid"};grid-template-columns:repeat(4,47mm);grid-auto-rows:33mm;gap:2mm}article{width:${isRoll ? "40mm" : "auto"};height:${isRoll ? "30mm" : "auto"};display:flex;align-items:center;gap:2mm;padding:2mm;border:${isRoll ? "0" : "1px dashed #888"};break-inside:avoid;${isRoll ? "page-break-after:always" : ""}}img{width:${isRoll ? "26mm" : "27mm"};height:${isRoll ? "26mm" : "27mm"}}div{display:grid;gap:1mm;min-width:0}b,strong,small{overflow:hidden;overflow-wrap:anywhere}b,strong{font-size:${isRoll ? "7.5pt" : "9pt"}}small{font-size:${isRoll ? "5.5pt" : "6.5pt"}}</style><body>${labels}<script>window.onload=()=>window.print()<\/script></body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `barafor-qr-${format}.html`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return <div className="qr-module">
    <section className="panel qr-intro">
      <div><p className="eyebrow">ÉTIQUETTES PRODUITS</p><h2>Créer et imprimer les QR</h2><p>Le QR d&rsquo;un produit ne change pas si vous modifiez son nom ou son prix. Sélectionnez les produits, choisissez le papier, puis imprimez.</p></div>
      <div className={`qr-origin-note ${isBetaOrigin ? "beta" : ""}`}><b>{isBetaOrigin ? "Test d’impression activé" : "Adresse permanente"}</b><span>{publicOrigin || "Préparation de l’adresse…"}</span><small>{isBetaOrigin ? "Ces QR utilisent l’adresse bêta actuelle. Ils sont faits pour vos essais ; imprimez la série définitive après le choix du domaine permanent." : "Gardez ce domaine après la migration pour que les étiquettes déjà imprimées continuent de fonctionner."}</small></div>
    </section>

    <section className="panel qr-controls">
      <div className="qr-control-row"><button className="outline-button" type="button" onClick={selectAll}>Tout sélectionner</button><button className="outline-button" type="button" onClick={() => setSelected(new Set())}>Tout enlever</button><strong>{chosen.length} sélectionné(s)</strong></div>
      <fieldset><legend>Format d&rsquo;impression</legend><label><input type="radio" name="format" checked={format === "a4"} onChange={() => setFormat("a4")} /> Feuille A4 à découper</label><label><input type="radio" name="format" checked={format === "roll"} onChange={() => setFormat("roll")} /> Petite imprimante 40 × 30 mm</label></fieldset>
      <button className="confirm" type="button" disabled={!chosen.length || !publicOrigin} onClick={() => { onPrint?.(format, chosen.length); window.print(); }}>🖨 Imprimer {chosen.length || "les"} étiquette(s)</button>
      <button className="outline-button qr-download" type="button" disabled={!chosen.length || chosen.some((product) => !product.qrId || !images[product.qrId])} onClick={downloadSheet}>↓ Télécharger la planche</button>
      <small>Dans la fenêtre d&rsquo;impression, vous pouvez aussi choisir « Enregistrer en PDF ».</small>
    </section>

    <section className="panel qr-product-list" aria-label="Produits disponibles">
      {products.map((product) => product.qrId && <label key={product.qrId} className={selected.has(product.qrId) ? "selected" : ""}>
        <input type="checkbox" checked={selected.has(product.qrId)} onChange={() => toggle(product.qrId!)} />
        <ProductVisual product={product} className="qr-product-visual" /><span><b>{product.name}</b><small>{money(product.price, shop.currency)} · {product.stock} {product.unit}</small><small>{scanStats[product.qrId]?.count || 0} scan(s)</small></span>
        {images[product.qrId] && <Image unoptimized width={54} height={54} src={images[product.qrId]} alt={`QR du produit ${product.name}`} />}
      </label>)}
      {!products.length && <div className="journal-empty">Ajoutez d&rsquo;abord un produit dans Stock.</div>}
    </section>

    <div className={`qr-print-sheet ${format}`} aria-hidden="true">
      {chosen.map((product) => product.qrId && <article key={product.qrId}>
        {images[product.qrId] && <Image unoptimized width={240} height={240} src={images[product.qrId]} alt="" />}
        <div><b>{product.name}</b><strong>{money(product.price, shop.currency)}</strong><small>{shop.name} · {product.unit}</small></div>
      </article>)}
    </div>
  </div>;
}
