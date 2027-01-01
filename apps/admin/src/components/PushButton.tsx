"use client";

import { useEffect, useState } from "react";
import { getStores, getToken, type StoreInfo } from "@/lib/api";

// "Order notifications" in the side bar: signs this phone or computer up with every shop. On an iPhone it only works in the app added to the Home Screen.
const toBytes = (s: string) => Uint8Array.from(atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function call<T>(store: StoreInfo, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${store.api}/admin${path}`, { method: body ? "POST" : "GET", cache: "no-store", headers: { ...(body ? { "content-type": "application/json" } : {}), authorization: `Bearer ${getToken()}` }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

export function PushButton() {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { navigator.serviceWorker?.register("/sw.js").catch(() => {}); }, []);

  async function enable() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      return setMsg("iPhone: Safari mein Share > Add to Home Screen karein, phir app ke icon se kholein.");
    }
    setBusy(true); setMsg("");
    try {
      // the permission question must come straight from the tap (iPhone rule)
      if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications ki ijazat nahi mili (phone Settings > Notifications).");
      const stores: StoreInfo[] = await fetch("/stores.json", { cache: "no-store" }).then((r) => r.json()).catch(() => getStores());
      const { key } = await call<{ key: string }>(stores[0], "/push/key");
      if (!key) throw new Error("Server par notifications abhi set nahi.");
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
      const failed: string[] = [];
      for (const s of stores) await call(s, "/push/subscribe", sub.toJSON()).catch(() => failed.push(s.name));
      if (failed.length === stores.length) throw new Error("Kisi store mein save nahi hua. Dobara sign in karke try karein.");
      await call(stores.find((s) => !failed.includes(s.name))!, "/push/test", { endpoint: sub.endpoint }).catch(() => {});
      setMsg(failed.length ? `On. Lekin in mein nahi: ${failed.join(", ")}` : `On: ${stores.length} stores. Test notification bheja hai.`);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Notifications on nahi huin"); }
    finally { setBusy(false); }
  }

  return (
    <div className="mt-6">
      <button type="button" disabled={busy} onClick={enable} className="w-full rounded border border-accent px-3 py-2 text-sm text-accent disabled:opacity-50">{busy ? "Ruken..." : "Order notifications on karein"}</button>
      {msg && <p className="mt-2 text-xs text-muted">{msg}</p>}
    </div>
  );
}
