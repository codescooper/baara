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
  deviceModel?: { id: string; brand: string; model: string };
  created: string; updated: string; status: Status; quote: number | null; paid: number;
  events: {command: string; actor: string; status: Status; at: string; note?: string}[];
};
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
export const publicRepair = (r:Repair) => ({status:labels[r.status], updated:r.updated});
