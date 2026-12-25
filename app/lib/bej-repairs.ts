export const labels = {
  recu: "Appareil reçu", diagnostic: "Diagnostic en cours", devis: "Devis à valider",
  accepte: "Devis accepté", piece: "Pièce à commander", commande: "Pièce commandée", pieceRecue: "Pièce réceptionnée", reparation: "Réparation en cours",
  controle: "Contrôle qualité", pret: "Prêt au retrait", restitue: "Restitué",
  refuse: "Devis refusé", irreparable: "Non réparable", sansReparation: "Restitué sans réparation", annule: "Annulé",
} as const;
export type Status = keyof typeof labels;
export const moves: Record<Status, Status[]> = {
  recu: ["diagnostic","annule"], diagnostic: ["devis","irreparable"], devis: ["accepte","refuse","diagnostic"],
  accepte: ["piece","reparation","refuse"], piece: ["commande","refuse"], commande: ["pieceRecue","refuse"], pieceRecue: ["reparation","refuse"],
  reparation: ["controle","piece","irreparable"], controle: ["pret","reparation"],
  pret: ["restitue","reparation"], restitue: [], refuse: ["sansReparation","diagnostic"],
  irreparable: ["sansReparation"], sansReparation: [], annule: [],
};
export type Repair = {
  id: string; token: string; rev: number; device: string; issue: string; customer: string; reference: string;
  inspectionRequired?: boolean;
  deviceModel?: { id: string; brand: string; model: string; category?: "mobile" | "ordinateur" };
  category?: "mobile" | "ordinateur";
  created: string; updated: string; status: Status; quote: number | null; paid: number;
  events: {command: string; actor: string; status: Status; at: string; note?: string}[];
  /** Parts taken from the shop stock for this repair (names and quantities only, never costs). */
  parts?: RepairPart[];
  /** Sale recorded in the cash register when the device was handed back against payment. */
  sale?: { id: string; method: PaymentMethod; amount: number; at: string };
};
export type RepairPart = { command: string; productId: number; name: string; qty: number; actor: string; at: string };
export const PAYMENT_METHODS = ["Espèces", "Mobile money"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/** Statuses in which a part can be taken from stock: the quote is accepted and the work is under way. */
export const PART_STATUSES: Status[] = ["accepte", "pieceRecue", "reparation", "controle"];
export class RepairError extends Error {
  readonly code: number;
  constructor(code: number, message: string) { super(message); this.code = code; }
}
function value(x: unknown, name: string, min: number, max: number) {
  const s = typeof x === "string" ? x.trim() : "";
  if (s.length < min || s.length > max) throw new RepairError(400, name + " : longueur invalide.");
  return s;
}
export function amount(x: unknown, name: string) {
  if (typeof x !== "number" || !Number.isSafeInteger(x) || x < 0 || x > 25_000_000) throw new RepairError(400,name + " : montant invalide.");
  return x;
}
export const uuidOK = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function openRepair(body: Record<string,unknown>, token: string, actor: string, at: string, deviceMax = 100): Repair {
  if (!uuidOK(body.id)) throw new RepairError(400,"Identifiant invalide.");
  return {id:body.id, token, rev:1, device:value(body.device,"Appareil",2,deviceMax), issue:value(body.issue,"Panne et état au dépôt",3,300),
    customer:value(body.customer,"Référence client",2,100), reference:value(body.reference,"Référence appareil",0,70),
    created:at, updated:at, status:"recu", quote:null, paid:0, events:[{command:body.id,actor,status:"recu",at}]};
}
export function changeRepair(r: Repair, body: Record<string,unknown>, actor: string, at: string): Repair {
  if (!uuidOK(body.command)) throw new RepairError(400,"Identifiant de modification invalide.");
  if (r.events.some(e=>e.command === body.command)) return r;
  if (body.rev !== r.rev) throw new RepairError(409,"Ce dossier a changé. Actualisez avant de réessayer.");
  if (r.events.length >= 100) throw new RepairError(409,"Limite du journal atteinte.");
  const next = body.status as Status;
  if (!moves[r.status].includes(next)) throw new RepairError(409,"Transition non autorisée.");
  const note = value(body.note,"Note",0,220);
  if (["refuse","irreparable","annule","commande","pieceRecue"].includes(next) && !note) throw new RepairError(400,"Précisez le motif.");
  if (next === "reparation" && r.status === "accepte" && !note) throw new RepairError(400,"Indiquez la pièce disponible ou précisez si aucune pièce ne doit être remplacée.");
  const quote = next === "devis" ? amount(body.amount,"Devis") : r.quote;
  const paid = next === "restitue" ? amount(body.amount,"Règlement") : r.paid;
  if (next === "restitue" && paid !== quote) throw new RepairError(400,"Le règlement doit correspondre au devis accepté. Aucun encaissement n’a été enregistré.");
  return {...r, status:next, quote, paid, rev:r.rev+1, updated:at, events:[...r.events,{command:body.command,actor,status:next,at,...(note ? {note} : {})}]};
}
export function paymentMethod(x: unknown): PaymentMethod {
  if (!(PAYMENT_METHODS as readonly unknown[]).includes(x)) throw new RepairError(400,"Choisissez le mode de règlement : espèces ou mobile money.");
  return x as PaymentMethod;
}
/** Records a part taken from stock; `product` carries its current quantity in stock. */
export function takePart(r: Repair, body: Record<string,unknown>, product: {id:number;name:string;stock:number} | undefined, actor: string, at: string): Repair {
  if (!uuidOK(body.command)) throw new RepairError(400,"Identifiant de modification invalide.");
  if ((r.parts || []).some(p=>p.command === body.command)) return r;
  if (body.rev !== r.rev) throw new RepairError(409,"Ce dossier a changé. Actualisez avant de réessayer.");
  if (!PART_STATUSES.includes(r.status)) throw new RepairError(409,"Une pièce se sort du stock une fois le devis accepté, avant la restitution.");
  if (!product) throw new RepairError(400,"Article introuvable dans le stock de cette boutique.");
  const qty = body.qty;
  if (typeof qty !== "number" || !Number.isSafeInteger(qty) || qty < 1 || qty > 20) throw new RepairError(400,"Quantité invalide (1 à 20).");
  if (product.stock < qty) throw new RepairError(409,"Stock insuffisant : " + product.stock + " « " + product.name + " » disponible(s). Réceptionnez la pièce dans Stock d’abord.");
  if ((r.parts || []).length >= 50) throw new RepairError(409,"Limite de pièces atteinte pour ce dossier.");
  return {...r, rev:r.rev+1, updated:at, parts:[...(r.parts || []),{command:body.command,productId:product.id,name:product.name.slice(0,160),qty,actor,at}]};
}
export const publicRepair = (r:Repair) => ({status:labels[r.status], updated:r.updated});
