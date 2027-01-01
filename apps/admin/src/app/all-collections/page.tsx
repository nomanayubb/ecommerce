"use client";

import { useEffect, useState } from "react";
import { chooseStore, getStores, getToken, type StoreInfo } from "@/lib/api";

// Collections of every shop. A shop's collections live in its own database, so each row is edited or deleted in its shop; "create" can add one to all shops.
interface Row { id: string; name: string; slug: string; is_active: boolean; product_count: number; store: StoreInfo }
const input = "rounded border border-line bg-card px-3 py-2 text-sm";

async function call<T>(store: StoreInfo, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${store.api}${path}`, { ...init, cache: "no-store", headers: { ...(init.body ? { "content-type": "application/json" } : {}), authorization: `Bearer ${getToken()}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export default function AllCollections() {
  const [stores, setStoreList] = useState<StoreInfo[]>([]);
  const [shop, setShop] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => { fetch("/stores.json", { cache: "no-store" }).then((r) => r.json()).then(setStoreList).catch(() => setStoreList(getStores())); }, []);

  async function load() {
    if (!stores.length) return;
    const failed: string[] = [], got: Record<string, Row[]> = {};
    await Promise.all(stores.map(async (s) => {
      try { got[s.slug] = (await call<Omit<Row, "store">[]>(s, "/admin/collections")).map((c) => ({ ...c, store: s })); }
      catch (e) { failed.push(`${s.name} (${e instanceof Error ? e.message : "failed"})`); }
    }));
    setRows(stores.flatMap((s) => got[s.slug] ?? [])); setBusy(false);
    if (failed.length) setMsg(`Could not read: ${failed.join(", ")}`);
  }
  useEffect(() => { load(); }, [stores]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (r: Row) => { chooseStore(r.store.slug); window.location.href = `/collections/edit?id=${r.id}`; };

  async function remove(r: Row) {
    if (!confirm(`Delete the collection "${r.name}" in ${r.store.name}? The products stay in the shop.`)) return;
    setMsg("");
    await call(r.store, `/admin/collections/${r.id}`, { method: "DELETE" }).catch((e) => setMsg(e.message));
    load();
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, name = String(new FormData(form).get("name") ?? "").trim();
    if (!name || !confirm(`Create the collection "${name}" in all ${stores.length} stores?`)) return;
    setMsg("");
    const failed: string[] = [];
    for (const s of stores) {
      try { await call(s, "/admin/collections", { method: "POST", body: JSON.stringify({ name, slug: "", parentId: null }) }); }
      catch (err) { failed.push(`${s.name} (${err instanceof Error ? err.message : "failed"})`); }
    }
    form.reset();
    await load();
    setMsg(failed.length ? `Not created in: ${failed.join(", ")}` : `Created in all ${stores.length} stores.`);
  }

  const shown = shop ? rows.filter((r) => r.store.slug === shop) : rows;
  const cell = "border-b border-line px-2 py-3";
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">All stores collections</h1>
        <select aria-label="Store" value={shop} onChange={(e) => setShop(e.target.value)} className={input}>
          <option value="">All stores</option>
          {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
        </select>
      </div>
      {msg && <p className="mb-3 text-sm text-red-500">{msg}</p>}
      <form onSubmit={create} className="mb-6 flex flex-wrap items-center gap-3">
        <input name="name" required maxLength={120} placeholder="New collection title" className={input} />
        <button className="rounded bg-brand px-5 py-2 text-sm font-medium text-onbrand">Create in all stores</button>
      </form>
      <table className="w-full text-left text-sm">
        <thead className="text-muted"><tr>{["Store", "Collection", "Products", "Status", ""].map((h) => <th key={h} className="border-b border-line px-2 py-2">{h}</th>)}</tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={`${r.store.slug}:${r.id}`}>
              <td className={`${cell} text-muted`}>{r.store.name.replace(/^AVERIXA /, "")}</td>
              <td className={`${cell} font-medium`}><button className="hover:text-accent" onClick={() => open(r)}>{r.name}</button><span className="ml-2 text-xs text-muted">/{r.slug}</span></td>
              <td className={cell}>{r.product_count}</td>
              <td className={cell}>{r.is_active ? <span className="text-accent">Visible</span> : <span className="text-muted">Hidden</span>}</td>
              <td className={`${cell} text-right`}><button className="mr-4 text-accent hover:underline" onClick={() => open(r)}>Edit</button><button className="text-muted hover:text-red-500" onClick={() => remove(r)}>Delete</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {busy && <p className="mt-4 text-muted">Loading...</p>}
      {!busy && shown.length === 0 && <p className="mt-4 text-muted">No collections.</p>}
    </>
  );
}
