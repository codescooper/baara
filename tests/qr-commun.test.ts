import test from "node:test";
import assert from "node:assert/strict";
import { cashierScan, publicCodeUrl, readBaraforCode, workshopScan } from "../app/lib/qr-codes.ts";

const PRODUCT = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const RECEIPT = "9e8d7c6b-5a49-4382-9170-6f5e4d3c2b1a";
const REPAIR = "0123456789abcdef0123456789abcdef";

test("le lecteur commun reconnaît les trois QR BARAFOR", () => {
  assert.deepEqual(readBaraforCode("https://barafort.awema.cloud/qr/" + PRODUCT), { kind: "product", id: PRODUCT });
  assert.deepEqual(readBaraforCode(PRODUCT.toUpperCase()), { kind: "product", id: PRODUCT });
  assert.deepEqual(readBaraforCode("https://barafort.awema.cloud/recu/" + RECEIPT), { kind: "receipt", token: RECEIPT });
  assert.deepEqual(readBaraforCode("https://barafort.awema.cloud/suivi#" + REPAIR), { kind: "repair", token: REPAIR });
  assert.deepEqual(readBaraforCode("  " + REPAIR.toUpperCase() + " "), { kind: "repair", token: REPAIR });
  for (const bad of ["", "bonjour", "https://exemple.test/qr/pas-un-code", "javascript:alert(1)",
    "https://barafort.awema.cloud/suivi?token=" + REPAIR, "https://barafort.awema.cloud/autre/" + PRODUCT])
    assert.equal(readBaraforCode(bad), null, bad);
  assert.equal(publicCodeUrl({ kind: "repair", token: REPAIR }), "/suivi#" + REPAIR);
});

test("la caisse vend les produits et oriente les autres codes", () => {
  const added: number[] = [];
  const products = [{ id: 1, name: "Chargeur", stock: 2, qrId: PRODUCT }, { id: 2, name: "Câble", stock: 0, qrId: RECEIPT }];
  const add = (id: number) => { added.push(id); return products.find((p) => p.id === id)?.name; };
  assert.equal(cashierScan({ kind: "product", id: PRODUCT }, products, add).ok, true);
  assert.deepEqual(added, [1]);
  assert.match(cashierScan({ kind: "product", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }, products, add).message, /n’appartient pas/);
  const receipt = cashierScan({ kind: "receipt", token: RECEIPT }, products, add);
  assert.equal(receipt.ok, false);
  assert.equal(receipt.link?.href, "/recu/" + RECEIPT);
  assert.deepEqual(added, [1], "un reçu n’ajoute rien au panier");
  // Without workshop access, the deposit slip points to the public tracking page.
  assert.equal(cashierScan({ kind: "repair", token: REPAIR }, products, add).link?.href, "/suivi#" + REPAIR);
  let opened = "";
  const handed = cashierScan({ kind: "repair", token: REPAIR }, products, add, (token) => { opened = token; });
  assert.equal(opened, REPAIR);
  assert.equal(handed.close, true);
});

test("l’atelier ouvre le dossier du bon scanné et seulement le sien", () => {
  const repairs = [{ id: "BEJ-0001", token: REPAIR }];
  let opened = "";
  const ok = workshopScan({ kind: "repair", token: REPAIR }, repairs, (id) => { opened = id; });
  assert.equal(ok.ok, true);
  assert.equal(opened, "BEJ-0001");
  opened = "";
  assert.equal(workshopScan({ kind: "repair", token: "f".repeat(32) }, repairs, (id) => { opened = id; }).ok, false);
  assert.equal(opened, "");
  const product = workshopScan({ kind: "product", id: PRODUCT }, repairs, () => undefined);
  assert.equal(product.ok, false);
  assert.equal(product.link?.href, "/qr/" + PRODUCT);
});
