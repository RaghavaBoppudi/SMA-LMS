import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, PageHeader, Shell, StatusBadge } from "@/components/Shell";
import { inviteUser, updateUser } from "@/app/batches/actions";
import type { Profile } from "@/lib/types";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; notice?: string; q?: string; role?: string; status?: string; batch?: string }>;
}) {
  const sp = await searchParams;
  const profile = await requireRole("admin");
  const supabase = await createClient();
  let query = supabase.from("profiles").select("*").order("created_at", { ascending: false });
  if (sp.role) query = query.eq("role", sp.role);
  if (sp.status) query = query.eq("status", sp.status);
  const { data: batchList } = await supabase.from("batches").select("id, name").order("start_date", { ascending: false });
  if (sp.batch) {
    const [{ data: enr }, { data: men }] = await Promise.all([
      supabase.from("enrollments").select("student_id").eq("batch_id", sp.batch).eq("status", "approved"),
      supabase.from("batch_mentors").select("mentor_id").eq("batch_id", sp.batch),
    ]);
    const ids = [...(enr ?? []).map((e) => e.student_id as string), ...(men ?? []).map((m) => m.mentor_id as string)];
    query = query.in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  }
  if (sp.q) query = query.or(`name.ilike.%${sp.q.replace(/[%,()]/g, "")}%,email.ilike.%${sp.q.replace(/[%,()]/g, "")}%`);
  const [{ data: users }, { data: invites }] = await Promise.all([
    query.returns<Profile[]>(),
    supabase.from("invites").select("*").is("accepted_at", null),
  ]);

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <PageHeader title="Users" subtitle="Search, change roles, deactivate, and invite mentors." />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card overflow-x-auto lg:col-span-2">
          <form className="mb-4 flex flex-wrap gap-2">
            <input name="q" defaultValue={sp.q} className="input min-w-48 flex-1" placeholder="Search name or email" />
            <select name="role" defaultValue={sp.role ?? ""} className="input w-36">
              <option value="">All roles</option>
              <option value="student">Students</option>
              <option value="mentor">Mentors</option>
              <option value="admin">Admins</option>
            </select>
            <select name="status" defaultValue={sp.status ?? ""} className="input w-36">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="inactive">Inactive</option>
            </select>
            <select name="batch" defaultValue={sp.batch ?? ""} className="input w-44">
              <option value="">Any batch</option>
              {(batchList ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <button className="btn-secondary">Filter</button>
            {(sp.q || sp.role || sp.status || sp.batch) && <a href="/admin/users" className="btn-ghost">Clear</a>}
          </form>
          <p className="muted mb-2 text-xs">{users?.length ?? 0} user{users?.length === 1 ? "" : "s"}</p>
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>GitHub</th><th>Role / status</th></tr></thead>
            <tbody>
              {(users ?? []).map((u) => (
                <tr key={u.id}>
                  <td>
                    {u.name ?? <span className="muted">(not set)</span>}
                    {u.status !== "active" && <span className="ml-2"><StatusBadge status={u.status} /></span>}
                  </td>
                  <td>{u.email}</td>
                  <td>{u.repo_url ? <a href={u.repo_url} target="_blank" className="link">repo</a> : ""}</td>
                  <td>
                    <form action={updateUser} className="flex gap-1">
                      <input type="hidden" name="user_id" value={u.id} />
                      <select name="role" defaultValue={u.role} className="input py-1" disabled={u.id === profile.id}>
                        <option value="student">student</option>
                        <option value="mentor">mentor</option>
                        <option value="admin">admin</option>
                      </select>
                      <select name="status" defaultValue={u.status} className="input py-1" disabled={u.id === profile.id}>
                        <option value="pending">pending</option>
                        <option value="active">active</option>
                        <option value="inactive">inactive</option>
                      </select>
                      {u.id !== profile.id && <button className="btn-secondary py-1">Save</button>}
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-6">
          <form action={inviteUser} className="card space-y-3">
            <h2 className="font-medium">Invite a mentor or admin</h2>
            <p className="muted">They sign in with this email (Google or magic link) and get the role automatically.</p>
            <input name="email" type="email" required className="input" placeholder="mentor@gmail.com" />
            <select name="role" className="input" defaultValue="mentor">
              <option value="mentor">Mentor</option>
              <option value="admin">Admin</option>
            </select>
            <button className="btn w-full">Invite</button>
          </form>
          {!!invites?.length && (
            <div className="card">
              <h2 className="mb-2 font-medium">Waiting to sign in</h2>
              <ul className="space-y-1 text-sm">
                {invites.map((i) => <li key={i.id}>{i.email} <span className="muted">({i.role})</span></li>)}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}
