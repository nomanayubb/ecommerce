# Remaining tasks

_Last updated: 2026-11-07. Update after every task (see `.claude/rules/workflow.md`)._

## Blockers
- Docker Desktop engine won't start (WSL VM stuck) -> worked around with embedded Postgres. Optional later: fix Docker or install Redis (Memurai) for caching.
- **EasyPaisa / JazzCash**: API access not available yet -> adapters deferred. Plug into `paymentInstructions()` in `apps/api/src/routes/checkout.ts`, add method to `ENABLED_PAYMENT_METHODS`.

## Design backlog (user request 2026-10-08)
- (done 2026-10-08) AVERIXA black/gold theme + professional storefront: home, product list (filter sidebar), product page (gallery, tiers, sticky mobile bar), bag drawer, checkout, 404/loading/error. User decided the logo is fine as is (no further optimizing, no AI-logo pod run). Still to do: light/OLED visual check, tablet widths, admin inner pages polish, delete unused v1 logo assets (`brand/`, `apps/*/public/logo-*.webp`), real product photos (currently on-brand SVG placeholders at `/ph/<slug>`).
- "100 beauty elements": grow `themes/` into a library of parametric elements (particles, corner art, dividers, badges, hover effects, backgrounds, cursor effects, banners, countdown ribbons...) grouped by occasion pack. Done so far: particles, corners, hero gradient (see `themes/types.ts`) and 5 packs.
- Admin: logo upload (DAM) instead of URL; pack list should come from one source (currently duplicated in admin settings page).
- Admin UI polish (currently functional/plain).

## Feature backlogs (user lists, 2026-10-08): read only the one you are working on
- `docs/FEATURES_VISUAL_100.md` (visual/product/cart/search/account/trust/technical), `docs/FEATURES_THEME_100.md` (section library + theme settings), `docs/FEATURES_KITCHEN_130.md` (kitchen, icons, mascot, 3D, brand magic; open question: is the store kitchen-focused?).
- ALL must follow `docs/DESIGN_SYSTEM_RULES.md` (one coherent system aligned with the logo; palette table there). Batching (user approved this order 2026-10-08): (1) premium-feel visuals + shared icon set + motion setting [DONE], (2) make every brand value swappable from settings [DONE, see NEW_PROJECT_GUIDE for what remains], (3) product experience [DONE], (4) mascot/3D [DONE as a 2D logo-style character + CSS-3D logo; richer 3D optional], (5) account/engagement [DONE: login, account, orders, addresses, loyalty, reviews, tracking, newsletter; email-dependent parts need a provider], (6) section/theme editor + remaining theme-list items [DONE: JSON section templates, 16 section types, drag/drop editor, presets, versions, preview, theme options, footer/header builders; left from the theme list: video hero, blog, custom-code section, transparent header, predictive search, currency/language selectors, popup newsletter, about/team/contact/locator pages, hierarchy for collection/blog templates] ; (7a) icon set + effects DONE 2026-10-09; (7b) recipe/ingredient/3D-scene parts of the kitchen list wait for the kitchen-store answer; NEXT is (7b), (7) kitchen vertical (needs the user to confirm the store is kitchen-focused), (2) product experience, (3) mascot/3D, (4) account/engagement (needs backend), (5) section/theme editor.

## Open (2026-10-27)
- LIVE since 2026-11-02 (VPS 76.13.209.242, Cloudflare, averixa.pk + 4 shop subdomains + admin). Tools: `deploy/update.ps1` (code, ~1-3 min), `deploy/push-css.ps1` (live-fx.css / card-fx.css, ~7 s). Still to do:
  - Cloudflare Cache Rule (user login needed; steps in chat/CHANGELOG): until then pages are not cached at the edge.
  - Phones cannot open the apex `averixa.pk` (subdomains work): need the exact error text + carrier; suspected mobile-DNS cache.
  - Change the admin password (still the PC one); set `trustProxy` in the API; install the daily backup (`bash /srv/shop/app/deploy/backup.sh --install`); add an uptime alert; email provider.
  - Speed plan not started: image variants/long cache (home has ~224 images on mobile), pm2 cluster, Postgres index review, load test.
  - Attire product photo panel shows light grey bands on phones (fork gallery bg `#f7f7f7` + `object-contain`).
  - Facebook: domain-verification tag is live on averixa.pk (2026-11-05); the user must click Verify. Pixel code is built into all five shops but OFF: needs the owner's real Pixel ID (`NEXT_PUBLIC_META_PIXEL_ID` in each `apps/<shop>/.env.production` on the server, then rebuild), then check events in Events Manager > Test Events. Catalogue feed still open.
  - Google: DONE (Domain property verified, 5 sitemaps Success). Owner submits `https://averixa.pk/sitemap-all.xml` once; new shops then need no separate submit. SEO text now exists for every product of all five shops.
  - The PC watchdog + logon tasks are DISABLED (2026-11-06); local servers are for development only, the PC database is older than the live one.
- Attire winter collection (2026-10-31): check the stock (20 each is a placeholder; price is 3,300 for all, set by the owner); if the shop is rebuilt with `set-attire-brand.ts` the winter banner/row on the home page must be re-added by running `import-bonanza-winter.ts` again.
- AVERIXA Books (books.averixa.pk, clone of barkatbooks.com, 1,535 books): LIVE since 2026-11-10. Open: test checkout/COD order and admin store switch, owner's real logo (now a text wordmark), Archivo font not available in the theme, compare design on a phone, decide the old Shopify site's SEO/redirects.
- Dry Fruits store (`shop_dryfruits`): needs the owner's product source; then start its API (:4002) and build/start its shop (:3008). Electronics, Mobiles and Auto Parts run on the VPS.
- Auto Parts (:3004): only 2,202 priced in-stock parts are public on autoaxis.pk (about 80% of its ~80,000 pages show price 0); owner says 1-5 lakh products exist: needs a dealer export (CSV/Excel) for a bulk importer + 100k-product indexes. Not yet checked on screen: product page, vehicle finder flow, desktop width. Collection tile photos are hand-picked in `PICKS` of `make-autoparts-collections.ts` (a few sub-menus, e.g. Wiper Blades, Sunshades, Seat Covers, have no clean photo yet).
- Dark-card selector bug (`[data-theme] [data-card]` on separate elements) still in web-mobiles and web-electronics (default theme is light, so unseen).
- Go-live: public domain + hosting (Hostinger VPS or Railway discussed), host -> port routing for the subdomains, per-store Redis, set `domain` in `stores.json` then `npx tsx scripts/store-links.ts`.
- Facebook/Meta: catalogue feed + Pixel (needs Pixel ID and the public domain) and Meta product tags: owner said not to touch site code yet. SEO text exists only for electronics products (`metafields.seoTitle/seoDescription`); a script for all other products is still to do.
- Natural Hair Wellness 5 (sudtana.com, USD) skipped by the owner; NHW 7 (store.edenroc.biz) blocks automated requests, not fetched. Honey > Black Forest Honey is empty (needs a product link).
- Untested: admin "All stores" settings save and the Store dropdown by a real login.

## Needs a decision/keys from the user
- **Email provider** (Resend / Brevo / SMTP): unlocks password reset, magic-link login, order confirmation emails, back-in-stock emails (requests are already stored), newsletter welcome, abandoned-cart reminders, low-stock alerts.
- **Social login**: Google/Apple/Facebook OAuth client credentials.
- **File storage** (S3/R2/local): photo/video reviews, product image upload, logo upload.
- Is AVERIXA a kitchen store? (kitchen list assumes so).

## Next up (in order)
1. (done 2026-10-08) DB running, API + web tested. Still untested: register/login flow by customer, wholesale pricing, webhook, browser UI (cart drawer, checkout form, theme toggle) — verify in a browser.
2. Add rate limiting on auth + checkout.
3. Seed script: add sample brands, products, variants, price tiers, images so the storefront isn't empty.
4. Admin panel extras: product edit page (variants, tiers, images), category tree manager, customers, RBAC UI.
5. Typesense: index sync worker + switch `GET /products` to it (keep Postgres fallback).
6. Storefront gaps: brand filter + search dropdown, quick view, compare, wishlist, search dropdown, account/orders pages, order tracking, 4-level mega menu, announcement bar, currency switcher, PWA.
7. Mascot component (spec section 4A) — wire to cart events.
8. Checkout: guest account creation, coupon engine, multi-address (B2B).
9. Admin: theme engine/Monaco editor (spec §5, sandbox the compile step), RBAC UI, audit log, webhooks, courier APIs (TCS/Leopard).
10. Security/ops: rate limiting, refresh-token revocation, audit trail table, backups, CI.

## Done
- Monorepo scaffold, docker-compose, DB schema + migration runner (fixed spec bugs).
- API: auth, catalog, cart validate, checkout (stock locking), basic admin, payment-method gate.
- Web: layout/theme toggle/mega menu, product list, PDP, cart drawer, COD checkout.
- Project docs + rules (this set of files).
- Sample seed data (12 products, 3-level categories, brands, variants, tiers).
- Admin panel v1 (`apps/admin`), settings/branding API, theme-pack system.

## Spec feature coverage (of 100)
Roughly 15 partially done (see CHANGELOG). Full spec is the user's original PRD; summary of deviations is in `docs/SPEC_NOTES.md`.

- (done 2026-10-08, batch 2) Theme swappable via settings; remaining swappability gaps are listed in `docs/NEW_PROJECT_GUIDE.md`.

## Google indexing (2026-12-17)
- [x] Head-tags / canonical / robots and city search fixes deployed to the six shops (2026-12-17).
- [ ] Real product descriptions; Google Merchant Center product feed.
- [ ] After deploy, check 'Soft 404' and 'Blocked by robots.txt' examples in Search Console.

- [ ] Commit the rest of apps/web-attire (package.json, tsconfig, tailwind, postcss, public/) so a clean copy can build it.

## Analytics and catalogues (2026-12-30)
- [ ] Owner: GA4 Measurement ID (G-...) and Meta Pixel ID; then set NEXT_PUBLIC_GA_ID / NEXT_PUBLIC_META_PIXEL_ID, deploy the six shops and restart the APIs (feed).
- [ ] Owner: create Commerce Manager catalogue / Merchant Center account and add the feed URL (scheduled fetch).
- [ ] Review the feed for restricted items that are not in a medicine category; check return policy and contact pages.

## Meta (2026-12-30)
- [x] Pixel ID 1828453945064697 and product feed live on the six shops.
- [ ] Owner: confirm events in Events Manager > Test events; add each shop's feed URL in Commerce Manager.
- [ ] Privacy policy line about the Meta Pixel (needed before turning on advanced matching).

- [ ] Conversions API: owner puts META_CAPI_TOKEN into /srv/shop/secrets.env; then deploy and add it to the server's ecosystem.config.cjs.

- [ ] Test order to confirm Purchase arrives from Browser and Server, once (Events Manager).
- [ ] TCS session: add TCS_SERVICE_URL / TCS_SERVICE_KEY to deploy/generate.mjs.

- [ ] Deploy admin and check the All stores orders page.

- [ ] Owner: open admin > All stores orders and confirm.
- [ ] Updates without visible downtime: Caddy holds requests during a restart (`lb_try_duration`), keep the previous build's static files; later two instances per app with `pm2 reload`.

- [ ] Same dev `.env.local` files are on the server for the shops (web, web-attire, web-electronics, web-mobiles, web-autoparts): harmless while ports match, remove them at the next shop build.
