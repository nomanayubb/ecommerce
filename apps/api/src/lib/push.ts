import webpush from "web-push";
import { pool } from "./db.js";

// Order notifications to the staff's phones (web push). Off until VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set; every shop uses the same pair,
// so one subscription on a phone works for all of them. The message carries only the shop name, order number and total, never customer details.
export const pushPublicKey = () => (process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY ?? "" : "");

export interface PushRow { endpoint: string; p256dh: string; auth: string }

async function send(rows: PushRow[], title: string, body: string) {
  const vapidDetails = { subject: "https://averixa.pk", publicKey: pushPublicKey(), privateKey: process.env.VAPID_PRIVATE_KEY! };
  await Promise.all(rows.map(async (r) => {
    try {
      await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, JSON.stringify({ title, body }), { vapidDetails, TTL: 86400, urgency: "high", timeout: 10000 });
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await pool.query("DELETE FROM admin_push WHERE endpoint = $1", [r.endpoint]);   // the phone removed the app
      else throw e;
    }
  }));
}

const storeName = async () => (await pool.query("SELECT value->>'name' AS name FROM site_settings WHERE key = 'branding'")).rows[0]?.name ?? "Shop";

export const sendTest = async (rows: PushRow[]) => send(rows, "Notifications on", "Naye order ki ittila is phone par aayegi.");

/** Called after an order is saved. Never awaited by checkout and never throws. */
export function notifyNewOrder(orderNumber: number | string, total: number, log: (m: string) => void = console.warn): void {
  if (!pushPublicKey()) return;
  (async () => {
    const { rows } = await pool.query<PushRow>("SELECT p.endpoint, p.p256dh, p.auth FROM admin_push p JOIN users u ON u.id = p.user_id WHERE u.role <> 'CUSTOMER'");
    if (rows.length) await send(rows, `Naya order: ${await storeName()}`, `Order #${orderNumber} · Rs. ${Number(total).toLocaleString("en-PK")}`);
  })().catch((e) => log(`order notification failed: ${e?.statusCode ?? ""} ${e?.message ?? e}`));
}
