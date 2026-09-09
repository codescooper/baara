"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "../types";

const readQrId = (value: string) => {
  const trimmed = value.trim();
  if (/^[0-9a-f-]{36}$/i.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(/^\/qr\/([0-9a-f-]{36})\/?$/i);
    return match?.[1] || null;
  } catch {
    return null;
  }
};

export function QrScannerModal({ products, onAdd, onClose }: {
  products: Product[];
  onAdd: (id: number) => string | undefined;
  onClose: () => void;
}) {
  const [manual, setManual] = useState("");
  const [message, setMessage] = useState("Placez le QR du produit dans le cadre.");
  const [error, setError] = useState("");
  const onAddRef = useRef(onAdd);
  const productsRef = useRef(products);
  const lastScan = useRef({ code: "", at: 0 });

  useEffect(() => {
    onAddRef.current = onAdd;
    productsRef.current = products;
  }, [onAdd, products]);

  const acceptCode = (raw: string) => {
    const qrId = readQrId(raw);
    if (!qrId) { setError("Ce code n’est pas un QR produit BARAFOR."); return; }
    if (lastScan.current.code === qrId && Date.now() - lastScan.current.at < 1400) return;
    lastScan.current = { code: qrId, at: Date.now() };
    const product = productsRef.current.find((item) => item.qrId === qrId);
    if (!product) { setError("Ce produit n’appartient pas à cette boutique."); return; }
    if (product.stock <= 0) { setError(`${product.name} est en rupture de stock.`); return; }
    const name = onAddRef.current(product.id);
    if (!name) { setError("Le produit n’a pas pu être ajouté."); return; }
    setError("");
    setMessage(`✓ ${name} ajouté au panier. Scannez le produit suivant.`);
    navigator.vibrate?.(80);
  };

  useEffect(() => {
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    let disposed = false;
    import("html5-qrcode").then(async ({ Html5Qrcode }) => {
      if (disposed) return;
      scanner = new Html5Qrcode("barafor-qr-camera", { verbose: false });
      await scanner.start(
        { facingMode: "environment" },
        { fps: 8, qrbox: { width: 230, height: 230 }, aspectRatio: 1 },
        (decodedText) => acceptCode(decodedText),
        () => undefined,
      );
    }).catch(() => setError("La caméra n’est pas disponible. Collez ou saisissez le code ci-dessous."));
    return () => {
      disposed = true;
      if (scanner?.isScanning) void scanner.stop().then(() => scanner?.clear()).catch(() => undefined);
      else scanner?.clear();
    };
  }, []);

  return <div className="modal-backdrop">
    <section className="modal scanner-modal" role="dialog" aria-modal="true" aria-labelledby="scanner-title">
      <button type="button" className="close" aria-label="Fermer le scanner" onClick={onClose}>×</button>
      <p className="eyebrow">CAISSE RAPIDE</p>
      <h2 id="scanner-title">Scanner un produit</h2>
      <div id="barafor-qr-camera" className="qr-camera" />
      <p className={error ? "scanner-message error" : "scanner-message"} role="status">{error || message}</p>
      <form className="manual-scan" onSubmit={(event) => { event.preventDefault(); acceptCode(manual); setManual(""); }}>
        <label>Lecteur manuel ou douchette<input value={manual} onChange={(event) => setManual(event.target.value)} placeholder="Collez le lien ou le code QR" /></label>
        <button className="outline-button" type="submit">Ajouter</button>
      </form>
      <button className="confirm" type="button" onClick={onClose}>Voir mon panier</button>
    </section>
  </div>;
}
