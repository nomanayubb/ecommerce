"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { chooseStore, getScope, getStore, getStores, getToken, setScope, setStores, setToken, type StoreInfo } from "@/lib/api";
import { BrandLogo, useBrand } from "@/lib/brand";
import { PushButton } from "@/components/PushButton";
import { TabBar } from "@/components/TabBar";
import { useCardTables } from "@/components/useCardTables";

const NAV: { heading?: string; items: { href: string; label: string }[] }[] = [
  { items: [{ href: "/", label: "Home" }, { href: "/orders", label: "Orders" }, { href: "/ship-by-tcs", label: "Ship by TCS" }] },
  { heading: "Products", items: [{ href: "/products", label: "Products" }, { href: "/collections", label: "Collections" }, { href: "/coupons", label: "Discounts" }, { href: "/bundles", label: "Bundles" }] },
  { heading: "Customers", items: [{ href: "/reviews", label: "Reviews" }, { href: "/questions", label: "Questions" }, { href: "/messages", label: "Messages" }] },
  { heading: "Online store", items: [{ href: "/pages", label: "Pages" }, { href: "/navigation", label: "Navigation" }, { href: "/posts", label: "Blog posts" }, { href: "/recipes", label: "Recipes" }, { href: "/settings", label: "Brand & settings" }] },
  { heading: "Integrations", items: [{ href: "/tcs", label: "TCS" }, { href: "/apiconfiguration", label: "API Configuration" }] },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const brand = useBrand();
  const [stores, setList] = useState<StoreInfo[]>([]);
  const [store, setStore] = useState("");
  const [scope, setScopeState] = useState<"this" | "all">("this");
  const [menu, setMenu] = useState(false);   // phones: the side bar is a menu that opens and closes
  useEffect(() => { setMenu(false); }, [path]);
  const main = useRef<HTMLElement>(null);
  useCardTables(main, `${ready}:${path}`);

  // The shops this admin can manage (public/stores.json); the chosen one decides which shop's data every page shows.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("from") === "push") setScope("all");   // opened by tapping an order notification
    setList(getStores()); setStore(getStore()?.slug ?? getStores()[0]?.slug ?? ""); setScopeState(getScope());
    fetch("/stores.json", { cache: "no-store" }).then((r) => r.json()).then((l: StoreInfo[]) => {
      if (!Array.isArray(l) || !l.length) return;
      setStores(l); setList(l);
      const cur = getStore()?.slug ?? l[0].slug; chooseStore(cur); setStore(cur);
      if (!getStore() || getStore()!.api !== l.find((x) => x.slug === cur)!.api) window.location.reload();
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (path === "/login") return setReady(true);
    if (!getToken()) router.replace("/login");
    else setReady(true);
  }, [path, router]);

  // "All stores" in the side bar also means: Orders and Products list every shop's.
  useEffect(() => {
    if (!ready) return;
    if (scope === "all" && path === "/orders") router.replace("/all-orders");
    if (scope === "this" && path === "/all-orders") router.replace("/orders");
    if (scope === "all" && path === "/products") router.replace("/all-products");
    if (scope === "this" && path === "/all-products") router.replace("/products");
    if (scope === "all" && path === "/collections") router.replace("/all-collections");
    if (scope === "this" && path === "/all-collections") router.replace("/collections");
  }, [ready, scope, path, router]);

  // The box under "Settings changes apply to": All stores, or one shop (which is then the shop every page shows and every change is saved in).
  function pickTarget(v: string) {
    if (v === "all") { setScope("all"); setScopeState("all"); return; }
    setScope("this"); chooseStore(v);
    // stay on the same kind of page; an editor of one item goes back to its list (that item does not exist in the other shop)
    window.location.href = path.startsWith("/all-") ? `/${path.slice(5)}` : path === "/" ? "/" : `/${path.split("/")[1]}`;
  }

  if (path === "/login") return <>{children}</>;
  if (!ready) return null;

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-line bg-card px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:hidden">
        <BrandLogo brand={brand} className="h-6" />
        {stores.length > 1 && (
          <select aria-label="Store" value={scope === "all" ? "all" : store} onChange={(e) => pickTarget(e.target.value)} className="min-w-0 max-w-[60%] rounded-full border border-accent bg-card px-3 py-2 text-base text-accent">
            <option value="all">All stores</option>
            {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
        )}
      </header>
      <aside className={`${menu ? "block" : "hidden"} fixed inset-0 z-30 overflow-y-auto border-line bg-card p-4 pb-28 pt-20 md:static md:z-auto md:block md:w-56 md:shrink-0 md:overflow-visible md:border-r md:p-4`}>
        <div className="mb-6 hidden md:block"><BrandLogo brand={brand} className="h-7" /><p className="mt-2 text-[0.65rem] font-semibold uppercase tracking-[0.3em] text-accent">Admin</p>
          {stores.length > 1 && (
            <label className="mt-3 block text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-muted">Store
              <select value={store} onChange={(e) => { chooseStore(e.target.value); window.location.href = "/"; }} className="mt-1 w-full rounded border border-line bg-card px-2 py-1.5 text-sm normal-case tracking-normal text-fg">
                {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
              </select>
            </label>
          )}
          {stores.length > 1 && (
            <label className="mt-3 block text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-muted">Settings changes apply to
              <select value={scope === "all" ? "all" : store} onChange={(e) => pickTarget(e.target.value)} className={`mt-1 w-full rounded border bg-card px-2 py-1.5 text-sm normal-case tracking-normal ${scope === "all" ? "border-accent text-accent" : "border-line text-fg"}`}>
                <option value="all">All stores</option>
                {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <nav className="space-y-5 text-sm">
          {NAV.map((g, gi) => (
            <div key={gi} className="space-y-1">
              {g.heading && <p className="px-3 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-muted">{g.heading}</p>}
              {g.items.map((n) => {
                const href = scope === "all" && ["/orders", "/products", "/collections"].includes(n.href) ? `/all-${n.href.slice(1)}` : n.href;
                return (
                  <Link
                    key={n.href}
                    href={href}
                    className={`block rounded px-3 py-2 ${(href === "/" ? path === "/" : path.startsWith(href)) ? "bg-brand/15 font-medium text-brand" : "hover:bg-line/50"}`}
                  >
                    {n.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <PushButton />
        <button
          className="mt-8 text-sm text-muted"
          onClick={() => { setToken(null); router.replace("/login"); }}
        >
          Sign out
        </button>
      </aside>
      <main ref={main} className="min-w-0 flex-1 overflow-x-auto p-3 pb-28 md:p-6">{children}</main>
      <TabBar path={path} all={scope === "all"} menu={menu} onMore={() => setMenu(!menu)} />
    </div>
  );
}
