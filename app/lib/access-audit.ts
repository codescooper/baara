import { env } from "../../server/runtime.ts";
import { hashSessionToken } from "./auth-crypto";

type AuditInput = {
  ownerId: string;
  memberId?: string | null;
  subjectUserId?: string | null;
  actorUserId: string;
  actorEmail: string;
  action: string;
  permissionKey?: string | null;
  grantId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string;
  metadata?: unknown;
};

export async function appendAccessAudit(input: AuditInput) {
  const previous = await env.DB.prepare("SELECT event_hash FROM access_audit_events WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT 1").bind(input.ownerId).first<{ event_hash: string }>();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const beforeJson = JSON.stringify(input.before || {}).slice(0, 20000);
  const afterJson = JSON.stringify(input.after || {}).slice(0, 20000);
  const metadata = JSON.stringify(input.metadata || {}).slice(0, 20000);
  const previousHash = previous?.event_hash || "";
  const eventHash = await hashSessionToken(JSON.stringify({ id, createdAt, previousHash, ...input, before: beforeJson, after: afterJson, metadata }));
  await env.DB.prepare("INSERT INTO access_audit_events(id, owner_id, member_id, subject_user_id, actor_user_id, actor_email, action, permission_key, grant_id, before_json, after_json, reason, metadata, previous_hash, event_hash, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, input.ownerId, input.memberId || null, input.subjectUserId || null, input.actorUserId, input.actorEmail, input.action.slice(0, 60), input.permissionKey || null, input.grantId || null, beforeJson, afterJson, (input.reason || "").slice(0, 500), metadata, previousHash, eventHash, createdAt).run();
  return { id, eventHash };
}
