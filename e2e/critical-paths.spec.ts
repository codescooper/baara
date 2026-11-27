import { test, expect } from "@playwright/test";
import { addProduct, login, registerAndCreateShop, sellProduct, TEST_PASSWORD } from "./helpers/barafor";

test("inscription, boutique, panier, paiement, reçu, reconnexion et GeniusPay", async ({ page }) => {
  const email = "critical-path@barafor.test";
  const shopName = "Boutique Parcours Critique";

  await registerAndCreateShop(page, email, shopName);
  await addProduct(page);
  const receipt = await sellProduct(page, "Cacao test", 1200);
  await receipt.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByText("Vente enregistrée")).toBeVisible();

  await page.waitForTimeout(1_500);
  await page.getByRole("button", { name: "Se déconnecter de la boutique" }).click();
  await page.waitForURL(/\/connexion/);
  await expect(page.getByText("Vous êtes bien déconnecté.")).toBeVisible();

  await login(page, email);
  await expect(page.getByText(shopName, { exact: true }).first()).toBeVisible();

  await page.goto("/abonnement");
  await page.getByRole("button", { name: "Activer avec GeniusPay" }).click();
  await page.waitForURL(/127\.0\.0\.1:3199\/checkout\/GP-E2E-/);
  await expect(page.getByRole("heading", { name: "Activation BARAFOR" })).toBeVisible();
  await expect(page.getByText("Aucun argent réel ne sera débité.")).toBeVisible();
  await page.getByRole("button", { name: "Simuler le paiement réussi" }).click();
  await page.waitForURL(/\/abonnement\?paiement=succes/);
  await expect(page.getByRole("heading", { name: "Votre boutique est active." })).toBeVisible();
  await expect(page.getByText("Boutique active", { exact: true })).toBeVisible();

  await page.evaluate(() => fetch("/api/auth/logout", { method: "POST" }));
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(`${TEST_PASSWORD}-incorrect`);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.locator(".auth-error")).toContainText(/incorrect|Connexion impossible/);
});

test("modèle électronique persistant, dépôt et suivi, autres boutiques inchangées", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = "atelier-electronique@barafor.test";
  await registerAndCreateShop(page, email, "Atelier fictif", "Atelier de réparation et vente électronique");
  const workshop = page.getByRole("link", { name: "Ouvrir l’atelier de réparation" });
  await expect(workshop).toBeVisible();
  await expect.poll(async () => {
    const data = await (await page.request.get("/api/sync")).json();
    return data.snapshot?.shop?.activity;
  }).toBe("Vente et réparation électronique");
  await page.reload();
  await expect(workshop).toBeVisible();
  await workshop.click();
  await expect(page.getByRole("heading", { name: "Nouveau dépôt" })).toBeVisible();
  await page.locator('input[name="device"]').fill("Smartphone test");
  await page.locator('input[name="customer"]').fill("REF-TEST");
  await page.locator('textarea[name="issue"]').fill("Écran à vérifier");
  await page.getByRole("button", { name: "Enregistrer le dépôt" }).click();
  await expect(page.getByText("Dépôt enregistré. Le code client est disponible.")).toBeVisible();
  const token = (await page.locator("article code").textContent())!;
  const visitor = await browser.newContext();
  const follow = await visitor.newPage();
  await follow.goto(new URL("/suivi", page.url()).toString());
  await follow.locator('input[name="token"]').fill(token);
  await follow.locator("form button[type=submit]").click();
  await expect(follow.locator(".bej-result")).toContainText("Appareil reçu");
  await expect(follow.getByText("REF-TEST")).toHaveCount(0);
  const storefront = await visitor.newPage();
  await registerAndCreateShop(storefront, "commerce-modele@barafor.test", "Commerce fictif");
  await expect(storefront.getByRole("link", { name: "Ouvrir l’atelier de réparation" })).toHaveCount(0);
  const denied = await storefront.request.get("/api/bej-reparations");
  expect(denied.status()).toBe(403);
  const unrelated = await browser.newContext();
  const other = await unrelated.newPage();
  await registerAndCreateShop(other, "deuxieme-atelier@barafor.test", "Second atelier", "Atelier de réparation et vente électronique");
  await expect.poll(async () => (await other.request.get("/api/bej-reparations")).status()).toBe(200);
  expect(await (await other.request.get("/api/bej-reparations")).json()).toEqual({ repairs: [] });
  await unrelated.close();
  await visitor.close();
});


test("administration séparée : invitations, comptes, approbation du propriétaire et audit", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  await page.goto("/administration");
  await expect(page).toHaveURL(/connexion\?return_to=%2Fadministration/);
  await page.getByLabel("Adresse e-mail").fill("platform-admin@barafor.test");
  await page.getByLabel("Mot de passe", {exact:true}).fill(TEST_PASSWORD);
  await page.getByRole("button",{name:"Se connecter"}).click();
  await expect(page.getByRole("heading",{name:"Administration Barrafort"})).toBeVisible();
  const ownerContext=await browser.newContext({baseURL});
  const owner=await ownerContext.newPage();
  await registerAndCreateShop(owner,"atelier-support@barafor.test","Boutique avant correction");
  expect((await owner.request.get("/api/administration?section=comptes")).status()).toBe(403);
  expect((await owner.request.get("/administration")).status()).toBe(404);
  const nav=page.getByRole("navigation",{name:"Administration"});
  await nav.getByRole("button",{name:"Invitations",exact:true}).click();
  await page.getByLabel("E-mail du testeur").fill("invitation-admin@barafor.test");
  await page.getByRole("button",{name:"Créer l’invitation"}).click();
  await expect(page.getByRole("heading",{name:"Code d’invitation"})).toBeVisible();
  const invite=(await (await page.request.get("/api/beta-invites")).json()).invites.find((x:{email:string})=>x.email==="invitation-admin@barafor.test");
  expect(invite.status).toBe("unused");
  expect(Object.keys(invite)).not.toContain("code_hash");
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"Révoquer",exact:true}).first().click();
  await expect(page.getByText("Invitation révoquée.",{exact:true})).toBeVisible();
  expect((await page.request.delete("/api/beta-invites",{data:{id:invite.id},headers:{Origin:baseURL!}})).status()).toBe(409);

  await nav.getByRole("button",{name:"Boutiques",exact:true}).click();
  await page.getByLabel("Rechercher par nom ou e-mail").fill("atelier-support@barafor.test");
  await page.getByRole("button",{name:"Rechercher",exact:true}).click();
  await page.getByRole("button",{name:"Proposer une correction"}).click();
  await page.getByLabel("Nouveau nom").fill("Boutique après correction");
  await page.getByLabel("Motif",{exact:true}).fill("Correction demandée pendant le test");
  await page.getByRole("button",{name:"Confirmer",exact:true}).click();
  await expect(page.getByText("Proposition enregistrée.",{exact:false})).toBeVisible();
  const support="/api/administration/support";
  const supportId=(await (await page.request.get(support)).json()).rows[0].id;
  const apply=()=>page.request.post(support,{data:{id:supportId,action:"apply"},headers:{Origin:baseURL!}});
  expect((await apply()).status()).toBe(409);
  await owner.goto("/support-boutique");
  await owner.getByRole("button",{name:"Autoriser 30 minutes"}).click();
  await expect(owner.getByText("Accord donné pour 30 minutes.",{exact:true})).toBeVisible();
  expect((await apply()).status()).toBe(200);
  expect((await apply()).status()).toBe(409);
  const saved=await (await owner.request.get("/api/sync")).json();
  expect(saved.snapshot.shop.name).toBe("Boutique après correction");
  await nav.getByRole("button",{name:"Comptes",exact:true}).click();
  await page.getByLabel("Rechercher par nom ou e-mail").fill("atelier-support@barafor.test");
  await page.getByRole("button",{name:"Rechercher",exact:true}).click();
  await page.getByRole("button",{name:"Suspendre le compte"}).click();
  await page.getByLabel("Motif",{exact:true}).fill("Vérification de la suspension");
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"Confirmer",exact:true}).click();
  await expect(page.getByText("État du compte mis à jour.",{exact:true})).toBeVisible();
  expect((await owner.request.get("/api/sync")).status()).toBe(401);
  await page.getByRole("button",{name:"Réactiver le compte"}).click();
  await page.getByLabel("Motif",{exact:true}).fill("Vérification de la réactivation");
  page.once("dialog",d=>d.accept());
  await page.getByRole("button",{name:"Confirmer",exact:true}).click();
  await expect(page.getByText("État du compte mis à jour.",{exact:true})).toBeVisible();
  expect((await owner.request.get("/api/sync")).status()).toBe(401);
  await nav.getByRole("button",{name:"Activité",exact:true}).click();
  await expect(page.getByText(/Nom de boutique corrigé/)).toBeVisible();
  await expect(page.getByText(/Compte suspendu/)).toBeVisible();
  await ownerContext.close();
});

test("dépense antidatée : validation plateforme et séparation de la caisse du jour", async ({ page, browser, baseURL }) => {
  test.setTimeout(120_000);
  await page.goto("/administration");
  await page.getByLabel("Adresse e-mail").fill("platform-admin@barafor.test");
  await page.getByLabel("Mot de passe",{exact:true}).fill(TEST_PASSWORD);
  await page.getByRole("button",{name:"Se connecter"}).click();
  await expect(page.getByRole("heading",{name:"Administration Barrafort"})).toBeVisible();

  const shopContext=await browser.newContext({baseURL});
  const shop=await shopContext.newPage();
  await registerAndCreateShop(shop,"backdated-owner@barafor.test","Boutique Dépenses Test");
  let shopId="";
  await expect.poll(async()=>{
    const sync=await (await shop.request.get("/api/sync")).json();
    shopId=sync.user.shopId;
    return sync.snapshot?.shop?.name;
  }).toBe("Boutique Dépenses Test");
  const path="/api/backdated-expenses";
  const merchantHeaders={Origin:baseURL!,"x-barafor-shop":shopId};
  const adminHeaders={Origin:baseURL!};
  const amount=12500;
  const id="c67c1d0b-9606-4b5d-b144-58263ef2b313";
  const correction={id,label:"Transport de la veille",category:"Transport",reason:"Justificatif reçu en retard",occurredOn:"2020-02-29",amount};
  const invalid=await shop.request.post(path,{headers:merchantHeaders,data:{...correction,occurredOn:"2020-02-30"}});
  expect(invalid.status()).toBe(400);
  const first=await shop.request.post(path,{headers:merchantHeaders,data:correction});
  expect(first.status()).toBe(201);
  expect((await shop.request.post(path,{headers:merchantHeaders,data:correction})).status()).toBe(200);
  const pending=await (await shop.request.get(path)).json();
  expect(pending.rows).toHaveLength(1);
  expect(pending.rows[0].status).toBe("pending");
  expect(pending.totals).toEqual([]);
  expect((await shop.request.get(path+"?vue=admin")).status()).toBe(403);

  const data={id,decision:"approved",note:"Justificatif daté contrôlé"};
  expect((await shop.request.patch(path,{data,headers:merchantHeaders})).status()).toBe(403);
  await page.getByRole("button",{name:"Dépenses passées",exact:true}).click();
  await expect(page.getByText("Boutique : Boutique Dépenses Test")).toBeVisible();
  await page.getByLabel("Motif de décision pour Transport de la veille").fill(data.note);
  await page.locator("select[name=decision]").selectOption("approved");
  await page.getByRole("button",{name:"Valider la décision"}).click();
  await expect(page.getByText("Décision enregistrée.",{exact:true})).toBeVisible();
  expect((await page.request.patch(path,{data,headers:adminHeaders})).status()).toBe(409);
  const approved=await (await shop.request.get(path)).json();
  expect(approved.rows[0].status).toBe("approved");
  expect(approved.totals).toEqual([{occurred_on:"2020-02-29",currency:"FCFA",amount}]);
  const journal=await (await shop.request.get("/api/events")).json();
  const record=journal.events.find((entry:{reference:string})=>entry.reference==="backdated-expense:"+id);
  expect(record.metadata.expenseOccurredOn).toBe("2020-02-29");
  expect(record.metadata.expenseRecordedAt).toBeTruthy();
  const initial=await (await shop.request.get("/api/sync")).json();
  expect(initial.snapshot.expenses).toEqual([]);

  // Simulated recovery of an older local/backup snapshot together with an unrelated stock change.
  const aged={id:7777,createdAt:"2020-02-28T23:59:00Z",label:"Transport hors ligne",category:"Transport",amount:4000};
  const recovered={...initial.snapshot,expenses:[aged],products:[{id:555,name:"Stock à conserver",price:500,unit:"pièce",stock:12}]};
  const sync=(version:string)=>shop.request.put("/api/sync",{headers:{...merchantHeaders,"x-barafor-version":version},data:recovered});
  const restored=await sync(initial.updatedAt);
  expect(restored.status()).toBe(200);
  const commit=await restored.json();
  expect(commit.stagedExpenseIds).toEqual([7777]);
  expect(await (await sync(commit.updatedAt)).json()).toMatchObject({stagedExpenseIds:[7777]});
  const reloaded=await (await shop.request.get("/api/sync")).json();
  expect(reloaded.snapshot.expenses).toEqual([]);
  expect(reloaded.snapshot.products).toMatchObject([{name:"Stock à conserver",stock:12}]);
  const draft=(await (await shop.request.get(path)).json()).rows.find((r:{status:string})=>r.status==="draft");
  expect(draft).toMatchObject({amount:4000,occurred_on:"2020-02-28",label:"Transport hors ligne"});
  expect((await (await page.request.get(path+"?vue=admin")).json()).rows.some((r:{id:string})=>r.id===draft.id)).toBe(false);
  expect((await shop.request.post(path,{headers:merchantHeaders,data:{id:draft.id,submitDraft:true,reason:"Preuve de reprise hors connexion"}})).status()).toBe(200);
  expect((await (await page.request.get(path+"?vue=admin")).json()).rows.find((r:{id:string})=>r.id===draft.id).status).toBe("pending");
  await shopContext.close();
});
