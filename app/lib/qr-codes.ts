// One reader for every BARAFOR QR code. Each kind keeps its own data and its
// own privacy rules; only the recognition is shared.
//   product : public label of an item  → /qr/<uuid>
//   receipt : proof of purchase         → /recu/<uuid>
//   repair  : secret deposit-slip code  → /suivi#<32 hex> (fragment, never sent to a server)
export type BaraforCode =
  | { kind: "product"; id: string }
  | { kind: "receipt"; token: string }
  | { kind: "repair"; token: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REPAIR = /^[0-9a-f]{32}$/i;

export function readBaraforCode(raw: string): BaraforCode | null {
  const value = raw.trim();
  if (!value) return null;
  // A hand scanner or a pasted code: a bare UUID stays a product label, as before.
  if (UUID.test(value)) return { kind: "product", id: value.toLowerCase() };
  if (REPAIR.test(value)) return { kind: "repair", token: value.toLowerCase() };
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const path = url.pathname.replace(/\/+$/, "");
  const product = path.match(/^\/qr\/([^/]+)$/);
  if (product && UUID.test(product[1])) return { kind: "product", id: product[1].toLowerCase() };
  const receipt = path.match(/^\/recu\/([^/]+)$/);
  if (receipt && UUID.test(receipt[1])) return { kind: "receipt", token: receipt[1].toLowerCase() };
  const fragment = url.hash.slice(1).trim();
  if (path === "/suivi" && REPAIR.test(fragment)) return { kind: "repair", token: fragment.toLowerCase() };
  return null;
}

export const codeLabels: Record<BaraforCode["kind"], string> = {
  product: "une étiquette produit",
  receipt: "un reçu de vente",
  repair: "un bon de dépôt de réparation",
};

// Public page of a code, opened in a new tab when the current screen cannot use it.
export function publicCodeUrl(code: BaraforCode) {
  if (code.kind === "product") return "/qr/" + code.id;
  if (code.kind === "receipt") return "/recu/" + code.token;
  return "/suivi#" + code.token;
}

// What the current screen did with a scanned code. `link` offers the code's own
// page when this screen cannot use it; `close` ends the scan once the job is done.
export type ScanOutcome = {
  ok: boolean;
  message: string;
  link?: { label: string; href: string };
  close?: boolean;
};

type SellableProduct = { id: number; name: string; stock: number; qrId?: string };

// The checkout sells product labels; any other BARAFOR code is recognised and sent
// to the place that handles it instead of a vague « not a product » error.
export function cashierScan(code: BaraforCode, products: SellableProduct[], onAdd: (id: number) => string | undefined, onOpenRepair?: (token: string) => void): ScanOutcome {
  if (code.kind === "repair") {
    if (onOpenRepair) { onOpenRepair(code.token); return { ok: true, message: "Bon de dépôt reconnu : ouverture du dossier dans l’Atelier.", close: true }; }
    return { ok: false, message: "C’est " + codeLabels.repair + ".", link: { label: "Voir l’avancement de la réparation", href: publicCodeUrl(code) } };
  }
  if (code.kind === "receipt") return { ok: false, message: "C’est " + codeLabels.receipt + ", pas un produit.", link: { label: "Ouvrir le reçu", href: publicCodeUrl(code) } };
  const product = products.find((item) => item.qrId?.toLowerCase() === code.id);
  if (!product) return { ok: false, message: "Ce produit n’appartient pas à cette boutique.", link: { label: "Voir la fiche du produit", href: publicCodeUrl(code) } };
  if (product.stock <= 0) return { ok: false, message: `${product.name} est en rupture de stock.` };
  const name = onAdd(product.id);
  if (!name) return { ok: false, message: "Le produit n’a pas pu être ajouté." };
  return { ok: true, message: `✓ ${name} ajouté au panier. Scannez le produit suivant.` };
}

// The workshop opens the file of a scanned deposit slip; other codes keep their own page.
export function workshopScan(code: BaraforCode, repairs: { id: string; token: string }[], onOpen: (id: string) => void): ScanOutcome {
  if (code.kind !== "repair") return { ok: false, message: "C’est " + codeLabels[code.kind] + " : l’Atelier lit les bons de dépôt.", link: { label: code.kind === "product" ? "Voir la fiche du produit" : "Ouvrir le reçu", href: publicCodeUrl(code) } };
  const repair = repairs.find((item) => item.token.toLowerCase() === code.token);
  if (!repair) return { ok: false, message: "Ce bon de dépôt n’appartient pas à cet atelier." };
  onOpen(repair.id);
  return { ok: true, message: "Dossier " + repair.id + " ouvert.", close: true };
}
