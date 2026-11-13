import test from "node:test";
import assert from "node:assert/strict";
import { permissionsForRole, sanitizePermissionOverrides } from "../app/lib/permissions.ts";

test("les chiffres sensibles restent réservés au propriétaire", () => {
  for (const role of ["manager", "cashier", "stock", "seller", "reception", "technician"] as const) {
    assert.equal(permissionsForRole(role, { viewSensitiveFinance: true }).viewSensitiveFinance, false);
  }
  assert.equal(permissionsForRole("owner").viewSensitiveFinance, true);
});

test("les profils prioritaires ont des droits cohérents", () => {
  const seller = permissionsForRole("seller");
  assert.equal(seller.sell, true);
  assert.equal(seller.manageCatalog, false);

  const reception = permissionsForRole("reception");
  assert.equal(reception.manageRepairs, true);
  assert.equal(reception.adjustStock, false);

  const technician = permissionsForRole("technician");
  assert.equal(technician.manageRepairs, true);
  assert.equal(technician.adjustStock, true);
});

test("seuls les droits délégables sont acceptés", () => {
  assert.deepEqual(sanitizePermissionOverrides({ sell: false, manageTeam: true, viewSensitiveFinance: true, unknown: true }), { sell: false });
  const cashier = permissionsForRole("cashier", { manageCatalog: true, manageTeam: true });
  assert.equal(cashier.manageCatalog, true);
  assert.equal(cashier.manageTeam, false);
});
