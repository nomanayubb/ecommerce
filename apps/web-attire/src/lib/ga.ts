/**
 * Google Analytics 4. Switched on only when NEXT_PUBLIC_GA_ID (G-XXXXXXXXXX) is set at build time; without it every call is a no-op and nothing loads.
 * One ID serves every shop (GA4 covers subdomains). Page views, also on in-site page changes, are counted by GA itself; shop events come through lib/pixel.ts px().
 */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";

type W = { dataLayer?: unknown[]; __gaOn?: boolean };

// gtag.js reads the "arguments" object itself, a plain array is ignored
function gtag(..._a: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  (window as unknown as W).dataLayer!.push(arguments);
}

/** Queue the set-up once, before any event. */
export function gaStart() {
  const w = window as unknown as W;
  if (w.__gaOn) return;
  w.__gaOn = true;
  w.dataLayer ??= [];
  gtag("js", new Date());
  gtag("config", GA_ID);
}

const NAMES: Record<string, string> = {
  ViewContent: "view_item", AddToCart: "add_to_cart", BuyNowClick: "buy_now_click", InitiateCheckout: "begin_checkout",
  Purchase: "purchase", Search: "search", AddToWishlist: "add_to_wishlist", CompleteRegistration: "sign_up",
};

/** The same shop events the Meta Pixel gets, under Google's names and fields. */
export function gaEvent(event: string, data: Record<string, unknown>, id?: string) {
  const name = NAMES[event];
  if (!GA_ID || !name || typeof window === "undefined") return;
  gaStart();
  const lines = data.contents as { id: string; quantity: number; item_price: number }[] | undefined;
  const items = lines
    ? lines.map((l) => ({ item_id: l.id, item_name: lines.length === 1 ? data.content_name : undefined, quantity: l.quantity, price: l.item_price }))
    : (data.content_ids as string[] | undefined)?.map((i) => ({ item_id: i, item_name: data.content_name, price: data.value }));
  gtag("event", name, {
    ...(data.value === undefined ? {} : { value: data.value, currency: data.currency ?? "PKR" }),
    ...(items ? { items } : {}),
    ...(data.search_string ? { search_term: data.search_string } : {}),
    ...(name === "purchase" && id ? { transaction_id: id.replace(/^order-/, "") } : {}),
  });
}
