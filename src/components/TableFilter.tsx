"use client";

import { useState } from "react";

/** Filters the rows of the table with id `target` by the text in their data-search attribute. */
export function TableFilter({ target, placeholder = "Search…" }: { target: string; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  function apply(v: string) {
    setQ(v);
    const needle = v.trim().toLowerCase();
    const rows = document.querySelectorAll<HTMLTableRowElement>(`#${target} tbody tr[data-search]`);
    let n = 0;
    rows.forEach((r) => {
      const hit = !needle || (r.dataset.search ?? "").includes(needle);
      r.hidden = !hit;
      if (hit) n++;
    });
    setShown(needle ? n : null);
  }
  return (
    <div className="flex items-center gap-2">
      <input type="search" value={q} onChange={(e) => apply(e.target.value)} placeholder={placeholder} className="input w-56 py-1.5" aria-label={placeholder} />
      {shown !== null && <span className="muted whitespace-nowrap text-xs">{shown} shown</span>}
    </div>
  );
}
