import Link from "next/link";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Shell, StatusBadge } from "@/components/Shell";
import { SignupForm } from "@/app/signup/SignupForm";

type B = { id: string; name: string; status: string; start_date: string; end_date: string; tracks: { name: string } | null };

export default async function ProfilePage() {
  const profile = await getProfile();
  const supabase = await createClient();
  let batches: { b: B; label: string }[] = [];
  if (profile.role === "student") {
    const { data: rows } = await supabase.from("enrollments").select("status, batch_id").eq("student_id", profile.id).in("status", ["requested", "approved"]);
    const ids = (rows ?? []).map((r) => r.batch_id as string);
    // Approved students can read their batch; for pending requests the open-batch catalogue has the details.
    const [{ data: mine }, { data: cat }] = ids.length
      ? await Promise.all([
          supabase.from("batches").select("id, name, status, start_date, end_date, tracks(name)").in("id", ids).returns<B[]>(),
          supabase.from("batch_catalogue").select("id, name, start_date, end_date, track_name").in("id", ids),
        ])
      : [{ data: [] as B[] }, { data: [] as { id: string; name: string; start_date: string; end_date: string; track_name: string }[] }];
    batches = (rows ?? []).flatMap((r) => {
      const b = mine?.find((x) => x.id === r.batch_id);
      const c = cat?.find((x) => x.id === r.batch_id);
      const row: B | null = b ?? (c ? { id: c.id, name: c.name, status: "open", start_date: c.start_date, end_date: c.end_date, tracks: { name: c.track_name } } : null);
      return row ? [{ b: row, label: r.status as string }] : [];
    });
  } else {
    let q = supabase.from("batches").select("id, name, status, start_date, end_date, tracks(name)").order("start_date", { ascending: false });
    if (profile.role === "mentor") {
      const { data: links } = await supabase.from("batch_mentors").select("batch_id").eq("mentor_id", profile.id);
      q = q.in("id", (links ?? []).map((l) => l.batch_id as string));
    }
    const { data } = await q.returns<B[]>();
    batches = (data ?? []).map((b) => ({ b, label: b.status }));
  }

  return (
    <Shell profile={profile}>
      <PageHeader title="Your profile" subtitle={<>{profile.email} · <span className="capitalize">{profile.role}</span></>} />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="card lg:col-span-3">
          <SignupForm profile={profile} />
        </div>
        <div className="card h-fit lg:col-span-2">
          <h2 className="mb-3 font-medium">{profile.role === "admin" ? "All batches" : "My batches"}</h2>
          {batches.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {batches.map(({ b, label }) => {
                const canOpen = profile.role !== "student" || label === "approved";
                return (
                  <li key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      {canOpen ? <Link href={`/batches/${b.id}`} className="link">{b.name}</Link> : <span className="font-medium">{b.name}</span>}
                      <p className="muted truncate text-xs">{b.tracks?.name} · {b.start_date} to {b.end_date}</p>
                    </div>
                    <StatusBadge status={label} />
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">{profile.role === "student" ? <>Not in a batch yet. <Link href="/student" className="link">Browse open batches</Link></> : "No batches assigned yet."}</p>
          )}
        </div>
      </div>
    </Shell>
  );
}
