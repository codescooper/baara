"use client";

import { useEffect } from "react";

const RESET_MARKER = "baara-local-cache-reset-v3";

export default function LocalPreviewCacheReset() {
  useEffect(() => {
    if (
      process.env.NEXT_PUBLIC_BAARA_E2E === "true" ||
      window.sessionStorage.getItem("baara-e2e-session") === "true"
    ) return;

    const isLocalPreview =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (!isLocalPreview || !("serviceWorker" in navigator)) return;

    const resetLocalCache = async () => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));

      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((key) => key.startsWith("baara-")).map((key) => caches.delete(key)),
        );
      }

      if (sessionStorage.getItem(RESET_MARKER)) return;
      sessionStorage.setItem(RESET_MARKER, "done");
      window.location.reload();
    };

    resetLocalCache().catch(() => undefined);
  }, []);

  return null;
}
