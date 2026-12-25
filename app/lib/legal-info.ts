// AUDIT P0-8: who publishes BARAFOR. One place, read by the three legal pages.
// A field left null shows "à compléter" on the pages; tests/pages-legales.test.ts lists
// the missing ones (a "todo" test until every field is filled).
export const LEGAL = {
  company: null as string | null,          // raison sociale, ex. « BEJ Technologie SARL »
  legalForm: null as string | null,        // forme et capital, ex. « SARL au capital de 1 000 000 FCFA »
  rccm: null as string | null,             // numéro RCCM
  taxId: null as string | null,            // numéro de compte contribuable (NCC), si applicable
  address: null as string | null,          // siège social
  email: null as string | null,            // adresse de contact (données personnelles comprises)
  phone: null as string | null,            // téléphone de contact
  publicationDirector: null as string | null, // directeur de la publication
  host: "VPS loué (KVM 4), serveur situé hors de Côte d’Ivoire — fournisseur à préciser" as string | null,
  updatedOn: "11 décembre 2026",
};

export const MISSING = "à compléter";
export const legal = (value: string | null) => value || MISSING;
export const legalComplete = () => Object.values(LEGAL).every((value) => typeof value === "string" && value.length > 0 && !value.includes("à préciser"));
