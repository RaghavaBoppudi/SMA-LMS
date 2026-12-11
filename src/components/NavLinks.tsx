"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  const isActive = (href: string) =>
    path === href || (href !== "/admin" && href !== "/mentor" && href !== "/student" && path.startsWith(href + "/")) || (path.startsWith("/batches") && (href === "/mentor" || href === "/student"));
  return (
    <>
      {items.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            isActive(n.href)
              ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-100"
              : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
          }`}
        >
          {n.label}
        </Link>
      ))}
    </>
  );
}
