import { expect,test } from "@playwright/test";
import { addProduct,openView,registerAndCreateShop } from "./helpers/barafor";

// One scanner, three codes: the checkout sells product labels and hands a deposit
// slip to the workshop; the workshop opens the file of a scanned slip.
test("QR commun : produit en caisse, bon de dépôt vers l’atelier", async ({ page })=>{
  test.setTimeout(120000);
  await registerAndCreateShop(page,"qr-commun@barafor.test","Atelier QR","Atelier de réparation et vente électronique");
  await addProduct(page,"Coque fictive QR");
  await expect.poll(async()=>(await (await page.request.get("/api/sync")).json()).snapshot?.products?.[0]?.qrId).toBeTruthy();
  const qrId=(await (await page.request.get("/api/sync")).json()).snapshot.products[0].qrId as string;

  await openView(page,"Atelier");
  await page.getByRole("button",{name:"Nouveau dépôt"}).click();
  const deposit=page.getByRole("dialog",{name:"Nouveau dépôt"});
  const dossier=page.getByRole("dialog",{name:"Téléphone fictif QR"});
  await deposit.getByLabel("Appareil",{exact:true}).fill("Téléphone fictif QR");
  await deposit.getByLabel("Référence client").fill("REF-QR");
  await deposit.getByLabel("Panne et état au dépôt").fill("Écran fictif à remplacer");
  await deposit.getByRole("button",{name:"Enregistrer le dépôt"}).click();
  await expect(dossier).toBeVisible();
  await dossier.getByRole("button",{name:"Fermer"}).click();
  const repair=(await (await page.request.get("/api/bej-reparations?catalog=1")).json()).repairs[0] as {id:string;token:string};

  // In the workshop: a foreign slip is refused, the shop's own opens its file.
  await page.getByRole("button",{name:"Scanner un bon de dépôt"}).click();
  const scanner=page.getByRole("dialog",{name:"Scanner un bon de dépôt"});
  const manual=scanner.getByLabel("Lecteur manuel ou douchette");
  await manual.fill("f".repeat(32));
  await scanner.getByRole("button",{name:"Ouvrir"}).click();
  await expect(scanner.getByRole("status")).toHaveText("Ce bon de dépôt n’appartient pas à cet atelier.");
  await manual.fill("https://barafort.awema.cloud/suivi#"+repair.token);
  await scanner.getByRole("button",{name:"Ouvrir"}).click();
  await expect(scanner).toHaveCount(0);
  await expect(page.getByText("Dossier "+repair.id+" ouvert depuis le bon de dépôt.")).toBeVisible();
  await expect(dossier).toBeVisible();
  await dossier.getByRole("button",{name:"Fermer"}).click();

  // At the checkout: the product label goes to the cart, a receipt is only pointed to,
  // and the deposit slip opens the workshop on its file.
  await openView(page,"Caisse");
  await page.getByRole("button",{name:/Scanner un QR/}).click();
  const checkout=page.getByRole("dialog",{name:"Scanner un produit"});
  await checkout.getByLabel("Lecteur manuel ou douchette").fill(new URL("/qr/"+qrId,page.url()).href);
  await checkout.getByRole("button",{name:"Ajouter"}).click();
  await expect(checkout.getByRole("status")).toContainText("Coque fictive QR ajouté au panier");
  await checkout.getByLabel("Lecteur manuel ou douchette").fill("https://barafort.awema.cloud/recu/9e8d7c6b-5a49-4382-9170-6f5e4d3c2b1a");
  await checkout.getByRole("button",{name:"Ajouter"}).click();
  await expect(checkout.getByRole("status")).toHaveText("C’est un reçu de vente, pas un produit.");
  await expect(checkout.getByRole("link",{name:/Ouvrir le reçu/})).toHaveAttribute("href","/recu/9e8d7c6b-5a49-4382-9170-6f5e4d3c2b1a");
  await checkout.getByLabel("Lecteur manuel ou douchette").fill(repair.token.toUpperCase());
  await checkout.getByRole("button",{name:"Ajouter"}).click();
  await expect(page.getByText("Dossier "+repair.id+" ouvert depuis le bon de dépôt.")).toBeVisible();
  await expect(dossier).toBeVisible();
});
