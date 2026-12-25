import { AsyncLocalStorage } from "node:async_hooks";
import type { ChatGPTUser } from "../../chatgpt-auth";

// Assistant du commerçant (MCP). A connected assistant has no browser session: the MCP
// route resolves its access token to an account and ONE shop, then runs the usual route
// handlers (sync, events, sales) inside this context. getChatGPTUser and getShopAccess read
// it first, so every rule those handlers apply to a phone applies to the assistant too.
// Only server code can open this context: nothing in a request can set it.
export type ActingIdentity = {
  user: ChatGPTUser;
  shopId: string;
  connectionId: string;
  assistantName: string;
  /** Short text added to the audit lines written during this call (e.g. the reason given). */
  note?: string;
};

const KEY = Symbol.for("barafor.assistant.acting-identity");
type Holder = { [KEY]?: AsyncLocalStorage<ActingIdentity> };
const storage = ((globalThis as Holder)[KEY] ??= new AsyncLocalStorage<ActingIdentity>());

export const actingIdentity = (): ActingIdentity | null => storage.getStore() ?? null;

export const runAsAssistant = <T>(identity: ActingIdentity, task: () => Promise<T>): Promise<T> => storage.run(identity, task);

/** Suffix for audit reasons: who acted through an assistant, and why when a reason was given. */
export const assistantAuditNote = () => {
  const acting = actingIdentity();
  if (!acting) return "";
  return ` · via l’assistant ${acting.assistantName}${acting.note ? ` : ${acting.note}` : ""}`.slice(0, 300);
};
