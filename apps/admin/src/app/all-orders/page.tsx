"use client";

import { Fragment, useEffect, useState } from "react";
import { getStores, getToken, pkr, type AdminOrder, type StoreInfo } from "@/lib/api";

// Orders of every shop in one list. Each shop has its own database and API, so the list asks all of them and merges the answers;
// the Store dropdown in the side bar does not affect this page. The same login token works on every shop.
const STATUSES = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELED", "REFUNDED"] as const;
const PAGE = 50;   // the API returns this many orders per page

type Row = AdminOrder & { store: StoreInfo };
interface Detail {
  customer_email: string | null; notes: string | null; grand_total: string; shipping_fee: string;
  shipping_address: { name: string; phone: string; line1: string; city: string };
  items: { title: string; sku: string; quantity: number; total_price: string }[];
}

async function call<T>(store: StoreInfo, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${store.api}${path}`, { ...init, cache: "no-store", headers: { "content-type": "application/json", authorization: `Bearer ${getToken()}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

function Details({ row }: { row: Row }) {
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { call<Detail>(row.store, `/admin/orders/${row.id}`).then(setD).catch((e) => setErr(e.message)); }, [row]);
  if (err) return <p className="text-red-500">{err}</p>;
  if (!d) return <p className="text-muted">Loading...</p>;
  const a = d.shipping_address;
  return (
    <div className="grid gap-6 text-sm md:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-muted">Ship to</p>
        <p>{a.name} · {a.phone}</p><p>{a.line1}, {a.city}</p>
        {d.customer_email && <p className="text-muted">{d.customer_email}</p>}
        {d.notes && <p className="mt-2 text-muted">Note: {d.notes}</p>}
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-muted">Items</p>
        <ul>{d.items.map((i) => <li key={i.sku + i.title} className="flex justify-between gap-3 border-b border-line py-1"><span>{i.quantity} × {i.title}</span><span>{pkr(i.total_price)}</span></li>)}</ul>
        <p className="mt-2 flex justify-between text-muted"><span>Delivery</span><span>{Number(d.shipping_fee) ? pkr(d.shipping_fee) : "Free"}</span></p>
        <p className="flex justify-between font-semibold"><span>Total</span><span>{pkr(d.grand_total)}</span></p>
      </div>
    </div>
  );
}

export default function AllOrders() {
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState("");
  const [shop, setShop] = useState("");
  const [page, setPage] = useState(1);
  const [more, setMore] = useState<string[]>([]);   // shops that still have older orders
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(true);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [stores, setStoreList] = useState<StoreInfo[]>([]);

  async function load(wanted: string, n: number) {
    setBusy(true); setMsg("");
    // Read the list from the file itself, so a shop added a minute ago is already here.
    const list: StoreInfo[] = await fetch("/stores.json", { cache: "no-store" }).then((r) => r.json()).catch(() => getStores());
    setStoreList(list);
    const ask = n === 1 ? list : list.filter((s) => more.includes(s.slug));
    const failed: string[] = [], full: string[] = [], got: Row[] = [];
    await Promise.all(ask.map(async (s) => {
      try {
        const orders = await call<AdminOrder[]>(s, `/admin/orders?page=${n}${wanted ? `&status=${wanted}` : ""}`);
        if (orders.length === PAGE) full.push(s.slug);
        got.push(...orders.map((o) => ({ ...o, store: s })));
      } catch (e) { failed.push(`${s.name} (${e instanceof Error ? e.message : "failed"})`); }
    }));
    setRows((old) => [...(n === 1 ? [] : old), ...got].sort((a, b) => b.created_at.localeCompare(a.created_at)));
    setMore(full); setPage(n); setBusy(false);
    if (failed.length) setMsg(`Could not read: ${failed.join(", ")}`);
  }
  useEffect(() => { load("", 1); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function change(row: Row, next: string) {
    try {
      await call(row.store, `/admin/orders/${row.id}/status`, { method: "PATCH", body: JSON.stringify({ status: next }) });
      setRows((r) => r.map((o) => (o.id === row.id && o.store.slug === row.store.slug ? { ...o, order_status: next } : o)));
    } catch (e) { setMsg(`${row.store.name} #${row.order_number}: ${e instanceof Error ? e.message : "update failed"}`); }
  }

  const shown = shop ? rows.filter((r) => r.store.slug === shop) : rows;
  const cell = "border-b border-line px-2 py-2";
  const field = "rounded border border-line bg-card px-3 py-1.5 text-sm";
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">All stores orders</h1>
        <select aria-label="Store" value={shop} onChange={(e) => setShop(e.target.value)} className={field}>
          <option value="">All stores</option>
          {stores.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
        </select>
        <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); load(e.target.value, 1); }} className={field}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {msg && <p className="mb-2 text-sm text-red-500">{msg}</p>}
      <p className="mb-2 text-sm text-muted">{shown.length} orders · {pkr(shown.filter((o) => !["CANCELED", "REFUNDED"].includes(o.order_status)).reduce((s, o) => s + Number(o.grand_total), 0))} (without canceled and refunded){more.length ? " · newest shown, older ones below" : ""}</p>
      <table className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr><th className={cell}>Store</th><th className={cell}>#</th><th className={cell}>Date</th><th className={cell}>Total</th><th className={cell}>Payment</th><th className={cell}>Status</th></tr>
        </thead>
        <tbody>
          {shown.map((o) => {
            const key = `${o.store.slug}:${o.id}`;
            return (
              <Fragment key={key}>
                <tr>
                  <td className={cell}>{o.store.name}</td>
                  <td className={cell}><button className="underline" onClick={() => setOpenKey(openKey === key ? null : key)} aria-expanded={openKey === key}>{o.order_number}</button></td>
                  <td className={`${cell} text-muted`}>{new Date(o.created_at).toLocaleString()}</td>
                  <td className={cell}>{pkr(o.grand_total)}</td>
                  <td className={cell}>{o.payment_method} · {o.payment_status}</td>
                  <td className={cell}>
                    <select value={o.order_status} onChange={(e) => change(o, e.target.value)} className="rounded border border-line bg-card px-2 py-1">
                      {o.order_status === "PENDING" && <option>PENDING</option>}
                      {STATUSES.filter((s) => s !== "PENDING").map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                </tr>
                {openKey === key && <tr><td colSpan={6} className="border-b border-line bg-card/50 px-4 py-4"><Details row={o} /></td></tr>}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {busy && <p className="mt-4 text-muted">Loading...</p>}
      {!busy && shown.length === 0 && <p className="mt-4 text-muted">No orders.</p>}
      {!busy && more.length > 0 && <button className={`mt-4 ${field}`} onClick={() => load(status, page + 1)}>Load older orders</button>}
    </>
  );
}
