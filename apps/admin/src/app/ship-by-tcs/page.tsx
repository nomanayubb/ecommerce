// "Ship by TCS" in the menu: the TCS service's generate-orders page (pick orders, account, cost centre, book).
"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function ShipByTcs() {
  const [url, setUrl] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { api<{ url: string }>("/admin/tcs/embed").then((d) => setUrl(d.url.replace("/report?", "/tcs-app/generate?"))).catch((e) => setErr((e as Error).message)); }, []);
  if (err) return <p className="rounded border border-red-500/40 p-3 text-sm text-red-500">{err}</p>;
  return url ? <iframe src={url} title="Ship by TCS" className="h-[calc(100vh-8rem)] w-full rounded border border-line bg-white" /> : <p className="text-sm text-muted">Loading...</p>;
}
