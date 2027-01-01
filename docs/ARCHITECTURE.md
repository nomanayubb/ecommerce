# Architecture — how the whole project works

Read only the section you need. Update the section when its code changes.

## 1. Overview
```
Browser ── Next.js storefront (apps/web, :3000) ──HTTP──> Fastify API (apps/api, :4000/api/v1)
                                                              ├─ PostgreSQL (system of record)
                                                              ├─ Redis (catalog/analytics cache; best-effort)
                                                              └─ Typesense (planned search index; not wired)
```
One API process with route modules (not separate microservices). Web calls the API server-side (server components, ISR via `next.revalidate`) and client-side only for checkout/cart actions.

## 2. Running it
Env: `apps/api/.env` (git-ignored; template `apps/api/.env.example`) — `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `PORT`, `ENABLED_PAYMENT_METHODS`, optional `PAYMENT_WEBHOOK_SECRET`. Web: `apps/web/.env.local` — `NEXT_PUBLIC_API_URL`.
Commands (repo root): `npm run infra` (docker compose), `npm run migrate`, `npm run seed -w apps/api`, `npm run dev:api`, `npm run dev -w web`.
Type-check: `npx tsc --noEmit` inside each app.
Without Docker: native Postgres (db/user `shop`) + Redis-compatible server on default ports.

## 3. API (`apps/api/src`)
| File | Purpose |
|---|---|
| `server.ts` | Builds Fastify, CORS, JWT plugin (payload `{sub, role, wholesale}`), central error handler (`CartError`→status, zod→400, else 500 generic), mounts route modules. |
| `migrate.ts` | Applies `migrations/*.sql` in name order, tracked in `_migrations`, each in a transaction. |
| `seed.ts` | Dev seed: SUPER_ADMIN `admin@example.com` with a random password printed once; sample categories. |
| `lib/db.ts` | `pg.Pool` from `DATABASE_URL` (also loads dotenv). |
| `lib/redis.ts` | `redis` client, `cached(key, ttl, fn)` (failures fall through to DB), `delPattern`. |
| `lib/pricing.ts` | **Single source of pricing/stock truth.** `priceCart(db, items, {wholesale, lock})`: loads published products/variants (optionally `FOR UPDATE`), enforces MOQ + stock, unit price = min(base/variant price, wholesale price if approved wholesale, best matching `price_tiers`), shipping = 0 if subtotal ≥ 5000 PKR else 250. Throws `CartError`. |
| `lib/stock.ts` | Stock rule (admin Settings > Stock, `store.stock`): `countDown` off / onDelivery / onOrder, `shown` number, `sellWhenOut`. A global `preSerialization` hook in `server.ts` rewrites every `stock_quantity` in public answers via `maskStock` (never `/api/v1/admin`); `pricing.ts` only rejects for stock when counting down and not `sellWhenOut`; `checkout.ts` counts down only for onOrder; `PATCH /admin/orders/:id/status` counts down once when an order first becomes DELIVERED for onDelivery. Default = off, shown 9999. |
| `routes/auth.ts` | `POST /auth/register` (bcrypt 12, role fixed CUSTOMER, wholesale applicant → PENDING), `/login`, `/refresh`. Access token 15m, refresh 30d. |
| `routes/catalog.ts` | `GET /products` (filters q/category(recursive)/brand/price/inStock/tag, sort, pagination, Redis 60s), `GET /products/:slug` (variants + tiers; strips `wholesale_price`), `GET /categories/tree` (Redis 300s). |
| `routes/checkout.ts` | `POST /cart/validate` (priced preview), `POST /checkout/process` (gate by `ENABLED_PAYMENT_METHODS`; one transaction: price with locks → insert order + items → decrement stock → commit → clear `catalog:*` cache; guest allowed, JWT optional), `POST /payments/webhook` (HMAC-SHA256 of body vs `x-signature`, marks order PAID/FAILED, idempotent on UNPAID). `paymentInstructions()` is the gateway adapter seam. |
| `routes/admin.ts` | `onRequest` hook: JWT + role in SUPER_ADMIN/ADMIN/WAREHOUSE. WAREHOUSE blocked from product create. `POST /admin/products` (with categories, variants, tiers), `PUT /admin/products/bulk`, `GET /admin/orders`, `PATCH /admin/orders/:id/status`, `GET /admin/analytics/summary` (30d, Redis 30s). |

Database (`migrations/001_init.sql`): users, categories (self-ref tree), brands, products, product_categories, product_variants, price_tiers, orders, order_items, themes. Enums: user_role, order_status, payment_status. See `SPEC_NOTES.md` for differences from the original spec.

Order flow: client sends `{productId, variantId?, quantity}` only → server re-prices → order PENDING/UNPAID → COD stays unpaid until delivery; gateways (future) flip to PAID via webhook.

## 4. Storefront (`apps/web/src`)
| File | Purpose |
|---|---|
| `app/layout.tsx` | Fetches category tree (ISR 300s), inline script applies saved theme before paint (no FOUC), wraps `CartProvider`, `Header`, `CartDrawer`. |
| `app/globals.css`, `tailwind.config.ts` | Design tokens as CSS variables (`--bg --fg --muted --card --line --brand`), themes via `data-theme` = light / dark / oled. |
| `app/page.tsx` | Home: hero + 8 newest products. |
| `app/products/page.tsx` | Listing; filters/sort/pagination live in URL query (`q, category, sort, inStock, page`). |
| `app/products/[slug]/page.tsx` | PDP: gallery, JSON-LD Product, `BuyPanel`. |
| `app/checkout/page.tsx` | Client form → `POST /checkout/process` with COD; shows order number. |
| `components/CartProvider.tsx` | Cart state in React context + `localStorage` (`cart` key). Display prices only; server re-prices. |
| `components/CartDrawer.tsx` | Slide-out cart, free-shipping bar (threshold 5000 mirrors API constant). |
| `components/Header.tsx` | Mega menu, search form, theme toggle, cart button. |
| `components/BuyPanel.tsx` | Variant picker, qty, tier-price preview, low-stock note, add to cart. |
| `components/ProductCard.tsx` | Grid card with discount badge. |
| `lib/api.ts` | `api()` fetch wrapper (GET → ISR revalidate, others no-store), shared types, `pkr()` formatter. |

## 4b. Branding + theme packs
- DB `site_settings(key,value jsonb)`; row `branding` = {name, tagline, logoUrl, brandColor, brandColorDark, radius, font(system|serif|rounded|mono), defaultTheme, announcement, pack}. API `routes/settings.ts` (zod schema, Redis cache 60s, public `GET /settings`); `PUT /admin/settings` in `routes/admin.ts`.
- Web: `app/layout.tsx` -> `themes/index.ts applyPack()` merges the active pack's tokens over saved branding -> `lib/branding.ts brandingCss()` emits `html:root{--brand,--radius,--font}` + dark/oled brand override (specificity beats globals.css) -> `Decor` renders pack particles/corners (CSS-only, deterministic, hidden for reduced-motion). Tailwind `rounded*` use `--radius`.
- Add an occasion: new `themes/packs/<id>.ts` (type `Pack` in `themes/types.ts`), register in `themes/index.ts`, add to `PACKS` list in `apps/admin/src/app/settings/page.tsx`.
- Storefront caches settings 30s (`revalidate`), so changes appear within ~30s.

## 4c. Admin (`apps/admin/src`)
`components/Shell.tsx` (auth gate by sessionStorage token, sidebar), `lib/api.ts` (fetch with bearer, 401 -> /login), pages: `login`, `/` dashboard, `products` (+`/new`), `orders`, `settings`. Staff-only; WAREHOUSE cannot create products or change settings.

## 4d. Brand, tokens, logo pipeline
Design tokens live in `apps/{web,admin}/src/app/globals.css` (identical core). `lib/branding.ts brandingCss()` overrides `--brand/--on-brand/--accent/--radius/--font` from DB branding (`accentColor`, `logoUrlDark` included). Logos: `components/Header.tsx <Logo>` renders light + dark `<img>`; CSS shows the right one per `data-theme`. Assets built by `scripts/build-brand.py` from `brand-source/logo.jpg`.

## 4e. Storefront pages (professional pass)
`/products` (server): filters live in the URL, category tree from `/categories/tree`. `/products/[slug]`: `Gallery` (client), `BuyPanel` (client, tier price preview mirrors `lib/pricing.ts` min-rule), `Breadcrumbs` (+JSON-LD). `/checkout` (client): posts `/cart/validate` for authoritative totals, then `/checkout/process` (COD only). `app/ph/[slug]/route.ts`: SVG placeholder art for products without photos. States: `not-found.tsx`, `loading.tsx`, `error.tsx`.

## 4f. Shopper tools, mascot, motion (batches 3-4)
`components/Shopper.tsx` (context: wishlist, compare <=4, recently viewed <=8, quick view; localStorage keys `wishlist compare recent`), `CardActions` (heart/compare/quick view on cards), `QuickView`, `CompareTray`, `RecentlyViewed` (+`LiteCard`, `RecordView`), `DeliveryEstimate`, `Gallery` (lightbox), pages `/wishlist` `/compare`; API `GET /products/:slug/related`. Motion: `lib/motion.ts` (`motionAllowed`, `fireConfetti`, `mascotSay`), `Motion.tsx` (ScrollProgress, Reveal, Tilt), `Mascot.tsx`, `Confetti.tsx`, `Logo3D.tsx`; visitor override `data-motion-pref` + `localStorage motion-pref`; site setting `data-motion`. CSS for all of it is in `globals.css` (custom classes in `@layer components`, reduced-motion scoped with `html:not([data-motion-pref="on"])`).

## 4g. Accounts and engagement (batch 5)
Auth for customers uses httpOnly cookies set by Next route handlers (`ax_at` 15 min, `ax_rt` 30 days). `middleware.ts` refreshes `ax_at` from `ax_rt` and redirects signed-out users from `/account*`. Browser code never holds the token: signed-in/mutating calls go through `/api/proxy/*` (allow-list in `app/api/proxy/[...path]/route.ts`; add a path there to expose a new API route to the browser). Server components call `apiAuthed()` (`lib/session.ts`). API: `routes/account.ts` (profile, addresses, orders, loyalty, guest track), `routes/engagement.ts` (reviews, helpful, newsletter, stock alerts), moderation in `routes/admin.ts`. Reviews are PENDING until an admin approves; `verified` = reviewer has a non-canceled order with the product. Loyalty is computed from DELIVERED orders (constants in `account.ts`). Rate limiting is an in-memory map (`lib/auth.ts limited()`): replace with Redis when running more than one API process.

## 4h. Section pages, theme options, footer/header builders (batch 6)
Pages are JSON templates, not code. API: `lib/sections.ts` is the ONE definition of every section type (fields, blocks, defaults, sanitizer; add a type here, then add a renderer in `apps/web/src/components/sections/index.tsx`, the admin editor needs no change because it reads `/admin/section-schemas`). Routes in `routes/templates.ts`: public `GET /templates?key=` (published only) and `/templates/preview?key&token` (signed 10-minute token from `/admin/templates/preview-token`); admin CRUD on drafts, `publish`, `rollback` (last 30 versions kept in `template_versions`), `section-presets`. Keys: `home` or `page:<slug>` (custom pages render at `/p/<slug>`; middleware turns missing ones into a real 404). Tables: migration `006_page_templates.sql`. Absent field = default, cleared string stays empty (so editors can blank text). Admin editor: `apps/admin/src/app/pages/edit` (HTML5 drag and drop, add/duplicate/hide/delete, per-section device preview, preview in storefront).
Theme options live in `site_settings.branding` (heading font, button/card/badge style, layout width boxed/wide/full, rotating announcements, header CTA, social links, 7 colour schemes and 5 type pairings as one-click presets in admin settings) and `site_settings.footer` (columns, links, newsletter/perks/payments toggles). `getSite()` in `apps/web/src/lib/api.ts` merges defaults so older cached settings never crash the page. Admin settings page: use functional `setB(prev => ...)` for every update (several quick updates otherwise overwrite each other).

## 4i. Icon set and interaction effects (batch 7)
`components/icons/set.tsx`: extended duotone icons (kitchen tools, care, safety, dietary, eco, difficulty) plus `ICON_TAGS`, the tag-to-icon map: give a product the tag `dishwasher-safe`, `vegan`, `bpa-free`, ... and `components/TagIcons.tsx` shows the icon on its card and product page (tooltip on hover/focus). New tag = one row in `ICON_TAGS`. `components/Effects.tsx` (mounted in `layout.tsx`): button ripple, fly-to-bag (fired by `CartProvider.add` through `flyToCart()` in `lib/motion.ts`, ends with a bag bounce on `[data-bag]`), back-to-top progress ring, cookie notice, newsletter popup (30 s or exit intent, once per 14 days, localStorage `nl-popup`). All are switches in `branding.effects` (admin Settings > Shopper experience) and every animation obeys `motionAllowed()`. `branding.searchHints` rotates the header search placeholder. Gotcha: the API is started without watch, so restart it after changing zod schemas (unknown keys are silently stripped).

## 4j. Coupons, gift options, cart extras (batch 8B)
Pricing stays server-side in `lib/pricing.ts`: order is subtotal, then coupon discount (`lib/coupons.ts`), then delivery (free over the threshold on the discounted amount, or by a free-delivery coupon), then gift wrap. `/cart/validate` takes `couponCode` + `giftWrap` and never throws on a bad code (returns `couponError`); `/checkout/process` throws. Storefront cart state beyond lines is in `CartProvider` (`extras`: coupon, note, gift wrap/message; `saved`: save-for-later), all in localStorage. `components/CartExtras.tsx` holds the shared pieces (pricing hook, `PromoField`, `GiftOptions`, `Upsells`) used by the drawer and checkout.

## 4k. Product page media and rich content (batch 8C)
One product edit path: `routes/productsAdmin.ts`. Rich content lives in `products.metafields` under fixed keys (`videoUrl`, `spinImages`, `sizeGuide`, `specs`, `care`, `material`, `materialNote`); other keys in metafields are preserved on save. Colour swatches come from variant attributes `color` + `colorHex`; `product_variants.image_index` is the photo shown when that variant is picked (Gallery listens for the `pdp-image` window event). `components/PdpExtras.tsx` holds the video player, 360 viewer, model-viewer wrapper (npm `@google/model-viewer`, imported only when the 3D tab opens), size guide + finder, specs/care, live viewers and Q&A. Card hover video uses `metafields.videoUrl` (direct files only) via `components/HoverVideo.tsx`.

## 4l. Visual effects engine (batch 9A)
All looks are data: `branding.visuals` -> `layout.tsx` sets `data-bg / data-header / data-imghover / data-sound` on `<html>` (CSS in the batch-9A block of `globals.css` does the rest), mounts `VisualsHost` (cursor, page transition, splash, sounds) and picks the particle preset (`themes/presets.ts`) unless the active pack defines its own. To add a background or particle look: add the enum value in `routes/settings.ts`, `lib/api.ts` (`Visuals`), the admin `Visual effects` select, then the CSS / preset. `ScrollProgress` also toggles `html[data-scrolled]` (used by the layered header). The page transition takes over same-origin link clicks with `router.push`; it is skipped when motion is not allowed.

## 4m. Hero styles, doodles, 3D (batch 9B)
Hero variants are fields in the `hero` section (`lib/sections.ts`); the server `Hero` in `components/sections/index.tsx` picks the layout and uses client pieces from `HeroFx.tsx` only where interaction is needed (kinetic, parallax, compare slider, mascot story, magnetic button, particles). `Scene3D.tsx` imports three.js on mount, builds primitives (no model files), pauses off-screen and when motion is off, and writes `data-rendered` (painted sample pixels of the first frame) for health checks. Logo effects: `Visuals.tsx` (`LogoSplash`, sparkles), `Header.tsx` (`logo-morph`, `header-peek`), `Gallery.tsx` (watermark). Card effects: `CardFx.tsx` (`CardGlow`, `PriceTag`), ribbon for tag `recommended` in `ProductCard.tsx`. Note: hidden browser tabs do not run requestAnimationFrame, so rAF-driven effects (scroll attributes, 3D loop) only update in a visible tab.

## 4n. Content: recipes, blog, bundles, guides (batch 9C)
Tables in migration 010. `routes/content.ts` has the public routes and `contentAdminRoutes` (registered under `/admin`). A recipe stores ingredients as JSON (`qty, unit, name, note, productSlug, pantry, nutrition`) and steps (`text, timerMinutes`); saving re-syncs `recipe_products` so products know their recipes (`recipe_count` on cards, `/products/:slug/recipes`). Storefront: `lib/content.ts` (types, fetchers, `fmtQty`, blog markup parser), `RecipeView.tsx` (all recipe interactivity), `RecipeBits.tsx` (cards, badges), `RecipeFinder.tsx`, `lib/shoppingList.ts` (localStorage list shared by recipes and `/planner`), `Quiz.tsx` (options come from live categories/tags), `lib/kitchenData.ts` (editable reference tables for the guides). Proxy allow-list gained read access to recipes, products by slug, `kitchen/recipes` and `contact`.

## 4o. Several shops from one codebase (subdomains)
`stores.json` lists the shops (slug, name, subdomain, database, apiPort, webPort, adminPort). Each shop = its own Postgres database + API process + shop build/process; settings/theme/admin users are copied at creation (`apps/api/scripts/new-store.ts`), then edited per shop. The shop and admin bake `NEXT_PUBLIC_API_URL` at build time, so each shop has its own build folder (`NEXT_DIST_DIR`). One admin (`apps/admin`) manages all: `public/stores.json` (list), Store dropdown (`lib/api.ts` `apiBase()`), and "Settings changes apply to this store / all stores" (replicates the three settings PUTs). `scripts/store-links.ts` keeps the "Our stores" footer column and header links in sync. Catalogue importers take the target from `DATABASE_URL` (`import-wp.ts` for WordPress custom-product sites, `import-store.ts` Shopify, `import-woo.ts`, `import-product.ts`). The electronics shop runs from its own copy of the storefront, `apps/web-electronics` (so its design can differ with no effect on `apps/web`); other new stores can use `apps/web` as is or get their own copy the same way. Gaps: not under the watchdog; Redis keys not store-specific; no per-store domain routing yet (reverse proxy host -> port is a hosting step).
Books shop (`books.averixa.pk`, fork `web-books` :3006, API :4006, DB `shop_books`, `footerOnly` + `noHeaderLinks` in the footer list only (a `standalone` flag also exists)): imported from the owner's Shopify CSV by `apps/api/scripts/import-books.ts`, look/home by `set-books-brand.ts`. Adding a shop to the live server without rebuilding the others: `update.ps1 -Apps <fork> -UploadOnly`, `new-store.ts` on the server (env `WEB_PORT/API_PORT/ADMIN_PORT`), `deploy/generate.mjs --stores <all>`, copy the new env/Caddyfile/hosts, build the fork, `pm2 start deploy/out/ecosystem.config.cjs --only api-<slug>,web-<slug>`.
Forks (own storefront copy, so the main shop is untouched): `web-electronics` (:3002), `web-mobiles` (:3003, RCM import, indigo look), `web-autoparts` (:3004, Autoaxis import, graphite + orange look, vehicle finder bar `VehicleBar.tsx` fed by `public/vehicles.json`). Each fork's `data-card="catalog"` CSS must use `html[data-theme="dark"][data-card="catalog"]` (both attributes sit on `<html>`; fixed in autoparts, still wrong in mobiles/electronics). `inLinks:false` in stores.json (and its copy `apps/admin/public/stores.json`) keeps a shop out of every header/footer until the owner opens it; run `scripts/store-links.ts` after changing it (open now: main, electronics, autoparts). `scripts/shop-watchdog.ps1` keeps every API and every shop with a `.next/BUILD_ID` running. Autoparts scripts: `crawl-autoaxis.ts` -> `import-autoaxis.ts` -> `build-autoparts-logo.ts`, `make-autoparts-hero.ts`, `set-autoparts-brand.ts`, `make-autoparts-collections.ts` (collection tiles `/cs/apc-<slug>.webp` into `categories.image_url`; home reads the category tree with a 300 s cache, new files in `public/` need a shop restart).

## 5. Known gaps / traps
- Free-shipping threshold and flat fee are duplicated in `lib/pricing.ts` and `CartDrawer.tsx`; move to a settings table when admin exists.
- Cart drawer shows client-side prices; fine because checkout re-prices, but cart validation on open is a TODO.
- Refresh tokens are not revocable yet.
- No rate limiting yet (needed on auth + checkout).
- Nothing has been executed end-to-end yet (see `REMAINING_TASKS.md`).

## Product feed and analytics
- Feed: `apps/api/src/routes/feed.ts`, per shop on its API host: `/api/v1/feed/products.xml` (1 h cache), `/api/v1/feed/image/<path>.jpg`. Env `SHOP_DOMAIN` (default averixa.pk). g:id = product id = Pixel content_ids.
- Analytics: env `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_META_PIXEL_ID` per shop build; events go through `lib/pixel.ts` `px()`.

Admin `/all-orders`: one list of every shop's orders (client-side fan-out to each `/admin/orders`, same token); ignores the Store dropdown.

Admin `/all-products`: same fan-out for products; `BulkPanel`'s `run` prop sends a bulk change to each shop's `/admin/products/bulk-edit`.

Admin phone app / push: `apps/admin/public/{manifest.webmanifest,sw.js}`, `PushButton.tsx` subscribes the device with every shop API (`/api/v1/admin/push/*`, table `admin_push`); `apps/api/src/lib/push.ts` notifies after checkout. Needs the VAPID pair in `secrets.env` and the API env.
