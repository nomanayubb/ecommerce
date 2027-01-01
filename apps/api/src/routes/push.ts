import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { pool } from "../lib/db.js";
import { pushPublicKey, sendTest } from "../lib/push.js";

/** Staff sign their phone up for order notifications (mounted under /api/v1/admin, same staff check as the other admin routes). */
const STAFF = new Set(["SUPER_ADMIN", "ADMIN", "WAREHOUSE"]);
// only the real browser push services: the server will send requests to this address
const HOSTS = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
const endpoint = z.string().url().max(1000).refine((v) => { const u = new URL(v); return u.protocol === "https:" && HOSTS.some((h) => h.test(u.hostname)); }, "Unknown push service");
const sub = z.object({ endpoint, keys: z.object({ p256dh: z.string().min(40).max(200), auth: z.string().min(10).max(100) }) });

export const pushRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", async (req, reply) => {
    try { await req.jwtVerify(); } catch { return reply.status(401).send({ success: false, error: "Unauthorized" }); }
    if (!STAFF.has(req.user.role)) return reply.status(403).send({ success: false, error: "Forbidden" });
  });

  app.get("/push/key", async () => ({ key: pushPublicKey() }));

  app.post("/push/subscribe", async (req) => {
    const s = sub.parse(req.body);
    await pool.query(
      "INSERT INTO admin_push (endpoint, p256dh, auth, user_id) VALUES ($1,$2,$3,$4) ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, user_id = EXCLUDED.user_id",
      [s.endpoint, s.keys.p256dh, s.keys.auth, (req.user as any).sub]);
    return { success: true };
  });

  app.post("/push/test", async (req, reply) => {
    const { endpoint: e } = z.object({ endpoint }).parse(req.body);
    const { rows } = await pool.query("SELECT endpoint, p256dh, auth FROM admin_push WHERE endpoint = $1", [e]);
    if (!rows.length || !pushPublicKey()) return reply.status(409).send({ success: false, error: "Notifications are not set up yet" });
    await sendTest(rows);
    return { success: true };
  });
};
