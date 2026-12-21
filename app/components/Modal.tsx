"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

// The window used by the workshop and the team. A click outside does not close it (a
// half-typed deposit would be lost); `guard` also asks before closing once something was typed.
export function Modal({ title, className = "", guard = false, onClose, children }: { title: string; className?: string; guard?: boolean; onClose: () => void; children: ReactNode }) {
  const titleId = useId();
  const box = useRef<HTMLElement>(null);
  const typed = useRef(false);
  const close = () => {
    if (guard && typed.current && !window.confirm("Fermer sans enregistrer ce que vous avez saisi ?")) return;
    onClose();
  };
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus();
    const escape = (event: KeyboardEvent) => {
      // Only the window on top answers (a scanner can be open above this one).
      const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (event.key === "Escape" && open[open.length - 1] === box.current) closeRef.current();
    };
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("keydown", escape); document.body.style.overflow = overflow; before?.focus?.(); };
  }, []);
  return <div className="modal-backdrop">
    <section ref={box} tabIndex={-1} className={`modal sheet ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId} onInput={() => { typed.current = true; }}>
      <button type="button" className="close" aria-label="Fermer" onClick={close}>×</button>
      <h2 id={titleId}>{title}</h2>
      {children}
    </section>
  </div>;
}
