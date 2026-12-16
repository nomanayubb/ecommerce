"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Account { id: string; name: string; account_no: string; customer_no: string; username: string; client_id: string; cost_center_code: string; envio_username?: string; has_envio_password?: boolean; has_password: boolean; has_token: boolean; has_client_secret: boolean; from_settings: boolean }
interface Selection { mode: "all" | "account" | "cost_center" | "custom"; account: string; cost_center: string; accounts?: string[]; cost_centers?: Record<string, string[]> }
interface CostCenter { code: string; name: string }
type Form = { name: string; account_no: string; customer_no: string; username: string; password: string; bearer_token: string; client_id: string; client_secret: string; cost_center_code: string; envio_username: string; envio_password: string };
const EMPTY: Form = { name: "", account_no: "", customer_no: "", username: "", password: "", bearer_token: "", client_id: "", client_secret: "", cost_center_code: "", envio_username: "", envio_password: "" };
const input = "w-full rounded border border-line bg-card px-3 py-1.5 text-sm";

export default function TcsDetails() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [sel, setSel] = useState<Selection>({ mode: "account", account: "env", cost_center: "" });
  const [cc, setCc] = useState<Record<string, { items?: CostCenter[]; error?: string; loading?: boolean }>>({});
  const [editing, setEditing] = useState<string | null>(null); // account id, "new", or null
  const [form, setForm] = useState<Form>(EMPTY);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  // "dashboard" = the TCS service's own pages (report, orders, payout, profit, tools) inside this page; "accounts" = settings below.
  const [view, setView] = useState<"dashboard" | "booked" | "generate" | "accounts">("dashboard");
  const [dashUrl, setDashUrl] = useState("");
  useEffect(() => { try { const v = localStorage.getItem("tcs_view"); if (v === "accounts" || v === "booked" || v === "generate") setView(v); } catch {} }, []);
  useEffect(() => {
    try { localStorage.setItem("tcs_view", view); } catch {}
    if (view !== "accounts" && !dashUrl) api<{ url: string }>("/admin/tcs/embed").then((d) => setDashUrl(d.url)).catch((e) => setErr((e as Error).message));
  }, [view, dashUrl]);

  const load = useCallback(async () => {
    try {
      const d = await api<{ accounts: Account[]; selection: Selection }>("/admin/tcs/accounts");
      setAccounts(d.accounts); setSel(d.selection); setErr("");
    } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadCc = useCallback(async (id: string) => {
    setCc((c) => ({ ...c, [id]: { loading: true } }));
    try {
      const d = await api<{ items: CostCenter[] }>(`/admin/tcs/accounts/${id}/cost-centers`);
      setCc((c) => ({ ...c, [id]: { items: d.items } }));
    } catch (e) { setCc((c) => ({ ...c, [id]: { error: (e as Error).message } })); }
  }, []);

  // The cost centre list of the chosen account is needed by the selection box.
  useEffect(() => { if (sel.mode !== "all" && sel.account && !cc[sel.account]) loadCc(sel.account); }, [sel.mode, sel.account, cc, loadCc]);
  // "Choose myself": the cost centres of every ticked account are listed under it.
  useEffect(() => { if (sel.mode === "custom") (sel.accounts ?? []).forEach((id) => { if (!cc[id]) loadCc(id); }); }, [sel.mode, sel.accounts, cc, loadCc]);
  const tickAccount = (id: string, on: boolean) => {
    const cur = sel.accounts ?? [];
    const accs = on ? [...cur, id] : cur.filter((x) => x !== id);
    const ccs = { ...(sel.cost_centers ?? {}) }; if (!on) delete ccs[id];
    setSel({ ...sel, accounts: accs, cost_centers: ccs });
  };
  const tickCc = (id: string, code: string, on: boolean) => {
    const cur = (sel.cost_centers ?? {})[id] ?? [];
    setSel({ ...sel, cost_centers: { ...(sel.cost_centers ?? {}), [id]: on ? [...cur, code] : cur.filter((x) => x !== code) } });
  };

  const startEdit = (a: Account | null) => {
    setMsg("");
    setEditing(a ? a.id : "new");
    setForm(a ? { ...EMPTY, name: a.name, account_no: a.account_no, customer_no: a.customer_no, username: a.username, client_id: a.client_id, cost_center_code: a.cost_center_code, envio_username: a.envio_username ?? "" } : EMPTY);
  };

  const saveAccount = async () => {
    setMsg(""); setErr("");
    try {
      if (editing === "new") await api("/admin/tcs/accounts", { method: "POST", body: JSON.stringify(form) });
      else await api(`/admin/tcs/accounts/${editing}`, { method: "PUT", body: JSON.stringify(form) });
      setEditing(null); setCc({}); setMsg("Saved."); load();
    } catch (e) { setErr((e as Error).message); }
  };

  const remove = async (a: Account) => {
    if (!window.confirm(`Delete the account "${a.name}"? Its saved login is removed from the TCS service.`)) return;
    try { await api(`/admin/tcs/accounts/${a.id}`, { method: "DELETE", body: "{}" }); setCc({}); setMsg("Deleted."); load(); }
    catch (e) { setErr((e as Error).message); }
  };

  const saveSelection = async () => {
    setMsg(""); setErr("");
    try {
      const d = await api<{ selection: Selection }>("/admin/tcs/selection", { method: "PUT", body: JSON.stringify(sel) });
      setSel(d.selection); setMsg("Selection saved.");
    } catch (e) { setErr((e as Error).message); }
  };

  const f = (k: keyof Form, label: string, opts: { secret?: boolean; hint?: string } = {}) => (
    <label className="block text-xs font-medium text-muted">{label}
      <input type={opts.secret ? "password" : "text"} autoComplete="off" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}
        placeholder={opts.hint ?? ""} className={`${input} mt-1 font-normal text-fg`} />
    </label>
  );

  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? id;
  const ccState = sel.account ? cc[sel.account] : undefined;

  const toggle = (
    <div className="mb-4 flex gap-2 text-sm">
      {(["dashboard", "booked", "generate", "accounts"] as const).map((v) => (
        <button key={v} onClick={() => setView(v)} className={`rounded border px-3 py-1.5 ${view === v ? "border-brand bg-brand/15 text-brand" : "border-line text-muted"}`}>{{ dashboard: "Dashboard (report, orders, payout, profit)", booked: "Booked orders", generate: "Generate orders", accounts: "Accounts & cost centres" }[v]}</button>
      ))}
    </div>
  );

  if (view !== "accounts") {
    const frame = view === "dashboard" ? dashUrl : dashUrl.replace("/report?", `/tcs-app/${view}?`);
    return (
      <div>
        {toggle}
        {err && <p className="mb-3 rounded border border-red-500/40 p-3 text-sm text-red-500">{err}</p>}
        {dashUrl && <iframe key={view} src={frame} title="TCS" className="h-[calc(100vh-11rem)] w-full rounded border border-line bg-white" />}
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-8">
      {toggle}
      {err && <p className="rounded border border-red-500/40 p-3 text-sm text-red-500">{err}</p>}
      {msg && <p className="text-sm text-green-600">{msg}</p>}

      <section>
        <div className="mb-3 flex items-center gap-3">
          <h2 className="mr-auto text-lg font-semibold">TCS accounts</h2>
          <button className="btn btn-primary" onClick={() => startEdit(null)}>Add account</button>
        </div>
        <div className="overflow-x-auto rounded border border-line">
          <table className="w-full text-sm">
            <thead className="bg-card text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="p-3">Name</th><th className="p-3">Account no</th><th className="p-3">Customer no</th><th className="p-3">Login</th><th className="p-3">Cost centres</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id} className="border-t border-line align-top">
                  <td className="p-3 font-medium">{a.name}{a.from_settings && <span className="ml-2 rounded bg-line/60 px-1.5 py-0.5 text-[0.65rem] font-normal text-muted">server settings</span>}</td>
                  <td className="p-3">{a.account_no || "-"}</td>
                  <td className="p-3">{a.customer_no || "-"}</td>
                  <td className="p-3 text-xs text-muted">{a.username || "no username"} · password {a.has_password ? "set" : "not set"} · token {a.has_token ? "set" : "not set"} · Envio {a.envio_username || "no username"} · password {a.has_envio_password ? "set" : "not set"}</td>
                  <td className="p-3 text-xs">
                    {cc[a.id]?.loading && "loading..."}
                    {cc[a.id]?.error && <span className="text-red-500">{cc[a.id].error}</span>}
                    {cc[a.id]?.items && (cc[a.id].items!.length ? cc[a.id].items!.map((c) => <div key={c.code}>{c.code}{c.name && c.name !== c.code ? ` · ${c.name}` : ""}</div>) : "none")}
                    {!cc[a.id] && <button className="underline" onClick={() => loadCc(a.id)}>Load from TCS</button>}
                  </td>
                  <td className="p-3 text-right text-xs">
                    {!a.from_settings && <><button className="underline" onClick={() => startEdit(a)}>Edit</button> · <button className="text-red-500 underline" onClick={() => remove(a)}>Delete</button></>}
                  </td>
                </tr>
              ))}
              {accounts.length === 0 && !err && <tr><td className="p-3 text-muted" colSpan={6}>Loading...</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">Account 1 comes from the TCS service settings and is changed there. Saved passwords and tokens are never shown again; leave a field empty when editing to keep the saved one.</p>
      </section>

      {editing && (
        <section className="rounded border border-line p-4">
          <h2 className="mb-3 text-lg font-semibold">{editing === "new" ? "New account" : "Edit account"}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {f("name", "Name (shown in lists)")}
            {f("account_no", "Account number")}
            {f("customer_no", "Customer number")}
            {f("cost_center_code", "Default cost centre code")}
            {f("username", "E-com username")}
            {f("password", "E-com password", { secret: true, hint: editing !== "new" ? "unchanged" : "" })}
            {f("bearer_token", "Bearer token", { secret: true, hint: editing !== "new" ? "unchanged" : "" })}
            {f("envio_username", "Envio portal username")}
            {f("envio_password", "Envio portal password", { secret: true, hint: editing !== "new" ? "unchanged" : "" })}
            {f("client_id", "Client id (only if no bearer token)")}
            {f("client_secret", "Client secret (only if no bearer token)", { secret: true, hint: editing !== "new" ? "unchanged" : "" })}
          </div>
          <div className="mt-4 flex gap-2">
            <button className="btn btn-primary" onClick={saveAccount}>Save account</button>
            <button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </section>
      )}

      <section className="rounded border border-line p-4">
        <h2 className="mb-1 text-lg font-semibold">Which accounts and cost centres to show</h2>
        <p className="mb-3 text-xs text-muted">Pick what the TCS service should work with. The report, payout, statement and live tables follow the accounts you pick. Ticking cost centres is saved too; the numbers are not yet cut down to those cost centres (a whole account is shown).</p>
        <div className="space-y-2 text-sm">
          {([["all", "All accounts, all their cost centres together"], ["account", "One account, all its cost centres"], ["cost_center", "One cost centre of one account"], ["custom", "Choose myself: any accounts, and any cost centres of each"]] as const).map(([m, label]) => (
            <label key={m} className="flex items-center gap-2"><input type="radio" checked={sel.mode === m} onChange={() => setSel({ ...sel, mode: m, account: m === "all" || m === "custom" ? "" : sel.account || accounts[0]?.id || "env", accounts: m === "custom" ? (sel.accounts?.length ? sel.accounts : ["env"]) : sel.accounts, cost_centers: sel.cost_centers ?? {} })} />{label}</label>
          ))}
        </div>
        {sel.mode === "custom" && (
          <div className="mt-3 space-y-3 text-sm">
            {accounts.map((a) => {
              const on = (sel.accounts ?? []).includes(a.id);
              const st = cc[a.id];
              const chosen = (sel.cost_centers ?? {})[a.id] ?? [];
              return (
                <div key={a.id} className="rounded border border-line p-3">
                  <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={on} onChange={(e) => tickAccount(a.id, e.target.checked)} />{a.name}{a.account_no ? <span className="text-xs font-normal text-muted"> · {a.account_no}</span> : null}</label>
                  {on && (
                    <div className="ml-6 mt-2 text-xs">
                      {st?.loading && "loading cost centres..."}
                      {st?.error && <span className="text-red-500">{st.error}</span>}
                      {st?.items && (st.items.length === 0 ? "no cost centres at TCS" : (
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {st.items.map((c) => <label key={c.code} className="flex items-center gap-1"><input type="checkbox" checked={chosen.includes(c.code)} onChange={(e) => tickCc(a.id, c.code, e.target.checked)} />{c.code}{c.name && c.name !== c.code ? ` · ${c.name}` : ""}</label>)}
                        </div>
                      ))}
                      <p className="mt-1 text-muted">{chosen.length ? `Only: ${chosen.join(", ")}` : "No cost centre ticked = all of this account's cost centres."}</p>
                    </div>
                  )}
                </div>
              );
            })}
            <button className="underline text-xs" onClick={() => setCc({})}>Reload cost centres from TCS</button>
          </div>
        )}
        {sel.mode !== "all" && sel.mode !== "custom" && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-muted">Account
              <select className={`${input} mt-1 font-normal text-fg`} value={sel.account} onChange={(e) => setSel({ ...sel, account: e.target.value, cost_center: "" })}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            {sel.mode === "cost_center" && (
              <label className="block text-xs font-medium text-muted">Cost centre
                <select className={`${input} mt-1 font-normal text-fg`} value={sel.cost_center} onChange={(e) => setSel({ ...sel, cost_center: e.target.value })}>
                  <option value="">Choose...</option>
                  {(ccState?.items ?? []).map((c) => <option key={c.code} value={c.code}>{c.code}{c.name && c.name !== c.code ? ` · ${c.name}` : ""}</option>)}
                </select>
                {ccState?.loading && <span className="font-normal">loading...</span>}
                {ccState?.error && <span className="font-normal text-red-500">{ccState.error}</span>}
              </label>
            )}
          </div>
        )}
        <div className="mt-4 flex items-center gap-3">
          <button className="btn btn-primary" onClick={saveSelection}>Save selection</button>
          <span className="text-xs text-muted">Now: {sel.mode === "all" ? "all accounts, all cost centres" : sel.mode === "custom" ? `${(sel.accounts ?? []).map((id) => nameOf(id) + ((sel.cost_centers ?? {})[id]?.length ? ` (${(sel.cost_centers ?? {})[id].join(", ")})` : "")).join(" + ") || "nothing ticked"}` : sel.mode === "account" ? `${nameOf(sel.account)}, all cost centres` : `${nameOf(sel.account)}, cost centre ${sel.cost_center}`}</span>
        </div>
      </section>
    </div>
  );
}
