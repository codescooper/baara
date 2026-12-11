"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import type { Receipt, Shop } from "../types";
import { lineTotal, money } from "../lib/utils";

type Props = { receipt: Receipt; shop: Shop; onClose: () => void; onIssueClaim?: () => Promise<string> };

export function ReceiptModal({ receipt, shop, onClose, onIssueClaim }: Props) {
  const [claim,setClaim]=useState(""),[issuing,setIssuing]=useState(false),[claimError,setClaimError]=useState("");
  const [claimOpen, setClaimOpen] = useState(false);
  const canIssueClaim = Boolean(onIssueClaim && receipt.qrToken && !receipt.cancelled);
  const [text, setText] = useState("Partager le reçu");
  const [qrImage, setQrImage] = useState("");
  const [browserOrigin, setBrowserOrigin] = useState("");
  const receiptUrl = useMemo(() => {
    const origin = (process.env.NEXT_PUBLIC_BAARA_PUBLIC_ORIGIN || browserOrigin).replace(/\/$/, "");
    return receipt.qrToken && origin ? `${origin}/recu/${receipt.qrToken}` : "";
  }, [browserOrigin, receipt.qrToken]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setBrowserOrigin(window.location.origin));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!receiptUrl) return;
    QRCode.toDataURL(receiptUrl, { errorCorrectionLevel: "M", margin: 1, width: 220 }).then(setQrImage).catch(() => undefined);
  }, [receiptUrl]);

  const share = async () => {
    const details = [
      `${shop.name} · Reçu ${receipt.id}`, receipt.date,
      ...receipt.items.map((item) => `${item.qty} × ${item.name} — ${money(lineTotal(item.price, item.qty), shop.currency)}`),
      `Total : ${money(receipt.total, shop.currency)}`, `Paiement : ${receipt.method}`,
      receiptUrl ? `Reçu permanent : ${receiptUrl}` : "", "Géré avec BARAFOR",
    ].filter(Boolean).join("\n");
    try {
      if (navigator.share) await navigator.share({ title: `Reçu ${receipt.id}`, text: details });
      else {
        await navigator.clipboard.writeText(details);
        setText("Reçu copié ✓");
        setTimeout(() => setText("Partager le reçu"), 1800);
      }
    } catch { /* partage annulé */ }
  };

  return <div className="modal-backdrop">
    <section className="modal receipt-shell" role="dialog" aria-modal="true" aria-label="Aperçu du reçu thermique">
      <div className="receipt-format-note"><span>APERÇU TICKET 58 MM</span><small>Le papier sera découpé après le QR</small></div>
      <article className="receipt receipt-ticket">
        <header><b>{shop.name}</b><small>Reçu de vente · BARAFOR</small></header>
        <p className="receipt-ticket-id">{receipt.id}<br />{receipt.date}</p>
        <div className="receipt-lines">
          {receipt.items.map((item, index) => <p key={index}>
            <span><b>{item.name}</b><small>{item.qty} × {money(item.price, shop.currency)}</small></span>
            <strong>{money(lineTotal(item.price, item.qty), shop.currency)}</strong>
          </p>)}
        </div>
        <div className="receipt-ticket-total"><span>TOTAL</span><strong>{money(receipt.total, shop.currency)}</strong></div>
        <div className="receipt-ticket-meta"><span>Paiement</span><b>{receipt.method}</b></div>
        {qrImage && <div className="receipt-qr">
          <Image unoptimized src={qrImage} width={150} height={150} alt="QR permanent de ce reçu" />
          <b>Scannez pour retrouver ce reçu</b><small>Ce QR reste valable dans le temps.</small>
        </div>}
        <footer>Merci pour votre achat<br /><b>Reçu vérifiable avec BARAFOR</b></footer>
      </article>
      <div className="receipt-actions">
        <button className="confirm" onClick={share}>↗ {text}</button>
        <div className="receipt-tools">
          <button className="outline-button" onClick={() => window.print()}>Imprimer</button>
          {canIssueClaim&&<button type="button" className="outline-button" aria-expanded={claimOpen} aria-controls="receipt-client-code" onClick={()=>setClaimOpen(!claimOpen)}>Code client</button>}
        </div>
      </div>
      {canIssueClaim&&onIssueClaim&&<div id="receipt-client-code" className="receipt-claim-panel" hidden={!claimOpen}>
        <p>Donnez ce code uniquement au client, à part du QR. Il ne sera pas réaffiché. Valable 90 jours.</p>
        {!claim&&<button type="button" className="outline-button" disabled={issuing} onClick={async()=>{
          setClaimError("");setIssuing(true);
          try{setClaim(await onIssueClaim());}catch(e){setClaimError(e instanceof Error?e.message:"Code indisponible.");}
          finally{setIssuing(false);}
        }}>Créer un code privé</button>}
        {claim&&<><code style={{overflowWrap:"anywhere",userSelect:"all"}}>{claim}</code><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(claim);}catch{setClaimError("Sélectionnez le code et copiez-le.");}}}>Copier le code</button></>}
        {claimError&&<p role="alert">{claimError}</p>}
      </div>}
      <button className="secondary-button" onClick={onClose}>Terminer</button>
    </section>
  </div>;
}
