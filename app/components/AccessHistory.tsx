"use client";

import { useEffect, useMemo, useState } from "react";
import { readApiJson } from "../lib/http";
import { customizablePermissions, permissionLabels, type CustomPermissionKey } from "../lib/permissions";

type Person = { id: string; name: string; email: string };
type Grant = { id: string; member_id: string; permission_key: CustomPermissionKey; effect: "allow" | "deny"; starts_at: string; ends_at: string; reason: string; revoked_at?: string | null; created_at: string; member_name: string; member_email: string };
type Audit = { id: string; action: string; permission_key?: CustomPermissionKey | null; grant_id?: string | null; before_json: string; after_json: string; reason: string; actor_email: string; event_hash: string; created_at: string; member_name?: string | null; member_email?: string | null };

const actionLabels: Record<string, string> = {
  member_created: "Compte ajouté", member_access_link_created: "Lien de connexion préparé", member_suspended: "Accès suspendu", member_reactivated: "Accès réactivé", role_changed: "Profil modifié", permanent_permissions_changed: "Droits habituels modifiés", temporary_permission_granted: "Droit temporaire accordé", temporary_permission_denied: "Restriction temporaire ajoutée", temporary_permission_revoked: "Accès temporaire arrêté", temporary_privilege_used: "Privilège temporaire utilisé",
};

const parseServerDate = (value: string) => new Date(value.endsWith("Z") || value.includes("+") ? value : `${value}Z`);
const formatDate = (value: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(parseServerDate(value));
const parseDetails = (value: string) => { try { return JSON.parse(value); } catch { return { information: "Détail illisible" }; } };

export function AccessHistory({ members }: { members: Person[] }) {
  const [grants, setGrants] = useState<Grant[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [memberId, setMemberId] = useState("");
  const [permissionKey, setPermissionKey] = useState<CustomPermissionKey>("viewStock");
  const [effect, setEffect] = useState<"allow" | "deny">("allow");
  const [duration, setDuration] = useState("8");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [openedAt] = useState(() => Date.now());

  const load = () => fetch("/api/access-grants").then((response) => readApiJson<{ grants: Grant[]; audit: Audit[] }>(response, "Impossible de charger l’historique.")).then((data) => { setGrants(data.grants); setAudit(data.audit); });
  useEffect(() => { void load().catch((caught) => setError(caught instanceof Error ? caught.message : "Historique indisponible.")); }, []);
  const selectedMemberId = memberId || members[0]?.id || "";

  const active = useMemo(() => grants.filter((grant) => !grant.revoked_at && parseServerDate(grant.ends_at).getTime() > openedAt), [grants, openedAt]);

  const createGrant = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const startsAt = new Date();
    const endsAt = new Date(startsAt.getTime() + Number(duration) * 3600000);
    try {
      const response = await fetch("/api/access-grants", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ memberId: selectedMemberId, permissionKey, effect, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), reason }) });
      await readApiJson(response, "Impossible d’enregistrer cet accès.");
      setReason(""); setNotice(effect === "allow" ? "Droit temporaire accordé." : "Restriction temporaire activée."); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Enregistrement impossible."); }
    finally { setSaving(false); }
  };

  const revoke = async (grant: Grant) => {
    if (!confirm(`Arrêter maintenant l’accès temporaire de ${grant.member_name} ?`)) return;
    const response = await fetch("/api/access-grants", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: grant.id, reason: "Arrêt immédiat demandé par le propriétaire" }) });
    await readApiJson(response, "Impossible d’arrêter cet accès.");
    setNotice("Accès arrêté immédiatement."); await load();
  };

  const downloadCsv = () => {
    const safe = (value: unknown) => { const text = String(value ?? "").replaceAll('"', '""'); return `"${/^[=+\-@]/.test(text) ? "'" : ""}${text}"`; };
    const rows = [["Date", "Personne", "Action", "Droit", "Motif", "Décidé ou réalisé par", "Référence"], ...audit.map((item) => [formatDate(item.created_at), item.member_name || item.member_email || "—", actionLabels[item.action] || item.action, item.permission_key ? permissionLabels[item.permission_key] : "—", item.reason, item.actor_email, item.event_hash.slice(0, 16)])];
    const blob = new Blob(["\uFEFF" + rows.map((row) => row.map(safe).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `barra-fort-acces-${new Date().toISOString().slice(0, 10)}.csv`; link.click(); URL.revokeObjectURL(url);
  };

  return <section className="panel access-plus">
    <div className="access-plus-head"><div><p className="eyebrow">BARRA+FORT · SUR DEVIS</p><h2>Accès temporaires et preuves</h2><p>Donnez un droit pour une intervention précise. BARAFOR l’arrête automatiquement et conserve le rapport complet.</p></div><span>🔐 Traçabilité renforcée</span></div>
    {notice && <p className="support-success" role="status">{notice}</p>}{error && <p className="media-error" role="alert">{error}</p>}
    {members.length ? <form className="temporary-access-form" onSubmit={createGrant}>
      <label>Personne<select required value={selectedMemberId} onChange={(event) => setMemberId(event.target.value)}>{members.map((member) => <option key={member.id} value={member.id}>{member.name} · {member.email}</option>)}</select></label>
      <label>Action<select value={effect} onChange={(event) => setEffect(event.target.value as "allow" | "deny")}><option value="allow">Ajouter temporairement un droit</option><option value="deny">Retirer temporairement un droit</option></select></label>
      <label>Droit<select value={permissionKey} onChange={(event) => setPermissionKey(event.target.value as CustomPermissionKey)}>{customizablePermissions.map((key) => <option key={key} value={key}>{permissionLabels[key]}</option>)}</select></label>
      <label>Durée<select value={duration} onChange={(event) => setDuration(event.target.value)}><option value="2">2 heures</option><option value="8">Aujourd’hui · 8 heures</option><option value="24">24 heures</option><option value="168">7 jours</option><option value="720">30 jours</option></select></label>
      <label className="reason-field">Pourquoi ?<input required minLength={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ex. Inventaire exceptionnel ou réparation client" /></label>
      <button className="solid-button" type="submit" disabled={saving}>{saving ? "Enregistrement…" : effect === "allow" ? "Accorder cet accès" : "Activer la restriction"}</button>
    </form> : <p className="guided-empty">Ajoutez une personne à l’équipe avant de créer un accès temporaire.</p>}

    <div className="access-section-title"><div><p className="eyebrow">EN COURS</p><h3>Accès qui n’ont pas encore expiré</h3></div><b>{active.length}</b></div>
    <div className="active-grants">{active.map((grant) => <article key={grant.id}><span className={grant.effect === "allow" ? "grant-allow" : "grant-deny"}>{grant.effect === "allow" ? "+ Droit" : "− Droit"}</span><div><b>{grant.member_name}</b><strong>{permissionLabels[grant.permission_key]}</strong><small>{grant.reason} · jusqu’au {formatDate(grant.ends_at)}</small></div><button className="outline-button" type="button" onClick={() => void revoke(grant)}>Arrêter</button></article>)}{!active.length && <p className="journal-empty">Aucun accès temporaire actif.</p>}</div>

    <div className="access-section-title audit-title"><div><p className="eyebrow">RAPPORT COMPLET</p><h3>Historique des décisions et utilisations</h3></div><div><button className="outline-button" type="button" onClick={downloadCsv}>↓ Exporter CSV</button><button className="outline-button" type="button" onClick={() => window.print()}>Imprimer / PDF</button></div></div>
    <div className="access-audit">{audit.map((item) => <article key={item.id}><time>{formatDate(item.created_at)}</time><div><b>{actionLabels[item.action] || item.action}</b><span>{item.member_name || item.member_email || "Boutique"}{item.permission_key ? ` · ${permissionLabels[item.permission_key]}` : ""}</span><small>{item.reason || "Action enregistrée"} · par {item.actor_email}</small>{(item.before_json !== "{}" || item.after_json !== "{}") && <details><summary>Voir les détails avant / après</summary><pre>{JSON.stringify({ avant: parseDetails(item.before_json), apres: parseDetails(item.after_json) }, null, 2)}</pre></details>}</div><code title={item.event_hash}>#{item.event_hash.slice(0, 10)}</code></article>)}{!audit.length && <p className="journal-empty">Les prochaines modifications de droits apparaîtront ici.</p>}</div>
  </section>;
}
