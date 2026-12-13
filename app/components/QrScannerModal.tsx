"use client";

import { useEffect, useRef, useState } from "react";
import { readBaraforCode, type BaraforCode, type ScanOutcome } from "../lib/qr-codes";

// One camera scanner for the whole app: it recognises every BARAFOR code and lets
// the screen that opened it decide what to do (add to the cart, open a repair…).
export function QrScannerModal({ eyebrow, title, hint, manualLabel = "Valider", doneLabel, onCode, onClose }: {
  eyebrow: string;
  title: string;
  hint: string;
  manualLabel?: string;
  doneLabel: string;
  onCode: (code: BaraforCode) => ScanOutcome;
  onClose: () => void;
}) {
  const [manual, setManual] = useState("");
  const [outcome, setOutcome] = useState<ScanOutcome>({ ok: true, message: hint });
  // Kept apart from the scan result: a late camera failure must not hide what a scan just did.
  const [cameraError, setCameraError] = useState("");
  const onCodeRef = useRef(onCode);
  const onCloseRef = useRef(onClose);
  const lastScan = useRef({ code: "", at: 0 });

  useEffect(() => {
    onCodeRef.current = onCode;
    onCloseRef.current = onClose;
  }, [onCode, onClose]);

  const acceptCode = (raw: string) => {
    const code = readBaraforCode(raw);
    if (!code) { setOutcome({ ok: false, message: "Ce code n’est pas un QR BARAFOR." }); return; }
    const key = code.kind + ":" + (code.kind === "product" ? code.id : code.token);
    if (lastScan.current.code === key && Date.now() - lastScan.current.at < 1400) return;
    lastScan.current = { code: key, at: Date.now() };
    const result = onCodeRef.current(code);
    setOutcome(result);
    if (result.ok) navigator.vibrate?.(80);
    if (result.close) onCloseRef.current();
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
    }).catch(() => { if (!disposed) setCameraError("La caméra n’est pas disponible. Collez ou saisissez le code ci-dessous."); });
    return () => {
      disposed = true;
      if (scanner?.isScanning) void scanner.stop().then(() => scanner?.clear()).catch(() => undefined);
      else scanner?.clear();
    };
  }, []);

  return <div className="modal-backdrop">
    <section className="modal scanner-modal" role="dialog" aria-modal="true" aria-labelledby="scanner-title">
      <button type="button" className="close" aria-label="Fermer le scanner" onClick={onClose}>×</button>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id="scanner-title">{title}</h2>
      <div id="barafor-qr-camera" className="qr-camera" />
      {cameraError && <p className="scanner-message error">{cameraError}</p>}
      <p className={outcome.ok ? "scanner-message" : "scanner-message error"} role="status">{outcome.message}</p>
      {outcome.link && <p className="scanner-link"><a href={outcome.link.href} target="_blank" rel="noopener">{outcome.link.label} ↗</a></p>}
      <form className="manual-scan" onSubmit={(event) => { event.preventDefault(); acceptCode(manual); setManual(""); }}>
        <label>Lecteur manuel ou douchette<input value={manual} onChange={(event) => setManual(event.target.value)} placeholder="Collez le lien ou le code QR" /></label>
        <button className="outline-button" type="submit">{manualLabel}</button>
      </form>
      <button className="confirm" type="button" onClick={onClose}>{doneLabel}</button>
    </section>
  </div>;
}
