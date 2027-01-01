"use client";

import Link from "next/link";

// The phone app's bottom bar. "More" opens the rest of the menu.
const ICONS: Record<string, string> = {
  Home: "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z",
  Orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  Products: "M12 3l9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8",
  Collections: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  More: "M4 7h16M4 12h16M4 17h16",
};

export function TabBar({ path, all, menu, onMore }: { path: string; all: boolean; menu: boolean; onMore: () => void }) {
  const tabs = [["Home", "/"], ["Orders", all ? "/all-orders" : "/orders"], ["Products", all ? "/all-products" : "/products"], ["Collections", all ? "/all-collections" : "/collections"]];
  const icon = (name: string) => <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[name]} /></svg>;
  const item = (active: boolean) => `flex flex-col items-center gap-0.5 py-2 text-[0.65rem] ${active ? "text-accent" : "text-muted"}`;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.map(([name, href]) => <Link key={name} href={href} className={item(!menu && (href === "/" ? path === "/" : path.startsWith(href)))}>{icon(name)}{name}</Link>)}
      <button type="button" aria-expanded={menu} onClick={onMore} className={item(menu)}>{icon("More")}More</button>
    </nav>
  );
}
