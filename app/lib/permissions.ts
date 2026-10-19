import type { ShopPermissions, ShopRole } from "../types";

export const STAFF_ROLES = ["manager", "cashier", "stock", "seller", "reception", "technician"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export const isStaffRole = (value: unknown): value is StaffRole => typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value);

export const roleLabels: Record<ShopRole, string> = { owner: "Propriétaire", manager: "Responsable", cashier: "Caisse", stock: "Stock", seller: "Vendeur·se", reception: "Réception / SAV", technician: "Technicien·ne" };
export const roleDescriptions: Record<StaffRole, string> = {
  manager: "Pilote les opérations quotidiennes sans voir les prix d’achat ni les bénéfices.",
  cashier: "Encaisse, enregistre les dépenses courantes et corrige le stock avec un motif, dans une limite contrôlée.",
  stock: "Gère le catalogue, les quantités et les QR, sans accès à la caisse.",
  seller: "Vend et consulte les disponibilités, sans modifier le catalogue ni les chiffres sensibles.",
  reception: "Accueille les clients et prépare le suivi SAV/réparation, sans accès aux finances privées.",
  technician: "Suit les réparations et les pièces utilisées, sans voir les marges de la boutique.",
};

export const permissionsByRole: Record<ShopRole, ShopPermissions> = {
  owner: { viewSensitiveFinance: true, viewDailyBalance: true, manageTeam: true, sell: true, viewStock: true, adjustStock: true, manageCatalog: true, manageQr: true, manageRepairs: true, manageExpenses: true, manageCredits: true, closeDay: true, cancelSales: true, manageShare: true, manageSubscription: true, backupRestore: true },
  manager: { viewSensitiveFinance: false, viewDailyBalance: true, manageTeam: false, sell: true, viewStock: true, adjustStock: true, manageCatalog: true, manageQr: true, manageRepairs: true, manageExpenses: true, manageCredits: true, closeDay: true, cancelSales: true, manageShare: false, manageSubscription: false, backupRestore: false },
  cashier: { viewSensitiveFinance: false, viewDailyBalance: true, manageTeam: false, sell: true, viewStock: true, adjustStock: true, manageCatalog: false, manageQr: false, manageRepairs: false, manageExpenses: true, manageCredits: false, closeDay: true, cancelSales: false, manageShare: false, manageSubscription: false, backupRestore: false },
  stock: { viewSensitiveFinance: false, viewDailyBalance: false, manageTeam: false, sell: false, viewStock: true, adjustStock: true, manageCatalog: true, manageQr: true, manageRepairs: false, manageExpenses: false, manageCredits: false, closeDay: false, cancelSales: false, manageShare: false, manageSubscription: false, backupRestore: false },
  seller: { viewSensitiveFinance: false, viewDailyBalance: false, manageTeam: false, sell: true, viewStock: true, adjustStock: false, manageCatalog: false, manageQr: false, manageRepairs: false, manageExpenses: false, manageCredits: false, closeDay: false, cancelSales: false, manageShare: false, manageSubscription: false, backupRestore: false },
  reception: { viewSensitiveFinance: false, viewDailyBalance: false, manageTeam: false, sell: false, viewStock: true, adjustStock: false, manageCatalog: false, manageQr: false, manageRepairs: true, manageExpenses: false, manageCredits: false, closeDay: false, cancelSales: false, manageShare: false, manageSubscription: false, backupRestore: false },
  technician: { viewSensitiveFinance: false, viewDailyBalance: false, manageTeam: false, sell: false, viewStock: true, adjustStock: true, manageCatalog: false, manageQr: false, manageRepairs: true, manageExpenses: false, manageCredits: false, closeDay: false, cancelSales: false, manageShare: false, manageSubscription: false, backupRestore: false },
};

export const customizablePermissions = ["viewDailyBalance", "sell", "viewStock", "adjustStock", "manageCatalog", "manageQr", "manageRepairs", "manageExpenses", "manageCredits", "closeDay", "cancelSales", "manageShare"] as const satisfies readonly (keyof ShopPermissions)[];
export type CustomPermissionKey = (typeof customizablePermissions)[number];
export const permissionLabels: Record<CustomPermissionKey, string> = {
  viewDailyBalance: "Voir le bilan et le journal", sell: "Utiliser la caisse", viewStock: "Voir le stock", adjustStock: "Ajuster les quantités", manageCatalog: "Créer et modifier les produits", manageQr: "Générer et imprimer les QR", manageRepairs: "Utiliser le module Réparation / SAV", manageExpenses: "Gérer les dépenses", manageCredits: "Gérer les crédits clients", closeDay: "Clôturer la journée", cancelSales: "Annuler des ventes", manageShare: "Gérer le tableau partagé",
};

export function sanitizePermissionOverrides(value: unknown): Partial<ShopPermissions> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  return Object.fromEntries(customizablePermissions.flatMap((key) => typeof source[key] === "boolean" ? [[key, source[key]]] : [])) as Partial<ShopPermissions>;
}

export function permissionsForRole(role: ShopRole, overrides?: unknown): ShopPermissions {
  return { ...permissionsByRole[role], ...sanitizePermissionOverrides(overrides), viewSensitiveFinance: role === "owner", manageTeam: role === "owner", manageSubscription: role === "owner", backupRestore: role === "owner" };
}
