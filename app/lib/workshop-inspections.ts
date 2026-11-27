export const phases = { reception:"Réception avant intervention", restitution:"Contrôle avant restitution" } as const;
export type Phase = keyof typeof phases;
export const groups = [
  {label:"1 · État physique et sécurité", items:[["body","Coque, châssis et chocs"],["glass","État visuel de l’écran"],["ports","Connecteurs, traces de liquide ou gonflement"],["parts","Pièces ou alertes constructeur constatées visuellement"]]},
  {label:"2 · Démarrage et écran", items:[["boot","Démarrage / extinction"],["display","Affichage"],["touch","Tactile"]]},
  {label:"3 · Batterie et connectivité", items:[["charge","Charge et port USB"],["battery","Comportement ou indicateur de batterie"],["network","Réseau mobile ou carte de test"],["wifi","Wi-Fi et Bluetooth"]]},
  {label:"4 · Fonctions et commandes", items:[["audio","Haut-parleurs et microphones"],["camera","Caméras et flash, sans enregistrer de média privé"],["buttons","Boutons et vibrations"],["sensors","Capteurs accessibles, sans enrollement biométrique"]]},
] as const;
export const tests = groups.flatMap((g,i)=>g.items.map(([key,label])=>({key,label,powered:i>0})));
export const outcomes = {ok:"OK",defect:"Défaut",blocked:"Non testable",na:"Non applicable"} as const;
export type Outcome = keyof typeof outcomes;
export type Finding = { outcome: Outcome; note: string };
export type Inspection = {
  findings: Record<string, Finding>;
  safetyHold: boolean;
  safetyReason: string;
  declaredWork: string;
};
export type InspectionView = Inspection & {phase:Phase;revision:number;updatedAt:string;validatedAt:string|null;validator:string|null};
export const emptyInspection = ():Inspection=>({findings:{},safetyHold:false,safetyReason:"",declaredWork:""});
export const phaseOK = (s:unknown):s is Phase=>s==="reception"||s==="restitution";
export const ownRef = (id:string)=>"APP-"+id.toUpperCase();
export const validRef = (value:string)=>/^APP-[A-F0-9]{8}-(?:[A-F0-9]{4}-){3}[A-F0-9]{12}$/.test(value);
export class InspectionInputError extends Error {}
const invalid=(text:string):never=>{throw new InspectionInputError(text);};
const text=(x:unknown,max:number)=>x===undefined?"":typeof x==="string"&&x.trim().length<=max?x.trim():invalid("Constat trop long ou invalide.");
const obj=(x:unknown):x is Record<string,unknown>=>Boolean(x)&&typeof x==="object"&&!Array.isArray(x);
export function parseInspection(input:unknown, phase:Phase, complete:boolean):Inspection {
  if(!obj(input)||!obj(input.findings)||typeof input.safetyHold!=="boolean") return invalid("Fiche invalide.");
  const safetyHold=input.safetyHold;
  const safetyReason=text(input.safetyReason,180);
  const declaredWork=phase==="restitution"?text(input.declaredWork,300):"";
  if(complete&&phase==="restitution"&&!declaredWork)return invalid("Indiquez les interventions et pièces déclarées, ou « Aucune intervention ».");
  if(complete && safetyHold&&!safetyReason)return invalid("Indiquez pourquoi l’appareil ne doit pas être alimenté.");
  const findings:Inspection["findings"]={};
  for(const test of tests){
    const candidate=input.findings[test.key];
    if(candidate===undefined&&!complete)continue;
    if(!obj(candidate)||typeof candidate.outcome!=="string"||!Object.hasOwn(outcomes,candidate.outcome))return invalid("Renseignez : "+test.label+".");
    const outcome=candidate.outcome as Outcome, note=text(candidate.note,170);
    if(complete&&(outcome==="blocked"||outcome==="defect")&&!note)return invalid("Précisez le constat pour : "+test.label+".");
    if(complete&&safetyHold&&test.powered&&outcome!=="blocked"&&outcome!=="na")return invalid("Sans alimentation : cochez Non testable ou Non applicable pour "+test.label+".");
    findings[test.key]={outcome,note};
  }
  return {safetyHold,safetyReason,declaredWork,findings};
}
export function compareInspection(before:Inspection, after:Inspection) {
  return tests.flatMap(({key,label})=>{
    const a=before.findings[key], b=after.findings[key];
    if(!a||!b||(a.outcome===b.outcome&&a.note===b.note))return [];
    return [{key,label,before:a,after:b,comparable:["ok","defect"].includes(a.outcome)&&["ok","defect"].includes(b.outcome)}];
  });
}

export const inspectionCycle=(phase:Phase,events:{status:string}[])=>phase==="reception"?0:events.filter(x=>x.status==="reparation").length;
