"use client";

import { useEffect, type RefObject } from "react";

// Phones show every table row as a card (globals.css). This gives each cell its column heading as the card's label.
export function useCardTables(ref: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const label = () => root.querySelectorAll("table").forEach((table) => {
      const heads = [...table.querySelectorAll(":scope > thead th")].map((h) => h.textContent?.trim() ?? "");
      table.querySelectorAll(":scope > tbody > tr").forEach((row) => [...row.children].forEach((cell, i) => {
        const text = (cell as HTMLTableCellElement).colSpan > 1 ? "" : heads[i] ?? "";
        if (cell.getAttribute("data-label") !== text) cell.setAttribute("data-label", text);
      }));
    });
    label();
    const watch = new MutationObserver(label);
    watch.observe(root, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [ref, key]);
}
