export default function Loading() {
  return (
    <div className="min-h-screen">
      <div className="h-[57px] border-b border-zinc-200/80 bg-white/80 dark:border-zinc-800 dark:bg-zinc-950/80" />
      <div className="mx-auto max-w-6xl px-4 py-8" aria-busy="true" aria-label="Loading">
        <div className="skeleton mb-2 h-8 w-64" />
        <div className="skeleton mb-8 h-4 w-96 max-w-full" />
        <div className="mb-6 grid gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28" />)}
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="skeleton h-64 lg:col-span-2" />
          <div className="skeleton h-64" />
        </div>
      </div>
    </div>
  );
}
