// Checks the one-paste upgrade on a database that has the OLD LMS schema and users.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const d = new URL("..", import.meta.url).pathname;
const db = new PGlite();
await db.exec(readFileSync(d + "tests/supabase-stub.sql", "utf8"));
for (const f of ["0001_init.sql", "0002_sessions_attendance_materials.sql", "0003_assignments_notifications_drive.sql"]) {
  try { await db.exec(readFileSync(d + "legacy-v0/" + f, "utf8").replace(/create extension[^;]*;/g, "")); } catch (e) { console.log("legacy " + f + " (partial, fine for this test): " + e.message); }
}
await db.exec(`insert into auth.users (email, raw_user_meta_data) values ('boss@gmail.com', '{"full_name":"Boss"}'), ('demo.x@example.com', '{}'), ('kid@gmail.com', '{}')`);
await db.exec(`update public.profiles set role = 'admin' where email = 'boss@gmail.com'`).catch((e) => console.log("old admin set:", e.message));
console.log("old tables:", (await db.query("select count(*)::int n from pg_tables where schemaname='public'")).rows[0].n);
await db.exec(readFileSync(d + "apply-to-existing-project.sql", "utf8"));
const rows = (await db.query("select p.full_name, p.role, c.email from public.profiles p join private.contacts c on c.user_id = p.id order by 3")).rows;
console.log(rows);
const ok = rows.length === 2 && rows.find((r) => r.email === "boss@gmail.com")?.role === "admin" && rows.find((r) => r.email === "kid@gmail.com")?.role === "student";
console.log(ok ? "✓ upgrade keeps users, restores the admin, drops demo accounts" : "✗ upgrade check failed");
process.exit(ok ? 0 : 1);
