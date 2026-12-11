"use client";

import { useEffect, useState } from "react";
import type { ShopPermissions } from "../types";
import { readApiJson } from "../lib/http";
import { customizablePermissions, permissionLabels, roleDescriptions, roleLabels, type StaffRole } from "../lib/permissions";
import { AccessHistory } from "./AccessHistory";

type Member = { id: string; name: string; email: string; role: StaffRole; status: "active" | "suspended"; customPermissions: Partial<ShopPermissions>; effectivePermissions: ShopPermissions; created_at?: string };
type Activation = { name: string; email: string; code: string; expiresInHours: number };
type TeamDraft = { name?: string; email?: string; role?: StaffRole };
const roleOptions: StaffRole[] = ["cashier", "seller", "manager", "stock", "reception", "technician"];
const TEAM_DRAFT_KEY = "barafor:pending-team-member";

const readTeamDraft = (): TeamDraft | null => {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(sessionStorage.getItem(TEAM_DRAFT_KEY) || "null") as TeamDraft | null; }
  catch { sessionStorage.removeItem(TEAM_DRAFT_KEY); return null; }
};

const reconnectToTeam = () => {
  const returnTo = encodeURIComponent("/boutique?view=equipe");
  window.location.replace(`/connexion?session=expired&return_to=${returnTo}`);
};

const teamFetch = async (input: string, init?: RequestInit) => {
  const response = await fetch(input, { ...init, credentials: "same-origin", cache: "no-store" });
  if (response.status === 401) {
    reconnectToTeam();
    throw new Error("Votre session a expiré. Reconnexion en cours…");
  }
  return response;
};

export function TeamManagement() {
  const [members, setMembers] = useState<Member[]>([]);
  const [adding, setAdding] = useState(false);
  const [customizing, setCustomizing] = useState<Member | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [activation, setActivation] = useState<Activation | null>(null);

  const load = () => teamFetch("/api/team").then((response) => readApiJson<{ members: Member[] }>(response, "Impossible de charger l’équipe.")).then((data) => setMembers(data.members));
  useEffect(() => {
    const resumeTimer = sessionStorage.getItem(TEAM_DRAFT_KEY) ? window.setTimeout(() => setAdding(true), 0) : null;
    void load().catch((reason) => setError(reason instanceof Error ? reason.message : "Impossible de charger l’équipe."));
    return () => { if (resumeTimer !== null) window.clearTimeout(resumeTimer); };
  }, []);

  const update = async (member: Member, values: { role?: StaffRole; status?: "active" | "suspended"; permissions?: Partial<ShopPermissions> }) => {
    setError("");
    const response = await teamFetch("/api/team", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: member.id, ...values }) });
    await readApiJson(response, "Impossible de modifier ce profil.");
    setNotice(values.status === "suspended" ? "Accès suspendu immédiatement." : "Profil mis à jour.");
    await load();
  };

  const prepareAccess = async (member: Member) => {
    setError(""); setNotice("");
    try {
      const response = await teamFetch("/api/team/access-link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ memberId: member.id }) });
      const data = await readApiJson<{ activation: Activation }>(response, "Impossible de préparer le lien de connexion.");
      setActivation(data.activation);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de préparer le lien de connexion."); }
  };

  return <div className="team-grid">
    <section className="panel team-intro">
      <div><p className="eyebrow">ACCÈS À LA BOUTIQUE</p><h2>Mon équipe</h2><p>Chaque personne se connecte avec son propre compte. BARAFOR adapte automatiquement les écrans à son travail.</p></div>
      <button className="solid-button" type="button" onClick={() => setAdding(true)}>＋ Ajouter une personne</button>
    </section>
    <section className="privacy-banner"><span aria-hidden="true">🔒</span><div><b>Vos chiffres sensibles restent privés</b><p>Les prix d’achat, marges et bénéfices ne sont jamais envoyés aux comptes employés.</p></div></section>
    {notice && <p className="support-success" role="status">{notice}</p>}
    {error && <p className="media-error" role="alert">{error}</p>}
    {activation && <AccessInvitation activation={activation} onClose={() => setActivation(null)} />}
    <section className="panel team-list">
      {members.map((member) => <article key={member.id}>
        <span className="team-avatar">{member.name.slice(0, 2).toUpperCase()}</span>
        <div className="team-person"><b>{member.name}</b><small>{member.email}</small></div>
        <label>Profil<select value={member.role} onChange={(event) => void update(member, { role: event.target.value as StaffRole })}>{roleOptions.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select></label>
        <span className={member.status === "active" ? "success badge" : "warning badge"}>{member.status === "active" ? "Accès actif" : "Suspendu"}</span>
        <button className="outline-button" type="button" onClick={() => setCustomizing(member)}>Régler les droits</button>
        <button className="outline-button access-help-button" type="button" onClick={() => void prepareAccess(member)}>Aider à se connecter</button>
        <button className="outline-button" type="button" onClick={() => void update(member, { status: member.status === "active" ? "suspended" : "active" })}>{member.status === "active" ? "Suspendre" : "Réactiver"}</button>
      </article>)}
      {!members.length && <div className="journal-empty guided-empty"><span>👥</span><b>Vous gérez encore la boutique seul</b><p>Ajoutez la première personne et choisissez exactement ce qu’elle peut faire.</p></div>}
    </section>
    <AccessHistory members={members.map(({ id, name, email }) => ({ id, name, email }))} />
    {adding && <AddMemberModal onClose={() => { sessionStorage.removeItem(TEAM_DRAFT_KEY); setAdding(false); }} onCreated={async (created, memberName) => { setAdding(false); setActivation(created); setNotice(created ? "Compte créé. Envoyez maintenant le lien d’activation à cette personne." : `${memberName} travaille déjà dans une autre de vos boutiques : son compte a été ajouté à celle-ci. Il choisit la boutique en haut de son écran.`); await load(); }} />}
    {customizing && <PermissionsModal member={customizing} onClose={() => setCustomizing(null)} onSave={async (permissions) => { await update(customizing, { permissions }); setCustomizing(null); }} />}
  </div>;
}

function AddMemberModal({ onClose, onCreated }: { onClose: () => void; onCreated: (activation: Activation | null, name: string) => Promise<void> }) {
  const [draft] = useState(readTeamDraft);
  const [name, setName] = useState(draft?.name || "");
  const [email, setEmail] = useState(draft?.email || "");
  const [role, setRole] = useState<StaffRole>(draft?.role && roleOptions.includes(draft.role) ? draft.role : "cashier");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return <div className="modal-backdrop"><form className="modal team-modal" role="dialog" aria-modal="true" aria-labelledby="team-add-title" onSubmit={async (event) => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      sessionStorage.setItem(TEAM_DRAFT_KEY, JSON.stringify({ name, email, role }));
      const response = await teamFetch("/api/team", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, email, role }) });
      const data = await readApiJson<{ member: { name: string }; activation?: Omit<Activation, "name">; existingAccount?: boolean }>(response, "Impossible de créer ce compte.");
      sessionStorage.removeItem(TEAM_DRAFT_KEY);
      await onCreated(data.activation ? { ...data.activation, name: data.member.name } : null, data.member.name);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de créer ce compte."); setSaving(false); }
  }}>
    <button type="button" className="close" aria-label="Fermer" onClick={onClose}>×</button>
    <p className="eyebrow">NOUVEAU SOUS-COMPTE</p><h2 id="team-add-title">Ajouter une personne</h2>
    <p className="modal-help">Après la création, BARAFOR prépare un lien sécurisé à lui envoyer. La personne choisira elle-même son mot de passe.</p>
    <label>Nom de la personne<input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex. Aminata" /></label>
    <label>Adresse e-mail<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="aminata@exemple.com" /></label>
    <label>Son travail<select value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>{roleOptions.map((option) => <option key={option} value={option}>{roleLabels[option]}</option>)}</select></label>
    <p className="role-explanation">{roleDescriptions[role]}</p>
    {error && <p className="media-error" role="alert">{error}</p>}
    <button className="confirm" type="submit" disabled={saving}>{saving ? "Création…" : "Créer le sous-compte"}</button>
  </form></div>;
}

function AccessInvitation({ activation, onClose }: { activation: Activation; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const getLink = () => `${window.location.origin}/connexion?mode=reset&email=${encodeURIComponent(activation.email)}&code=${encodeURIComponent(activation.code)}&return_to=%2Fboutique`;
  const getMessage = () => `Bonjour ${activation.name},\n\nVotre accès à la boutique BARAFOR est prêt. Ouvrez ce lien et choisissez votre mot de passe :\n${getLink()}\n\nCe lien fonctionne une seule fois et expire dans ${activation.expiresInHours} heures. Ne le transférez à personne.`;
  const copy = async () => { await navigator.clipboard.writeText(getMessage()); setCopied(true); };
  const email = () => { window.location.href = `mailto:${activation.email}?subject=${encodeURIComponent("Votre accès BARAFOR")}&body=${encodeURIComponent(getMessage())}`; };
  const whatsapp = () => window.open(`https://wa.me/?text=${encodeURIComponent(getMessage())}`, "_blank", "noopener,noreferrer");
  return <section className="panel access-invitation" role="status">
    <div><p className="eyebrow">ACCÈS PRÊT</p><h3>Envoyer le lien à {activation.name}</h3><p>Aucun e-mail automatique n’est envoyé pour le moment. Choisissez un moyen sûr ci-dessous.</p><small>{activation.email} · lien valable {activation.expiresInHours} heures et une seule fois</small></div>
    <div className="invite-share-actions"><button className="solid-button" type="button" onClick={() => void copy()}>{copied ? "✓ Message copié" : "Copier le message"}</button><button className="outline-button" type="button" onClick={email}>Ouvrir l’e-mail</button><button className="outline-button" type="button" onClick={whatsapp}>Ouvrir WhatsApp</button><button className="outline-button" type="button" onClick={() => window.open(getLink(), "_blank", "noopener,noreferrer")}>Tester le lien</button><button className="close-invite" type="button" onClick={onClose}>Fermer</button></div>
  </section>;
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
