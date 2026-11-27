import assert from "node:assert/strict";
import {test} from "node:test";
import {compareInspection, emptyInspection, inspectionCycle, parseInspection, tests, validRef} from "../app/lib/workshop-inspections.ts";

test("un appareil dangereux peut être contrôlé sans essayer de l'allumer",()=>{
  const form=emptyInspection();
  form.safetyHold=true;
  form.safetyReason="Appareil humide";
  for(const t of tests)form.findings[t.key]=t.powered?{outcome:"blocked",note:"Ne pas brancher"}:{outcome:"ok",note:""};
  assert.equal(parseInspection(form,"reception",true).findings.boot.outcome,"blocked");
  form.findings.boot={outcome:"ok",note:""};
  assert.throws(()=>parseInspection(form,"reception",true),/Sans alimentation/);
});
test("un brouillon incomplet est conservé ; une fiche complète exige les motifs de défaut ou d'impossibilité",()=>{
  assert.deepEqual(parseInspection(emptyInspection(),"reception",false).findings,{});
  assert.throws(()=>parseInspection(emptyInspection(),"reception",true),/Renseignez/);
  const form=emptyInspection();
  form.findings.body={outcome:"defect",note:""};
  assert.throws(()=>parseInspection(form,"reception",true),/Précisez le constat/);
  assert.throws(()=>parseInspection(form,"restitution",true),/pièces déclarées/);
});
test("compare un changement mais ne présente pas un essai impossible comme un résultat comparable",()=>{
  const before=emptyInspection(),after=emptyInspection();
  before.findings.boot={outcome:"blocked",note:"Appareil inaccessible"};
  after.findings.boot={outcome:"ok",note:""};
  assert.equal(compareInspection(before,after)[0].comparable,false);
  assert.equal(validRef("123456789012345"),false);
  assert.equal(inspectionCycle("restitution",[{status:"reparation"},{status:"pret"},{status:"reparation"}]),2);
  assert.equal(inspectionCycle("reception",[{status:"reparation"}]),0);
});
