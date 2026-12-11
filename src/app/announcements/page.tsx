import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, Flash, PageHeader, Shell } from "@/components/Shell";
import { AnnouncementCard, type AnnouncementRow } from "@/components/Announcements";
import { deleteAnnouncement, postAnnouncement } from "./actions";

export const metadata = { title: "Announcements" };

export default async function AnnouncementsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const sp = await searchParams;
  const profile = await getProfile();
  const supabase = await createClient();
  const canPost = profile.role !== "student";
  const [{ data: list }, { data: batches }] = await Promise.all([
    supabase.from("announcements").select("*, batches(name)").order("created_at", { ascending: false }).limit(100).returns<AnnouncementRow[]>(),
    canPost
      ? profile.role === "admin"
        ? supabase.from("batches").select("id, name").neq("status", "closed").order("start_date", { ascending: false })
        : supabase.from("batches").select("id, name, batch_mentors!inner(mentor_id)").eq("batch_mentors.mentor_id", profile.id).neq("status", "closed")
      : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <PageHeader title="Announcements" subtitle={canPost ? "Post to everyone or to one batch." : "News from SMATech and your mentors."} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {!list?.length && <EmptyState title="No announcements yet" />}
          {list?.map((a) => (
            <AnnouncementCard
              key={a.id}
              a={a}
              actions={
                canPost && (profile.role === "admin" || a.author_id === profile.id) ? (
                  <form action={deleteAnnouncement}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="btn-ghost text-xs" title="Delete" data-confirm="Delete this announcement?">✕</button>
                  </form>
                ) : null
              }
            />
          ))}
        </div>
        {canPost && (
          <form action={postAnnouncement} className="card h-fit space-y-3">
            <h2 className="font-medium">New announcement</h2>
            <div>
              <label className="label">To</label>
              <select name="batch_id" className="input" defaultValue={profile.role === "admin" ? "" : batches?.[0]?.id}>
                {profile.role === "admin" && <option value="">Everyone</option>}
                {(batches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div><label className="label">Title</label><input name="title" className="input" required /></div>
            <div><label className="label">Message</label><textarea name="body" rows={5} className="input" required /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="email" defaultChecked /> Also email it</label>
            <button className="btn w-full">Post</button>
          </form>
        )}
      </div>
    </Shell>
  );
}
