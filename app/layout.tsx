import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "QR SHOP — Gérez votre commerce simplement",
  description: "Caisse, stock, dépenses et reçus accessibles depuis votre téléphone.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
  openGraph: {
    title: "QR SHOP — Scanner. Gérer. Développer.",
    description: "La gestion simple et accessible des commerces africains.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "QR SHOP" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "QR SHOP", statusBarStyle: "black-translucent" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body className={manrope.variable}>{children}</body></html>;
}
