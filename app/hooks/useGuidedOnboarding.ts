"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { View } from "../types";
import { FEATURE_GUIDES } from "../lib/feature-guides";

const VERSION = 1;
const storageKey = (identityKey: string) => `barafor-guides:v${VERSION}:${identityKey}`;

export function useGuidedOnboarding(identityKey: string, view: View, enabled: boolean) {
  const [scope, setScope] = useState("");
  const [seen, setSeen] = useState<View[]>([]);
  const [activeGuide, setActiveGuide] = useState<View | null>(null);

  useEffect(() => {
    if (!identityKey) return;
    let stored: View[] = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey(identityKey)) || "[]");
      if (Array.isArray(parsed)) stored = parsed.filter((item): item is View => typeof item === "string" && Boolean(FEATURE_GUIDES[item as View]));
    } catch { try { localStorage.removeItem(storageKey(identityKey)); } catch { /* stockage indisponible */ } }
    const timer = window.setTimeout(() => {
      setSeen([...new Set(stored)]);
      setScope(identityKey);
      setActiveGuide(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [identityKey]);

  useEffect(() => {
    // Only the home page explains itself, once. Every other guide is opened from « Aide »: a
    // window in front of each new screen got in the way of the work.
    if (view !== "accueil" || !enabled || !identityKey || scope !== identityKey || !FEATURE_GUIDES[view] || seen.includes(view)) return;
    const timer = window.setTimeout(() => setActiveGuide(view), 0);
    return () => window.clearTimeout(timer);
  }, [enabled, identityKey, scope, seen, view]);

  const completeGuide = useCallback((guideView: View) => {
    setSeen((current) => {
      const next = current.includes(guideView) ? current : [...current, guideView];
      if (identityKey) { try { localStorage.setItem(storageKey(identityKey), JSON.stringify(next)); } catch { /* le tutoriel reste utilisable sans persistance */ } }
      return next;
    });
    setActiveGuide(null);
  }, [identityKey]);

  return useMemo(() => ({
    activeGuide,
    seen,
    openGuide: (guideView: View) => { if (FEATURE_GUIDES[guideView]) setActiveGuide(guideView); },
    closeGuide: () => setActiveGuide(null),
    completeGuide,
  }), [activeGuide, completeGuide, seen]);
}
