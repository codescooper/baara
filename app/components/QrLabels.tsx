"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import Image from "next/image";
import type { Product, Shop } from "../types";
import { money } from "../lib/utils";
import { readApiJson } from "../lib/http";
import { ProductVisual } from "./ProductVisual";

import { fitsLabelTitle, getTitleSize, labelDimensions, labelDocument, labelStyle, p5LabelPng, type PrintFormat } from "../lib/print-labels";

export function QrLabels({ products, shop, onPrint }: { products: Product[]; shop: Shop; onPrint?: (format: PrintFormat, count: number) => void }) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [labelTitles, setLabelTitles] = useState<Record<number, string>>({});
  const [pngError,setPngError]=useState("");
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
    if (!publicOrigin) return;
    let cancelled = false;
    Promise.all(products.filter((product) => product.qrId).map(async (product) => {
      const image = await QRCode.toDataURL(`${publicOrigin}/qr/${product.qrId}`, { errorCorrectionLevel: "M", margin: 4, width: 240 });
      return [product.qrId!, image] as const;
    })).then((entries) => { if (!cancelled) setImages(Object.fromEntries(entries)); }).catch(() => { if (!cancelled) setImages({}); });
    return () => { cancelled = true; };
  }, [products, publicOrigin]);

  useEffect(() => {
    fetch("/api/qr").then((response) => readApiJson<{ stats?: Array<{ qr_id: string; scan_count: number; last_scanned_at: string | null }> }>(response, "Impossible de charger les statistiques QR.")).then((data) => {
      setScanStats(Object.fromEntries((data.stats || []).map((item) => [item.qr_id, { count: item.scan_count, last: item.last_scanned_at }])));
    }).catch(() => undefined);
  }, [products]);

  const available = useMemo(() => products.filter((product) => Boolean(product.qrId)), [products]);
  const chosen = useMemo(() => available.filter((product) => selected.has(product.id)), [available, selected]);
  const toggle = (id: number) => setSelected((current) => {
    const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next;
  });
  const selectAll = () => setSelected(new Set(available.map((product) => product.id)));
  const printProducts = chosen.map((product) => ({...product, name: labelTitles[product.id]?.trim() || product.name}));
  const canvas = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  const tooLong = new Set(canvas ? printProducts.filter((product) => !fitsLabelTitle(product.name, format, canvas)).map((product) => product.id) : []);
  const canPrint = !tooLong.size && Boolean(publicOrigin) && chosen.length > 0 && chosen.every((product) => Boolean(images[product.qrId!]));
  const preview = printProducts[0] || available[0];
  const paperSize = `${labelDimensions[format].width} × ${labelDimensions[format].height} mm`;
  // Avoid rendering the application layout and browser sheet defaults on thermal stock.
  function openSheet(download: boolean) {
    if (!canPrint) return;
    const html = labelDocument(format, printProducts, shop, images);
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    if (download) {
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `barafor-qr-${format}.html`;
      anchor.click();
    } else {
      window.open(url, "_blank", "noopener");
      onPrint?.(format, chosen.length);
    }
    // Leave time for the new tab to read the document, including its inline QR images.
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function downloadP5() {
    if (!canPrint || format!=="roll50" || printProducts.length!==1) return;
    setPngError("");
    const product=printProducts[0];
    try {
      const code=QRCode.create(`${publicOrigin}/qr/${product.qrId}`,{errorCorrectionLevel:"M"});
      const link=document.createElement("a");
      link.href=p5LabelPng(product.name,money(product.price,shop.currency),product.unit,code.modules);
      link.download="barafor-etiquette-p5-50x30.png";
      link.click();
    }catch(error){setPngError(error instanceof Error?error.message:"Impossible de créer cette étiquette PNG.");}
  }

  return <div className="qr-module">
    <style>{labelStyle}</style>
    <section className="panel qr-intro">
      <div><p className="eyebrow">ÉTIQUETTES PRODUITS</p><h2>Créer et imprimer les QR</h2><p>Le QR garde la même adresse si le nom ou le prix change. Imprimez ou téléchargez l’étiquette complète pour avoir le nom au-dessus du QR.</p></div>
      <div className={`qr-origin-note ${isBetaOrigin ? "beta" : ""}`}><b>{isBetaOrigin ? "Test d’impression activé" : "Adresse permanente"}</b><span>{publicOrigin || "Préparation de l’adresse…"}</span><small>{isBetaOrigin ? "Ces QR utilisent l’adresse bêta actuelle. Ils sont faits pour vos essais ; imprimez la série définitive après le choix du domaine permanent." : "Gardez ce domaine après la migration pour que les étiquettes déjà imprimées continuent de fonctionner."}</small></div>
    </section>

    <section className="panel qr-controls">
      <div className="qr-control-row"><button className="outline-button" type="button" disabled={!available.length || chosen.length === available.length} onClick={selectAll}>Tout sélectionner</button><button className="outline-button" type="button" disabled={!chosen.length} onClick={() => setSelected(new Set())}>Tout enlever</button><strong role="status">{chosen.length} sélectionné(s) / {available.length}</strong></div>
      <fieldset><legend>Format d&rsquo;impression</legend><label><input type="radio" name="format" checked={format === "a4"} onChange={() => setFormat("a4")} /> Feuille A4 à découper</label><label><input type="radio" name="format" checked={format === "roll"} onChange={() => setFormat("roll")} /> Petite imprimante 40 × 30 mm</label><label><input type="radio" name="format" checked={format === "roll50"} onChange={() => setFormat("roll50")} /> P5 · 50 × 30 mm</label></fieldset>
      <div className="qr-layout-preview">
        <p><b>Aperçu {format !== "a4" ? `${paperSize} · une étiquette par page` : "A4 · quatre étiquettes par rangée"}</b></p>
        {preview?.qrId && images[preview.qrId] ? <article className={`barafor-label preview ${format}`} aria-label="Aperçu d’une étiquette">
          <b className={`barafor-label-title ${getTitleSize(preview.name)}`}>{preview.name}</b>
          <div className="barafor-label-details"><Image unoptimized width={240} height={240} src={images[preview.qrId]} alt="" />
          <div><strong>{money(preview.price, shop.currency)}</strong><small>{preview.unit}</small></div></div>
        </article> : <p>Aucune étiquette disponible pour l’instant.</p>}
      </div>
      {(tooLong.size > 0 || chosen.some((p)=>Object.hasOwn(labelTitles,p.id))) && <div className="qr-print-warning">
        {tooLong.size>0 && <b role="alert">{tooLong.size} titre(s) trop long(s) pour ce format.</b>}
        <p>Si le nom complet ne tient pas, choisissez un autre format ou saisissez un nom court uniquement pour l’impression. Un champ vide reprend le nom du Stock.</p>
        {chosen.filter((p) => tooLong.has(p.id) || Object.hasOwn(labelTitles,p.id)).map((p) => <label key={p.id}>
          Nom sur l’étiquette : {p.name}
          <input aria-label={`Nom sur l’étiquette pour ${p.name}`} maxLength={160} value={labelTitles[p.id] ?? p.name}
            onChange={(event) => setLabelTitles((titles) => ({...titles,[p.id]:event.target.value}))}/>
        </label>)}
      </div>}
      {tooLong.size === 0 && chosen.filter((p)=>Object.hasOwn(labelTitles,p.id)).map((p)=><button key={p.id} type="button" className="outline-button"
        onClick={()=>setLabelTitles((titles)=>{const next={...titles};delete next[p.id];return next;})}>Rétablir le nom d’origine de {p.name}</button>)}
      <button className="confirm" type="button" disabled={!canPrint} onClick={() => openSheet(false)}>⎙ Imprimer {chosen.length || "les"} étiquette(s)</button>
      <button className="outline-button qr-download" type="button" disabled={!canPrint} onClick={() => openSheet(true)}>Télécharger la planche</button>
      {format==="roll50"&&<>
        <button type="button" className="outline-button qr-download" disabled={!canPrint || chosen.length!==1} onClick={downloadP5}>Télécharger le PNG P5 · 400 × 240</button>
        <small>Pour le raccourci Windows P5, sélectionnez un seul produit et utilisez ce PNG avec le nom, le QR et le prix.</small>
        {pngError&&<p role="alert">{pngError}</p>}
      </>}
      <small>{format !== "a4" ? `Dans les réglages de l’imprimante, choisissez un papier ${paperSize} et une échelle de 100 %. Désactivez les en-têtes et pieds de page.` : "Le navigateur peut aussi enregistrer la planche en PDF depuis la fenêtre d’impression."}</small>
    </section>

    <section className="panel qr-product-list" aria-label="Produits disponibles">
      {products.map((product) => product.qrId && <label key={product.qrId} className={selected.has(product.id) ? "selected" : ""}>
        <input type="checkbox" checked={selected.has(product.id)} onChange={() => toggle(product.id)} />
        <ProductVisual product={product} className="qr-product-visual" /><span><b>{product.name}</b><small>{money(product.price, shop.currency)} · {product.stock} {product.unit}</small><small>{scanStats[product.qrId]?.count || 0} scan(s)</small></span>
        {images[product.qrId] && <span className="qr-ready-tag">QR prêt</span>}
      </label>)}
      {!products.length && <div className="journal-empty">Ajoutez d&rsquo;abord un produit dans Stock.</div>}
    </section>

  </div>;
}
