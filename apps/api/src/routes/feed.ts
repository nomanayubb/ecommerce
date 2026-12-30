// Product catalogue feed for Meta (Facebook / Instagram) Commerce Manager and Google Merchant Center:
//   https://api.averixa.pk/api/v1/feed/products.xml   (every shop has its own on its own API host)
// Meta only takes JPEG/PNG and the shop photos are WebP, so the feed points at /feed/image/... which answers the same photo as a JPEG.
// The g:id is the product id, the same id the Meta Pixel sends (content_ids), so ads can match views and orders to catalogue items.
import type { FastifyPluginAsync, FastifyRequest } from "fastify";
import { pool } from "../lib/db.js";
import { maskStock, stockRule } from "../lib/stock.js";

const DOMAIN = process.env.SHOP_DOMAIN ?? "averixa.pk";
// Medicines may not be advertised or listed by Meta or Google; one such item can get the whole catalogue or account blocked.
const BLOCKED = ["pharmacy", "medicine", "syrup", "tablets", "capsule", "injection", "whitening-capsule"];

/** api.averixa.pk -> averixa.pk, api-attire.averixa.pk -> attire.averixa.pk. Null for any other Host (the image route must never fetch a foreign address). */
function hosts(req: FastifyRequest) {
  const host = (req.headers.host ?? "").toLowerCase();
  const m = /^api(?:-([a-z0-9-]+))?\.(.+)$/.exec(host);
  if (!m || m[2] !== DOMAIN) return null;
  return { site: `https://${m[1] ? `${m[1]}.` : ""}${DOMAIN}`, api: `https://${host}` };
}

const xml = (s: string) => s.replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const plain = (s: string) => s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const OWN_PHOTO = /^\/((?:cs|bk|kk|uploads)\/[^/\\?#]+\.(?:webp|jpe?g|png))$/i;

let cache: { at: number; key: string; body: string } | null = null;

async function build(site: string, api: string) {
  const [rows, rule] = await Promise.all([
    pool.query(
      `WITH RECURSIVE blocked AS (
         SELECT id FROM categories WHERE slug = ANY($1) OR slug LIKE 'medicated-%' OR slug LIKE 'pharmacy-%'
         UNION SELECT c.id FROM categories c JOIN blocked x ON c.parent_id = x.id)
       SELECT p.id, p.title, p.slug, p.description, p.selling_price, p.marked_price, p.stock_quantity, p.images->>0 AS image, b.name AS brand,
              (SELECT c.name FROM product_categories pc JOIN categories c ON c.id = pc.category_id WHERE pc.product_id = p.id ORDER BY c.name LIMIT 1) AS category
       FROM products p LEFT JOIN brands b ON b.id = p.brand_id
       WHERE p.status = 'PUBLISHED' AND p.selling_price > 0 AND coalesce(p.images->>0, '') <> '' AND p.title !~* '[0-9] ?mg\\M'
         AND NOT EXISTS (SELECT 1 FROM product_categories pc WHERE pc.product_id = p.id AND pc.category_id IN (SELECT id FROM blocked))
       ORDER BY p.created_at DESC`,
      [BLOCKED]
    ),
    stockRule(),
  ]);
  const shop = new URL(site).hostname === DOMAIN ? "AVERIXA" : `AVERIXA ${new URL(site).hostname.split(".")[0]}`;
  const items = rows.rows.map((p) => {
    const own = OWN_PHOTO.exec(p.image);
    const image = own ? `${api}/api/v1/feed/image/${own[1].split("/").map(encodeURIComponent).join("/")}.jpg` : new URL(p.image, site).href;
    const sale = Number(p.selling_price), marked = Number(p.marked_price);
    const inStock = maskStock({ stock_quantity: Number(p.stock_quantity) }, rule).stock_quantity > 0;
    const tag = (name: string, value: string) => `<g:${name}>${xml(value)}</g:${name}>`;
    return `<item>${tag("id", p.id)}${tag("title", plain(p.title).slice(0, 150))}${tag("description", (plain(p.description ?? "") || p.title).slice(0, 5000))}` +
      `${tag("link", `${site}/products/${encodeURIComponent(p.slug)}`)}${tag("image_link", image)}${tag("availability", inStock ? "in stock" : "out of stock")}` +
      `${tag("condition", "new")}${tag("price", `${(marked > sale ? marked : sale).toFixed(2)} PKR`)}${marked > sale ? tag("sale_price", `${sale.toFixed(2)} PKR`) : ""}` +
      `${tag("brand", p.brand || shop)}${tag("identifier_exists", "no")}${p.category ? tag("product_type", p.category) : ""}</item>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${xml(shop)}</title><link>${site}</link><description>${xml(shop)} products</description>\n${items.join("\n")}\n</channel></rss>\n`;
}

export const feedRoutes: FastifyPluginAsync = async (app) => {
  app.get("/feed/products.xml", async (req, reply) => {
    const h = hosts(req);
    if (!h) return reply.status(404).send({ success: false, error: "Not found" });
    if (!cache || cache.key !== h.api || Date.now() - cache.at > 3600_000) cache = { at: Date.now(), key: h.api, body: await build(h.site, h.api) };
    return reply.header("cache-control", "public, max-age=3600").type("application/xml; charset=utf-8").send(cache.body);
  });

  app.get("/feed/image/*", async (req, reply) => {
    const h = hosts(req);
    const file = (req.params as { "*": string })["*"].replace(/\.jpg$/i, "");
    if (!h || file.includes("..") || !OWN_PHOTO.test(`/${file}`)) return reply.status(404).send({ success: false, error: "Not found" });
    const res = await fetch(`${h.site}/${file.split("/").map(encodeURIComponent).join("/")}`, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) return reply.status(404).send({ success: false, error: "Not found" });
    const sharp = (await import("sharp")).default; // loaded on demand: the API still starts if the image library is missing
    const jpg = await sharp(Buffer.from(await res.arrayBuffer()))
      .resize(1000, 1000, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" }).jpeg({ quality: 82 }).toBuffer();
    return reply.header("cache-control", "public, max-age=604800").type("image/jpeg").send(jpg);
  });
};
