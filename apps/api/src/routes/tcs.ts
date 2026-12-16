import type { FastifyPluginAsync } from "fastify";

/**
 * TCS accounts and cost centres for admin > API Configuration > tcsdetails.
 * The accounts live in the TCS service (tcsbarkat), not in this database. These routes only pass the admin's request on to it,
 * adding the service key from the server's .env, so the key never reaches a browser.
 * Registered inside adminRoutes: every route already needs a signed-in staff member; the warehouse role is kept out here.
 *
 * .env:  TCS_SERVICE_URL=https://tcsbarkat.onrender.com   TCS_SERVICE_KEY=<the report page key of that service>
 */
const serviceUrl = () => (process.env.TCS_SERVICE_URL ?? "").trim().replace(/\/+$/, "");
const serviceKey = () => (process.env.TCS_SERVICE_KEY ?? "").trim();
const ID = /^[A-Za-z0-9_-]{1,40}$/;

async function callService(method: string, path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  try {
    const res = await fetch(`${serviceUrl()}${path}`, {
      method,
      headers: { "X-Service-Key": serviceKey(), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(70_000),
    });
    const data = await res.json().catch(() => ({}));
    // A 5xx from here would be replaced by Cloudflare's own error page (no CORS headers, the admin only sees "Failed to fetch"),
    // so the service's own failures (e.g. TCS refusing a login) are passed on as 422 with their message.
    return { status: res.status === 401 ? 422 : res.status >= 500 ? 422 : res.status, data: res.status === 401 ? { ok: false, error: "The TCS service refused the key (check TCS_SERVICE_KEY)" } : data };
  } catch {
    return { status: 422, data: { ok: false, error: "The TCS service did not answer" } };
  }
}

export const tcsAdminRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", async (req, reply) => {
    if (req.user.role === "WAREHOUSE") return reply.status(403).send({ success: false, error: "Forbidden" });
    if (!serviceUrl() || !serviceKey()) return reply.status(503).send({ ok: false, error: "Set TCS_SERVICE_URL and TCS_SERVICE_KEY in apps/api/.env" });
  });

  const send = async (reply: any, method: string, path: string, body?: unknown) => {
    const r = await callService(method, path, body);
    return reply.status(r.status).send(r.data);
  };

  // Address of the TCS service's own pages (report, orders, payout, profit, tools), shown inside the admin page.
  // Only a signed-in staff member gets it: the pages need the report page key.
  app.get("/tcs/embed", async () => ({ url: `${serviceUrl()}/report?key=${encodeURIComponent(serviceKey())}` }));

  app.get("/tcs/accounts", async (_req, reply) => send(reply, "GET", "/api/tcs-accounts"));
  app.post("/tcs/accounts", async (req, reply) => send(reply, "POST", "/api/tcs-accounts", req.body ?? {}));
  app.put<{ Params: { id: string } }>("/tcs/accounts/:id", async (req, reply) => {
    if (!ID.test(req.params.id)) return reply.status(400).send({ ok: false, error: "bad id" });
    return send(reply, "PUT", `/api/tcs-accounts/${req.params.id}`, req.body ?? {});
  });
  app.delete<{ Params: { id: string } }>("/tcs/accounts/:id", async (req, reply) => {
    if (!ID.test(req.params.id)) return reply.status(400).send({ ok: false, error: "bad id" });
    return send(reply, "DELETE", `/api/tcs-accounts/${req.params.id}`);
  });
  app.get<{ Params: { id: string } }>("/tcs/accounts/:id/cost-centers", async (req, reply) => {
    if (!ID.test(req.params.id)) return reply.status(400).send({ ok: false, error: "bad id" });
    return send(reply, "GET", `/api/tcs-accounts/${req.params.id}/cost-centers`);
  });
  app.get("/tcs/selection", async (_req, reply) => send(reply, "GET", "/api/tcs-selection"));
  app.put("/tcs/selection", async (req, reply) => send(reply, "PUT", "/api/tcs-selection", req.body ?? {}));
};
