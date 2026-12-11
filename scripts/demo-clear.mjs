// Removes everything demo-seed.mjs created: batches named "DEMO …" and users demo.*@example.com.
// Usage: npm run demo:clear
import { createClient } from "@supabase/supabase-js";

export async function clearDemo(db) {
  const { data: batches } = await db.from("batches").delete().like("name", "DEMO%").select("id");
  const { data: profs } = await db.from("profiles").select("id, email").like("email", "demo.%@example.com");
  for (const p of profs ?? []) {
    // Null or drop references that would block deleting the auth user.
    await db.from("activity_log").delete().eq("actor_id", p.id);
    await db.from("announcements").delete().eq("author_id", p.id);
    await db.from("notification_log").delete().eq("user_id", p.id);
    for (const [t, c] of [["enrollments", "decided_by"], ["batches", "created_by"], ["assignments", "created_by"], ["materials", "uploaded_by"],
      ["attendance", "confirmed_by"], ["submissions", "graded_by"], ["invites", "invited_by"]])
      await db.from(t).update({ [c]: null }).eq(c, p.id);
    const { error } = await db.auth.admin.deleteUser(p.id);
    if (error) console.error("could not delete", p.email, error.message);
  }
  await db.from("announcements").delete().like("title", "[DEMO]%");
  return { batches: batches?.length ?? 0, users: profs?.length ?? 0 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const r = await clearDemo(db);
  console.log(`Removed ${r.batches} demo batches and ${r.users} demo users.`);
}
