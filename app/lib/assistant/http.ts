// Discovery, registration and token endpoints are called by assistants, sometimes from a
// browser tool on another site. They carry no cookie and no session, so any site may read
// them. The MCP endpoint itself is NOT opened this way.
export const OPEN_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
  "Access-Control-Max-Age": "86400",
} as const;

export const openJson = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
  Response.json(body, { status: init.status ?? 200, headers: { "Cache-Control": "no-store", ...OPEN_CORS, ...(init.headers || {}) } });

export const corsPreflight = () => new Response(null, { status: 204, headers: OPEN_CORS });
