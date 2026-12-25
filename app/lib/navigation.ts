import type { IconName } from "../components/Icon";
import type { ShopPermissions, View } from "../types";

// The menu in one place, for the sidebar, the phone and the tabs under the title. Screens
// that go together share one entry: seven entries at most instead of thirteen.
export type Tab = { view: View; label: string };
export type Section = { id: string; label: string; icon: IconName; tabs: Tab[] };

export function menuSections(permissions: ShopPermissions, options: { workshop: boolean; owner: boolean }): Section[] {
  const tab = (shown: boolean, view: View, label: string): Tab[] => shown ? [{ view, label }] : [];
  const sections: Section[] = [
    // Over a period: the owner only. The rest of the team works day by day.
    { id: "accueil", label: "Accueil", icon: "home", tabs: [{ view: "accueil", label: "Aujourd’hui" }, ...tab(options.owner, "bilan", "Bilan")] },
    { id: "caisse", label: "Caisse", icon: "cart", tabs: tab(permissions.sell, "caisse", "Caisse") },
    { id: "atelier", label: "Atelier", icon: "wrench", tabs: tab(options.workshop, "atelier", "Atelier") },
    { id: "stock", label: "Stock", icon: "box", tabs: [...tab(permissions.viewStock, "stock", "Produits"), ...tab(permissions.manageQr, "qr", "Étiquettes QR")] },
    { id: "argent", label: "Argent", icon: "wallet", tabs: [...tab(permissions.manageExpenses, "depenses", "Dépenses"), ...tab(permissions.manageCredits, "credit", "Crédits clients"), ...tab(permissions.closeDay, "outils", "Clôture et ventes")] },
    { id: "equipe", label: "Équipe", icon: "team", tabs: tab(permissions.manageTeam, "equipe", "Équipe") },
    { id: "plus", label: "Plus", icon: "more", tabs: [...tab(permissions.viewDailyBalance, "journal", "Journal"), ...tab(options.owner, "reglages", "Ma boutique"), ...tab(permissions.manageShare, "partage", "Partage"), { view: "aide", label: "Aide" }] },
  ];
  return sections.filter((section) => section.tabs.length > 0).map((section) => section.id === "plus" && section.tabs.length === 1 ? { ...section, label: section.tabs[0].label } : section);
}

export const sectionOf = (sections: Section[], view: View) => sections.find((section) => section.tabs.some((tab) => tab.view === view));
