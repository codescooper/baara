"use client";

import { useEffect, useState } from "react";
import type { ShopPermissions } from "../types";
import { readApiJson } from "../lib/http";
import { customizablePermissions, permissionLabels, roleDescriptions, roleLabels, type StaffRole } from "../lib/permissions";
import { AccessHistory } from "./AccessHistory";

type Member = { id: string; name: string; email: string; role: StaffRole; status: "active" | "suspended"; customPermissions: Partial<ShopPermissions>; effectivePermissions: ShopPermissions; created_at?: string };
const roleOptions: StaffRole[] = ["cashier", "seller", "manager", "stock", "reception", "technician"];

export function TeamManagement() {
  const [members, setMembers] = useState<Member[]>([]);
  const [adding, setAdding] = useState(false);
  const [customizing, setCustomizing] = useState<Member | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = () => fetch("/api/team").then((response) => readApiJson<{ members: Member[] }>(response, "Impossible de charger l’équipe.")).then((data) => setMembers(data.members));
  useEffect(() => { void load().catch((reason) => setError(reason instanceof Error ? reason.message : "Impossible de charger l’équipe.")); }, []);

  const update = async (member: Member, values: { role?: StaffRole; status?: "active" | "suspended"; permissions?: Partial<ShopPermissions> }) => {
    setError("");
    const response = await fetch("/api/team", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: member.id, ...values }) });
    await readApiJson(response, "Impossible de modifier ce profil.");
    setNotice(values.status === "suspended" ? "Accès suspendu immédiatement." : "Profil mis à jour.");
    await load();
  };

  return <div className="team-grid">
    <section className="panel team-intro">
      <div><p className="eyebrow">ACCÈS À LA BOUTIQUE</p><h2>Mon équipe</h2><p>Chaque personne se connecte avec son propre compte. BARAFOR adapte automatiquement les écrans à son travail.</p></div>
      <button className="solid-button" type="button" onClick={() => setAdding(true)}>＋ Ajouter une personne</button>
    </section>
    <section className="privacy-banner"><span aria-hidden="true">🔒</span><div><b>Vos chiffres sensibles restent privés</b><p>Les prix d’achat, marges et bénéfices ne sont jamais envoyés aux comptes employés.</p></div></section>
    {notice && <p className="support-success" role="status">{notice}</p>}
    {error && <p className="media-error" role="alert">{error}</p>}
    <section className="panel team-list">
      {members.map((member) => <article key={member.id}>
        <span className="team-avatar">{member.name.slice(0, 2).toUpperCase()}</span>
        <div className="team-person"><b>{member.name}</b><small>{member.email}</small></div>
        <label>Profil<select value={member.role} onChange={(event) => void update(member, { role: event.target.value as StaffRole })}>{roleOptions.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></label>
        <span className={member.status === "active" ? "success badge" : "warning badge"}>{member.status === "active" ? "Accès actif" : "Suspendu"}</span>
        <button className="outline-button" type="button" onClick={() => setCustomizing(member)}>Régler les droits</button>
        <button className="outline-button" type="button" onClick={() => void update(member, { status: member.status === "active" ? "suspended" : "active" })}>{member.status === "active" ? "Suspendre" : "Réactiver"}</button>
      </article>)}
      {!members.length && <div className="journal-empty guided-empty"><span>👥</span><b>Vous gérez encore la boutique seul</b><p>Ajoutez la première personne et choisissez exactement ce qu’elle peut faire.</p></div>}
    </section>
    <AccessHistory members={members.map(({ id, name, email }) => ({ id, name, email }))} />
    {adding && <AddMemberModal onClose={() => setAdding(false)} onCreated={async () => { setAdding(false); setNotice("Compte créé. Donnez l’e-mail et le mot de passe temporaire à cette personne."); await load(); }} />}
    {customizing && <PermissionsModal member={customizing} onClose={() => setCustomizing(null)} onSave={async (permissions) => { await update(customizing, { permissions }); setCustomizing(null); }} />}
  </div>;
}

function AddMemberModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffRole>("cashier");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return <div className="modal-backdrop"><form className="modal team-modal" role="dialog" aria-modal="true" aria-labelledby="team-add-title" onSubmit={async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const response = await fetch("/api/team", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, email, password, role }) });
      await readApiJson(response, "Impossible de créer ce compte.");
      await onCreated();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de créer ce compte."); setSaving(false); }
  }}>
    <button type="button" className="close" aria-label="Fermer" onClick={onClose}>×</button>
    <p className="eyebrow">NOUVEAU SOUS-COMPTE</p><h2 id="team-add-title">Ajouter une personne</h2>
    <p className="modal-help">Elle utilisera cet e-mail et ce mot de passe pour ouvrir uniquement votre boutique.</p>
    <label>Nom de la personne<input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex. Aminata" /></label>
    <label>Adresse e-mail<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="aminata@exemple.com" /></label>
    <label>Mot de passe temporaire<input required minLength={8} type="text" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8 caractères minimum" /></label>
    <label>Son travail<select value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>{roleOptions.map((option) => <option key={option} value={option}>{roleLabels[option]}</option>)}</select></label>
    <p className="role-explanation">{roleDescriptions[role]}</p>
    {error && <p className="media-error" role="alert">{error}</p>}
    <button className="confirm" type="submit" disabled={saving}>{saving ? "Création…" : "Créer le sous-compte"}</button>
  </form></div>;
}

function PermissionsModal({ member, onClose, onSave }: { member: Member; onClose: () => void; onSave: (permissions: Partial<ShopPermissions>) => Promise<void> }) {
  const [permissions, setPermissions] = useState(member.effectivePermissions);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  return <div className="modal-backdrop"><form className="modal permissions-modal" role="dialog" aria-modal="true" aria-labelledby="permissions-title" onSubmit={async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try { await onSave(Object.fromEntries(customizablePermissions.map((key) => [key, permissions[key]])) as Partial<ShopPermissions>); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer les droits."); setSaving(false); }
  }}>
    <button type="button" className="close" aria-label="Fermer" onClick={onClose}>×</button>
    <p className="eyebrow">DROITS PERSONNALISÉS</p><h2 id="permissions-title">Ce que {member.name} peut faire</h2>
    <p className="modal-help">Profil de départ : <b>{roleLabels[member.role]}</b>. Les prix d’achat et bénéfices restent toujours réservés au propriétaire.</p>
    <div className="permission-grid">
      {customizablePermissions.map((key) => <label key={key} className="permission-choice"><input type="checkbox" checked={permissions[key]} onChange={(event) => setPermissions((current) => ({ ...current, [key]: event.target.checked }))} /><span>{permissionLabels[key]}</span></label>)}
    </div>
    {error && <p className="media-error" role="alert">{error}</p>}
    <button className="confirm" type="submit" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer les droits"}</button>
  </form></div>;
}
