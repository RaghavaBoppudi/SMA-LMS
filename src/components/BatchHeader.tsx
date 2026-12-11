import Link from "next/link";
import { StatusBadge } from "@/components/Shell";
import { formatDays, formatTime } from "@/lib/timezones";
import type { BatchWithTrack } from "@/lib/batch";

const TABS = [
  { key: "overview", label: "Overview", href: "" },
  { key: "sessions", label: "Sessions", href: "/sessions" },
  { key: "attendance", label: "Attendance", href: "/attendance" },
  { key: "materials", label: "Notes & recordings", href: "/materials" },
  { key: "assignments", label: "Assignments", href: "/assignments" },
] as const;

export function BatchHeader({ batch, active }: { batch: BatchWithTrack; active: (typeof TABS)[number]["key"] }) {
  return (
    <div className="mb-6">
      <p className="eyebrow">{batch.tracks?.name}</p>
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{batch.name}</h1>
        <StatusBadge status={batch.status} />
      </div>
      <p className="muted mt-1">
        {batch.start_date} to {batch.end_date} · {formatDays(batch.days)} · {formatTime(batch.start_time_ist)} IST · {batch.duration_min} min
      </p>
      <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/batches/${batch.id}${t.href}`}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
              active === t.key
                ? "border-brand-600 font-medium text-brand-600 dark:text-brand-500"
                : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
