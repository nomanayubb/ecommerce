// Meta Conversions API: the order is also reported from the server, so it is counted when an ad blocker stops the Pixel.
// Off unless META_CAPI_TOKEN is set. Meta drops the duplicate because the event_id is the same as the Pixel's (`order-<number>`).
// Sends no email or phone: only the browser's IP, user agent and Meta's own cookies (passed on by the shop's proxy).
type Req = { headers: Record<string, string | string[] | undefined> };
type Line = { productId: string; quantity: number; unitPrice: number };

export function sendPurchase(req: Req, orderNumber: number | string, total: number, lines: Line[], log: (m: string) => void = console.warn) {
  const token = process.env.META_CAPI_TOKEN;
  if (!token) return;
  const h = (k: string) => String(req.headers[k] ?? "").slice(0, 500) || undefined;
  const userData = { client_ip_address: h("x-ax-ip"), client_user_agent: h("x-ax-ua"), fbp: h("x-ax-fbp"), fbc: h("x-ax-fbc") };
  if (!userData.client_user_agent) return; // Meta refuses a website event without the browser's user agent
  const body = {
    data: [{
      event_name: "Purchase", event_time: Math.floor(Date.now() / 1000), event_id: `order-${orderNumber}`, action_source: "website",
      event_source_url: h("x-ax-url"), user_data: userData,
      custom_data: {
        currency: "PKR", value: total, content_type: "product", content_ids: lines.map((l) => l.productId),
        contents: lines.map((l) => ({ id: l.productId, quantity: l.quantity, item_price: l.unitPrice })),
        num_items: lines.reduce((s, l) => s + l.quantity, 0),
      },
    }],
    ...(process.env.META_TEST_CODE ? { test_event_code: process.env.META_TEST_CODE } : {}),
  };
  const url = `https://graph.facebook.com/${process.env.META_API_VERSION ?? "v25.0"}/${process.env.META_PIXEL_ID ?? "1828453945064697"}/events`;
  // never awaited by the checkout: an order must not wait for, or fail because of, Meta
  fetch(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) })
    .then(async (r) => { if (!r.ok) log(`Meta Conversions API ${r.status}: ${(await r.text()).slice(0, 300)}`); })
    .catch((e) => log(`Meta Conversions API: ${e.message}`));
}
