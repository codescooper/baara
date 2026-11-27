import { env } from "../../../server/runtime";
import { getChatGPTUser } from "../../chatgpt-auth";
import { isSameOrigin } from "../../lib/local-auth";
import { getWorkshopAccess } from "../../lib/workshop-access";
import { uuidOK, type Repair } from "../../lib/bej-repairs";
import { readBoundedBody } from "../../lib/upload-guard";
import { InspectionInputError, inspectionCycle, ownRef, parseInspection, phaseOK, validRef, type InspectionView, type Phase } from "../../lib/workshop-inspections";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
type Row={phase:Phase;cycle:number;revision:number;payload:string;updated_at:string;validated_at:string|null;validator_label:string|null};
const projection=(r:Row, current:boolean):InspectionView=>{
  const form=parseInspection(JSON.parse(r.payload),r.phase,false);
  const facts=Object.fromEntries(Object.entries(form.findings).map(([key,value])=>[key,{outcome:value.outcome,note:""}]));
  return { ...form,...(!current?{findings:facts,declaredWork:"",safetyReason:""}:{}),phase:r.phase,revision:r.revision,updatedAt:r.updated_at,validatedAt:r.validated_at,validator:current?r.validator_label:null };
};
const terminal = "'restitue','sansReparation','annule'";
const active = `EXISTS (SELECT 1 FROM bej_repairs r WHERE r.owner=? AND r.id=? AND json_extract(r.payload,'$.status') NOT IN (${terminal}))`;
async function access(id:unknown){
  const user=await getChatGPTUser();
  if(!user)return {error:reply({error:"Connectez-vous à l’atelier."},401)} as const;
  const workshop=await getWorkshopAccess(user);
  if(!workshop)return {error:reply({error:"Accès atelier requis."},403)} as const;
  if(!uuidOK(id))return {error:reply({error:"Dossier invalide."},400)} as const;
  const repair=await env.DB.prepare("SELECT payload, rev FROM bej_repairs WHERE owner=? AND id=?").bind(workshop.owner,id).first<{payload:string;rev:number}>();
  if(!repair)return {error:reply({error:"Dossier atelier introuvable."},404)} as const;
  return {id,owner:workshop.owner,userId:user.userId,actor:workshop.actor,repair:JSON.parse(repair.payload) as Repair,repairRev:repair.rev} as const;
}
async function view(owner:string,id:string,repair:Repair){
  const db=env.DB;
  const link=await db.prepare("SELECT device_ref FROM workshop_device_links WHERE owner=? AND repair_id=?").bind(owner,id).first<{device_ref:string}>();
  const fields="i.phase,i.cycle,i.revision,i.payload,i.updated_at,i.validated_at,i.validator_label";
  const forms=await db.prepare(`SELECT ${fields} FROM workshop_device_inspections i WHERE i.owner=? AND i.repair_id=? AND (i.phase='reception' OR i.validated_at IS NOT NULL OR i.cycle=?) ORDER BY i.validated_at DESC`).bind(owner,id,inspectionCycle("restitution",repair.events)).all<Row>();
  // Only completed observations. Never return old customer, repair issue, tracking token or actor.
  const history=link?await db.prepare(`SELECT ${fields} FROM workshop_device_links l
    JOIN workshop_device_inspections i ON i.owner=l.owner AND i.repair_id=l.repair_id
    WHERE l.owner=? AND l.device_ref=? AND l.repair_id<>? AND i.validated_at<
    (SELECT linked_at FROM workshop_device_links WHERE owner=? AND repair_id=?)
    AND i.validated_at IS NOT NULL ORDER BY i.validated_at DESC LIMIT 5`).bind(owner,link.device_ref,id,owner,id).all<Row>():null;
  return {reference:link?.device_ref??null,finalCycle:inspectionCycle("restitution",repair.events),
    forms:forms.results.filter(r=>r.cycle===inspectionCycle(r.phase,repair.events)).map(r=>projection(r,true)),
    previousCycles:forms.results.filter(r=>r.cycle!==inspectionCycle(r.phase,repair.events)&&r.validated_at).map(r=>projection(r,true)), history:(history?.results??[]).map(r=>projection(r,false))};
}
const failed=(e:unknown)=>e instanceof InspectionInputError?reply({error:e.message},400):reply({error:"Fiche indisponible. Réessayez."},500);
export async function GET(request:Request){
  try{
    const session=await access(new URL(request.url).searchParams.get("id"));
    if(session.error)return session.error;
    return reply(await view(session.owner,session.id,session.repair));
  }catch(e){return failed(e);}
}
export async function POST(request:Request){
  try{
    if(!isSameOrigin(request))return reply({error:"Requête refusée."},403);
    const incoming=await readBoundedBody(request,16_384,0);
    if(incoming.status!=="ok")return reply({error:"Fiche inaccessible ou trop volumineuse."},400);
    let body:Record<string,unknown>;
    try{
      body=JSON.parse(new TextDecoder().decode(incoming.bytes));
      if(!body||typeof body!=="object"||Array.isArray(body))throw new Error();
    }catch{return reply({error:"Fiche invalide."},400);}
    const session=await access(body.id);
    if(session.error)return session.error;
    const {owner,id,userId,actor,repair,repairRev}=session;
    const now=new Date().toISOString(), db=env.DB;
    if(body.action==="link"){
      if(typeof body.reference!=="string")return reply({error:"Référence invalide."},400);
      const supplied=body.reference.trim().toUpperCase(), reference=supplied||ownRef(id);
      if(!validRef(reference))return reply({error:"Saisissez uniquement la référence appareil APP-… de l’atelier."},400);
      if(supplied){
        const existing=await db.prepare("SELECT 1 FROM workshop_device_links WHERE owner=? AND device_ref=?").bind(owner,supplied).first();
        if(!existing)return reply({error:"Référence atelier introuvable."},404);
      }
      await db.prepare(`INSERT OR IGNORE INTO workshop_device_links(owner,repair_id,device_ref,linked_at)
        SELECT ?,?,?,? WHERE ${active}`).bind(owner,id,reference,now,owner,id).run();
      const result=await view(owner,id,repair);
      return result.reference===reference?reply(result):reply({error:"Dossier clos ou autre appareil déjà lié. Aucun rapprochement effectué."},409);
    }
    if(!["save","validate"].includes(String(body.action))||!phaseOK(body.phase)||typeof body.revision!=="number"||!Number.isSafeInteger(body.revision)||body.revision<0)
      return reply({error:"Action inconnue ou révision invalide."},400);
    const phase=body.phase, publish=body.action==="validate", revision=body.revision, cycle=inspectionCycle(phase,repair.events);
    if(body.cycle!==cycle)return reply({error:"Une nouvelle intervention a commencé. Actualisez le dossier."},409);
    const parsed=parseInspection(body.form,phase,publish), payload=JSON.stringify(parsed);
    const validatedAt=publish?now:null, validatedBy=publish?userId:null, validator=publish?actor:null;
    const link=await db.prepare("SELECT 1 FROM workshop_device_links WHERE owner=? AND repair_id=?").bind(owner,id).first();
    if(!link)return reply({error:"Attribuez d’abord une référence appareil."},409);
    const previous=await db.prepare("SELECT revision,payload,validated_at,validated_by FROM workshop_device_inspections WHERE owner=? AND repair_id=? AND phase=? AND cycle=?")
      .bind(owner,id,phase,cycle).first<{revision:number;payload:string;validated_at:string|null;validated_by:string|null}>();
    if(publish&&previous?.revision===revision+1&&previous.validated_at&&previous.payload===payload&&previous.validated_by===userId) return reply(await view(owner,id,repair));
    const intakeReady=phase==="reception"||!publish||
      Boolean(await db.prepare("SELECT 1 FROM workshop_device_inspections WHERE owner=? AND repair_id=? AND phase='reception' AND validated_at IS NOT NULL").bind(owner,id).first());
    if(!intakeReady)return reply({error:"Validez la fiche de réception avant le contrôle final."},409);
    const saved=revision===0?
      await db.prepare(`INSERT OR IGNORE INTO workshop_device_inspections (owner,repair_id,phase,cycle,revision,payload,updated_at,validated_at,validated_by,validator_label)
        SELECT ?,?,?,?,1,?,?,?,?,? WHERE ${active} AND (SELECT rev FROM bej_repairs WHERE owner=? AND id=?)=?`).bind(owner,id,phase,cycle,payload,now,validatedAt,validatedBy,validator,owner,id,owner,id,repairRev).run()
      : await db.prepare(`UPDATE workshop_device_inspections SET payload=?,updated_at=?,validated_at=?,validated_by=?,validator_label=?,revision=revision+1
        WHERE owner=? AND repair_id=? AND phase=? AND cycle=? AND revision=? AND validated_at IS NULL AND ${active} AND (SELECT rev FROM bej_repairs WHERE owner=? AND id=?)=?`)
        .bind(payload,now,validatedAt,validatedBy,validator,owner,id,phase,cycle,revision,owner,id,owner,id,repairRev).run();
    return saved.meta.changes===1?reply(await view(owner,id,repair)):reply({error:"La fiche est close, déjà validée ou a changé. Copiez vos notes techniques avant d’actualiser."},409);
  }catch(e){return failed(e);}
}
