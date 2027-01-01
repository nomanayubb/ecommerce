"use client";

import { useEffect, useState } from "react";
import { chooseStore, getStores, getToken, type AdminProduct, type StoreInfo } from "@/lib/api";
import { BulkPanel } from "@/components/BulkPanel";
import { ProductThumb } from "@/components/ProductThumb";

// Products of every shop. Each shop has its own database and API: the page asks each of them, and every change is sent back to the shop the product belongs to.
const PAGE = 100;   // the API returns this many products per page and per shop

type Row = AdminProduct & { store: StoreInfo };
type Edit = { sellingPrice?: number; stockQuantity?: number; status?: AdminProduct["status"] };
const keyOf = (r: Row) => `${r.store.slug}:${r.id}`;

async function call<T>(store: StoreInfo, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${store.api}${path}`, { ...init, cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${getToken()}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export default function AllProducts() {
  const [stores, setStoreList] = useState<StoreInfo[]>([]);
  const [shop, setShop] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState(1);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    // Read the list from the file itself, so a shop added a minute ago is already here.
    fetch("/stores.json", { cache: "no-store" }).then((r) => r.json()).then(setStoreList).catch(() => setStoreList(getStores()));
  }, []);

  const targets = shop ? stores.filter((s) => s.slug === shop) : stores;

  async function load() {
    if (!stores.length) return;
    setBusy(true);
    const failed: string[] = [], got: Record<string, Row[]> = {}, n: Record<string, number> = {};
    const search = encodeURIComponent(applied);
    await Promise.all(targets.map(async (s) => {
      try {
        const [list, c] = await Promise.all([call<AdminProduct[]>(s, `/admin/products?q=${search}&page=${page}`), call<{ total: number }>(s, `/admin/products/count?q=${search}`)]);
        got[s.slug] = list.map((p) => ({ ...p, store: s }));
        n[s.slug] = c.total;
      } catch (e) { failed.push(`${s.name} (${e instanceof Error ? e.message : "failed"})`); }
    }));
    setRows(targets.flatMap((s) => got[s.slug] ?? []));
    setCounts(n); setBusy(false);
    setMsg(failed.length ? `Could not read: ${failed.join(", ")}` : "");
  }
  useEffect(() => { load(); }, [stores, shop, applied, page]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, ...Object.values(counts).map((c) => Math.ceil(c / PAGE)));
  const reset = () => { setSel([]); setEdits({}); setPage(1); };
  const edit = (key: string, patch: Edit) => setEdits((e) => ({ ...e, [key]: { ...e[key], ...patch } }));
  const dirty = Object.keys(edits).length;

  async function save() {
    const failed: string[] = [];
    for (const s of targets) {
      const updates = Object.entries(edits).filter(([k]) => k.startsWith(`${s.slug}:`)).map(([k, e]) => ({ id: k.slice(s.slug.length + 1), ...e }));
      if (!updates.length) continue;
      try { await call(s, "/admin/products/bulk", { method: "PUT", body: JSON.stringify({ updates }) }); }
      catch (e) { failed.push(`${s.name} (${e instanceof Error ? e.message : "failed"})`); }
    }
    if (!failed.length) setEdits({});
    await load();
    setMsg(failed.length ? `Not saved in: ${failed.join(", ")}` : "Saved");
  }

  // The bulk panel's change, sent to each shop. With products ticked, a shop that has none of them is left alone.
  async function applyBulk(body: Record<string, unknown>) {
    let changed = 0;
    const failed: string[] = [];
    for (const s of targets.filter((t) => t.slug in counts)) {
      const ids = sel.filter((k) => k.startsWith(`${s.slug}:`)).map((k) => k.slice(s.slug.length + 1));
      if (sel.length && !ids.length) continue;
      if (!sel.length && !counts[s.slug]) continue;
      try {
        const r = await call<{ changed: number }>(s, "/admin/products/bulk-edit", { method: "POST", body: JSON.stringify(sel.length ? { ...body, productIds: ids } : body) });
        changed += r.changed;
      } catch (e) { failed.push(`${s.name} (${e instanceof Error ? e.message : "failed"})`); }
    }
    if (failed.length) throw new Error(`${changed} products updated. NOT changed in: ${failed.join(", ")}`);
    return { changed };
  }

  const openProduct = (p: Row) => { chooseStore(p.store.slug); window.location.href = `/products/edit?id=${p.id}`; };
  const where = shop ? `in ${targets[0]?.name ?? shop}` : "in ALL stores";
  const cell = "border-b border-line px-2 py-2";
  const input = "w-24 rounded border border-line bg-card px-2 py-1";
  const field = "rounded border border-line bg-card px-3 py-1.5 text-sm";
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">All stores products</h1>
        <select aria-label="Store" value={shop} onChange={(e) => { reset(); setShop(e.target.value); }} className={field}>
          <option value="">All stores</option>
          {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
        </select>
        <form onSubmit={(e) => { e.preventDefault(); reset(); setApplied(q.trim()); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title or SKU" className={field} />
        </form>
        <button disabled={!dirty} onClick={save} className="rounded bg-brand px-4 py-1.5 text-sm text-onbrand disabled:opacity-40">Save {dirty || ""} change{dirty === 1 ? "" : "s"}</button>
      </div>
      {msg && <p className="mb-2 text-sm text-red-500">{msg}</p>}
      <BulkPanel endpoint="" run={applyBulk} selected={sel} total={total} scopeLabel={applied ? `products matching "${applied}" ${where}` : `products ${where}`} extra={applied ? { filterQ: applied } : undefined} onDone={() => { setSel([]); load(); }} />
      <table className="m-products w-full text-left text-sm">
        <thead className="text-muted">
          <tr><th className={cell}><input type="checkbox" aria-label="Select all shown" checked={rows.length > 0 && sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map(keyOf) : [])} /></th><th className={cell}>Store</th><th className={cell}>Photo</th><th className={cell}>Product</th><th className={cell}>SKU</th><th className={cell}>Price</th><th className={cell}>Stock</th><th className={cell}>Status</th></tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const k = keyOf(p), e = edits[k] ?? {};
            return (
              <tr key={k} className={edits[k] ? "bg-brand/5" : ""}>
                <td data-m="pick" className={cell}><input type="checkbox" aria-label={`Select ${p.title}`} checked={sel.includes(k)} onChange={() => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))} /></td>
                <td className={`${cell} text-muted`}>{p.store.name.replace(/^AVERIXA /, "")}</td>
                <td data-m="photo" className={cell}><ProductThumb src={p.images?.[0]} api={p.store.api} /></td>
                {/* the editor works on one shop, so opening a product first switches the side bar to its shop */}
                <td data-m="title" className={cell}><button className="text-left underline-offset-4 hover:underline" onClick={() => openProduct(p)}>{p.title}</button><button className="ml-3 rounded border border-line px-2 py-0.5 text-xs text-accent" onClick={() => openProduct(p)}>Edit</button></td>
                <td className={`${cell} text-muted`}>{p.sku}</td>
                <td className={cell}><input type="number" min={0} className={input} value={e.sellingPrice ?? Number(p.selling_price)} onChange={(ev) => edit(k, { sellingPrice: Number(ev.target.value) })} /></td>
                <td className={cell}><input type="number" min={0} className={input} value={e.stockQuantity ?? p.stock_quantity} onChange={(ev) => edit(k, { stockQuantity: Number(ev.target.value) })} /></td>
                <td className={cell}>
                  <select className={input} value={e.status ?? p.status} onChange={(ev) => edit(k, { status: ev.target.value as AdminProduct["status"] })}>
                    <option>DRAFT</option><option>PUBLISHED</option><option>ARCHIVED</option>
                  </select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {busy && <p className="mt-4 text-muted">Loading...</p>}
      {!busy && rows.length === 0 && <p className="mt-4 text-muted">No products.</p>}
      <div className="mt-4 flex items-center gap-4 text-sm text-muted">
        <button disabled={page <= 1} onClick={() => { setSel([]); setEdits({}); setPage((p) => p - 1); }} className="rounded border border-line px-3 py-1 disabled:opacity-40">← Previous</button>
        <span>Page {page} of {pages} · {total.toLocaleString()} products</span>
        <button disabled={page >= pages} onClick={() => { setSel([]); setEdits({}); setPage((p) => p + 1); }} className="rounded border border-line px-3 py-1 disabled:opacity-40">Next →</button>
      </div>
    </>
  );
}
