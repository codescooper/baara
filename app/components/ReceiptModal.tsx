"use client";

import Image from "next/image";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import type { Receipt, Shop } from "../types";
import { money } from "../lib/utils";

type Props = {
  receipt: Receipt;
  shop: Shop;
  onClose: () => void;
};

export function ReceiptModal({ receipt, shop, onClose }: Props) {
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
      `${shop.name} · Reçu ${receipt.id}`,
      receipt.date,
      ...receipt.items.map(
        (i) => `${i.qty} × ${i.name} — ${money(i.qty * i.price, shop.currency)}`
      ),
      `Total : ${money(receipt.total, shop.currency)}`,
      `Paiement : ${receipt.method}`,
      receiptUrl ? `Reçu permanent : ${receiptUrl}` : "",
      "Géré avec BARAFOR",
    ].filter(Boolean).join("\n");

    try {
      if (navigator.share) {
        await navigator.share({ title: `Reçu ${receipt.id}`, text: details });
      } else {
        await navigator.clipboard.writeText(details);
        setText("Reçu copié ✓");
        setTimeout(() => setText("Partager le reçu"), 1800);
      }
    } catch {
      // partage annulé
    }
  };

  return (
    <div className="modal-backdrop">
      <section className="modal receipt">
        <div className="success-check">✓</div>
        <p className="eyebrow">VENTE TERMINÉE · {shop.name}</p>
        <h2>{money(receipt.total, shop.currency)}</h2>
        <small>
          {receipt.id} · {receipt.date}
        </small>
        <div className="receipt-lines">
          {receipt.items.map((i, n) => (
            <p key={n}>
              <span>
                {i.qty} × {i.name}
              </span>
              <b>{money(i.qty * i.price, shop.currency)}</b>
            </p>
          ))}
          <p>
            <span>Paiement</span>
            <b>{receipt.method}</b>
          </p>
        </div>
        {qrImage && <div className="receipt-qr">
          <Image unoptimized src={qrImage} width={150} height={150} alt="QR permanent de ce reçu" />
          <div><b>Le reçu reste accessible</b><small>Le client scanne ce QR maintenant ou plus tard.</small></div>
        </div>}
        <div className="receipt-actions">
          <button className="confirm" onClick={share}>
            ↗ {text}
          </button>
          <button className="outline-button" onClick={() => window.print()}>
            Imprimer
          </button>
        </div>
        <button className="secondary-button" onClick={onClose}>
          Terminer
        </button>
      </section>
    </div>
  );
}
