export type AnnouncementRow = { id: string; title: string; body: string; created_at: string; batch_id: string | null; author_id: string | null; batches?: { name: string } | null };

export function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function AnnouncementCard({ a, actions }: { a: AnnouncementRow; actions?: React.ReactNode }) {
  return (
    <article className="card">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{a.batches?.name ?? "Everyone"}</p>
          <h3 className="mt-1 font-medium">{a.title}</h3>
        </div>
        <div className="flex items-center gap-2"><span className="muted text-xs whitespace-nowrap">{timeAgo(a.created_at)}</span>{actions}</div>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{a.body}</p>
    </article>
  );
}
