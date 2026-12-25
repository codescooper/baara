import {expect,test,type Page} from "@playwright/test";
import {openView,registerAndCreateShop} from "./helpers/barafor";
import {tests as matrix} from "../app/lib/workshop-inspections";

const model="Atelier de réparation et vente électronique";
const url="/api/workshop-inspections";
async function deposit(page:Page,name:string,customer:string){
  await expect.poll(async()=>((await (await page.request.get("/api/sync")).json()).snapshot?.shop?.activity)).toBe("Vente et réparation électronique");
  await openView(page,"Atelier");
  await page.getByRole("button",{name:"Nouveau dépôt"}).click();
  await page.locator('input[name="device"]').fill(name);
  await page.locator('input[name="customer"]').fill(customer);
  await page.locator('textarea[name="issue"]').fill("Panne de recette fictive");
  await page.getByRole("button",{name:"Enregistrer le dépôt"}).click();
  const card=page.locator(".bej-ticket").filter({has:page.getByRole("heading",{name,exact:true})});
  await expect(card).toBeVisible();
  return card;
}
test("checklist réception, restitution, reprise et confidentialité de la référence appareil",async({page,browser,baseURL})=>{
  test.setTimeout(120_000);
  page.setDefaultTimeout(15_000);
  await registerAndCreateShop(page,"atelier-checklist@barafor.test","Atelier contrôles",model);
  const card=await deposit(page,"Téléphone fictif A","CLIENT-PREV-PRIVE");
  const id=(await card.locator("code").nth(1).innerText()).trim(), token=(await card.locator("code").first().innerText()).trim();
  const reopen=async()=>{await page.locator(".bej-row").filter({hasText:"Téléphone fictif A"}).click();await open();};
  const open=async()=>{await card.getByText("Contrôles du téléphone",{exact:true}).click();};
  await open();
  await card.getByRole("button",{name:"Attribuer une référence appareil"}).click();
  const reusable=card.getByLabel("Référence atelier réutilisable");
  await expect(reusable).toHaveValue(/^APP-/);
  const reference=await reusable.inputValue();

  await card.getByLabel(/Ne pas alimenter ni brancher/).check();
  await card.getByLabel("Motif de sécurité").fill("Connecteur humide : contrôle sans alimentation");
  await card.getByRole("button",{name:"Noter les tests sous tension comme non testables"}).click();
  for(const item of matrix.filter(x=>!x.powered))await card.getByLabel(item.label,{exact:true}).selectOption("ok");
  await card.getByLabel("Coque, châssis et chocs",{exact:true}).selectOption("defect");
  await card.getByLabel("Constat : Coque, châssis et chocs",{exact:true}).fill("Rayure fictive à gauche");
  await card.getByLabel("Constat : État visuel de l’écran",{exact:true}).fill("INTERNE-PRIVE-PREV");
  await card.getByRole("button",{name:"Enregistrer le brouillon"}).click();
  await expect(card.getByText("Brouillon enregistré.",{exact:true})).toBeVisible();
  await page.reload();
  await reopen();
  await expect(card.getByLabel("Constat : Coque, châssis et chocs",{exact:true})).toHaveValue("Rayure fictive à gauche");
  page.once("dialog",d=>d.accept());
  await card.getByRole("button",{name:"Valider la fiche de reception"}).click();
  await expect(card.getByText(/fiche verrouillée/)).toBeVisible();
  await expect(card.getByLabel("Démarrage / extinction",{exact:true})).toBeDisabled();

  const api="/api/bej-reparations";
  const headers={Origin:baseURL!};
  const getRecord=async()=>((await (await page.request.get(api)).json()).repairs as {id:string;rev:number}[]).find(r=>r.id===id)!;
  const setStatus=async(status:string,note="",amount?:number,method?:string)=>{
    const record=await getRecord();
    return page.request.post(api,{headers,data:{action:"statut",id,rev:record.rev,command:crypto.randomUUID(),status,note,amount,method}});
  };
  for(const [status,note,amount] of [["diagnostic","",undefined],["devis","",5000],["accepte","",undefined],["reparation","Contrôle et remplacement",undefined],["controle","",undefined],["pret","",undefined]] as const)
    expect((await setStatus(status,note,amount)).status()).toBe(200);
  expect((await setStatus("restitue","",5000)).status()).toBe(409);
  await page.reload();
  await reopen();
  await card.getByRole("button",{name:"Contrôle avant restitution"}).click();
  for(const item of matrix)await card.getByLabel(item.label,{exact:true}).selectOption("ok");
  await card.getByLabel("Interventions et pièces déclarées").fill("Nettoyage et coque remplacée, déclarés manuellement");
  page.once("dialog",d=>d.accept());
  await card.getByRole("button",{name:"Valider la fiche de restitution"}).click();
  await expect(card.getByText(/Écarts observés entre réception et restitution/)).toBeVisible();
  await expect(card.getByText(/Coque, châssis et chocs : Défaut → OK/)).toBeVisible();
  await expect(card.getByText(/Démarrage \/ extinction : Non testable → OK · résultat non comparable/)).toBeVisible();
  expect((await setStatus("restitue","",5000)).status()).toBe(400);
  expect((await setStatus("restitue","",5000,"Espèces")).status()).toBe(200);

  await page.goto("/boutique");
  const next=await deposit(page,"Téléphone fictif revenu","CLIENT-NOUVEAU");
  await next.getByText("Contrôles du téléphone",{exact:true}).click();
  await next.getByLabel(/Référence APP d’un appareil/).fill(reference);
  page.once("dialog",d=>d.accept());
  await next.getByRole("button",{name:"Reconnaître cet appareil"}).click();
  await expect(next.getByText("Dernier contrôle validé d’un passage précédent")).toBeVisible();
  const nextId=(await next.locator("code").nth(1).innerText()).trim();
  const result=await (await page.request.get(url+"?id="+nextId)).text();
  expect(result).not.toContain("CLIENT-PREV-PRIVE");
  expect(result).not.toContain("INTERNE-PRIVE-PREV");
  expect(result).not.toContain(token);
  const publicCtx=await browser.newContext({baseURL});
  const publicTracking=await publicCtx.request.post(api,{headers,data:{action:"suivi",token}});
  expect(Object.keys(await publicTracking.json()).sort()).toEqual(["status","updated"]);
  expect((await publicCtx.request.get(url+"?id="+id)).status()).toBe(401);
  await publicCtx.close();
  const otherCtx=await browser.newContext({baseURL});
  const other=await otherCtx.newPage();
  await registerAndCreateShop(other,"autre-checklist@barafor.test","Autre atelier",model);
  const otherCard=await deposit(other,"Appareil autre boutique","CLIENT-AUTRE");
  const otherId=(await otherCard.locator("code").nth(1).innerText()).trim();
  expect((await other.request.get(url+"?id="+id)).status()).toBe(404);
  expect((await other.request.post(url,{headers,data:{action:"link",id:otherId,reference}})).status()).toBe(404);
  await otherCtx.close();
});
