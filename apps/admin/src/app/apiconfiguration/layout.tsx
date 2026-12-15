"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** One tab per integration. A new integration = one more entry here + one folder under /apiconfiguration. */
const TABS = [{ href: "/apiconfiguration/tcs", label: "tcsdetails" }];

export default function ApiConfigurationLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <>
      <h1 className="mb-1 text-2xl font-bold">API Configuration</h1>
      <nav className="mb-6 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={`-mb-px border-b-2 px-4 py-2 text-sm ${path.startsWith(t.href) ? "border-brand font-medium text-brand" : "border-transparent text-muted hover:text-fg"}`}>{t.label}</Link>
        ))}
      </nav>
      {children}
    </>
  );
}
