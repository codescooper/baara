import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import LocalPreviewCacheReset from "./components/LocalPreviewCacheReset";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "BAARA — Votre activité, bien gérée.",
  description: "Caisse, stock, dépenses et reçus accessibles depuis votre téléphone.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "BAARA — Votre activité, bien gérée.",
    description: "La gestion simple et accessible des commerces africains.",
    images: [{ url: "/og-baara.png", width: 1200, height: 630, alt: "BAARA" }],
  },
  twitter: { card: "summary_large_image", images: ["/og-baara.png"] },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "BAARA", statusBarStyle: "black-translucent" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body className={manrope.variable}><LocalPreviewCacheReset />{children}</body></html>;
}
