// Walks the main flows against the LIVE Supabase project in .env.local, as real
// signed-in users (row-level security applies), then deletes everything it made.
// Test accounts are smelearn.test.*@example.com. Usage: npm run test:live
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cleanAbandonedUploads } from "../../src/lib/cleanup.ts";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !ANON || !SERVICE) { console.error("Set the Supabase values in .env.local"); process.exit(1); }
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
const tag = randomBytes(3).toString("hex");
const made = { users: [], courses: [], paths: [], invites: [] };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ✓ " + m); } else { fail++; console.log("  ✗ " + m); } };
const sha = (t) => createHash("sha256").update(t).digest("hex");

async function user(name) {
  const email = `smelearn.test.${name.toLowerCase()}.${tag}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: `Test ${name}` } });
  if (error) throw error;
  made.users.push(data.user.id);
  return { id: data.user.id, email };
}
async function signIn(u) {
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: u.email });
  if (error) throw error;
  const sb = createClient(URL_, ANON, { auth: { persistSession: false } });
  const { error: e2 } = await sb.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "magiclink" });
  if (e2) throw e2;
  return sb;
}
const call = async (sb, fn, args) => {
  const { data, error } = await sb.rpc(fn, Object.fromEntries(Object.entries(args).map(([k, v]) => ["p_" + k, v])));
  if (error) throw new Error(error.message);
  return data;
};

try {
  console.log("Accounts");
  const A = await user("Admin"), S = await user("Student");
  await admin.from("profiles").update({ role: "admin" }).eq("id", A.id);
  const asA = await signIn(A), asS = await signIn(S);
  const [p] = (await asS.from("profiles").select("role, full_name").eq("id", S.id)).data;
  ok(p?.role === "student" && p.full_name === "Test Student", "new sign-up becomes a student with a profile");

  console.log("Admin invites an instructor and a grader");
  const tI = randomBytes(24).toString("base64url"), tG = randomBytes(24).toString("base64url");
  const I = { email: `smelearn.test.instructor.${tag}@example.com` }, G = { email: `smelearn.test.grader.${tag}@example.com` };
  made.invites.push(await call(asA, "create_invite", { email: I.email, role: "instructor", token_hash: sha(tI) }));
  made.invites.push(await call(asA, "create_invite", { email: G.email, role: "grader", token_hash: sha(tG) }));
  const { data: invRows } = await admin.from("staff_invites").select("email, role").in("email", [I.email, G.email]);
  ok(invRows?.length === 2, "invites are saved in staff_invites");
  const anon = createClient(URL_, ANON, { auth: { persistSession: false } });
  const look = (await anon.rpc("invite_lookup", { p_token_hash: sha(tI) })).data;
  ok(look?.state === "ok" && look.role === "instructor", "invite link works before sign-in");
  for (const [u, n] of [[I, "Instructor"], [G, "Grader"]]) {
    const { data, error } = await admin.auth.admin.createUser({ email: u.email, email_confirm: true, user_metadata: { full_name: "Test " + n } });
    if (error) throw error;
    u.id = data.user.id; made.users.push(u.id);
  }
  ok((await admin.rpc("accept_invite", { p_token_hash: sha(tI), p_user_id: S.id })).data?.ok === false, "invite refuses the wrong account");
  ok((await admin.rpc("accept_invite", { p_token_hash: sha(tI), p_user_id: I.id })).data?.ok === true, "instructor accepts the invite");
  ok((await admin.rpc("accept_invite", { p_token_hash: sha(tG), p_user_id: G.id })).data?.ok === true, "grader accepts the invite");
  const roles = (await admin.from("profiles").select("id, role").in("id", [I.id, G.id])).data;
  ok(roles.find((r) => r.id === I.id)?.role === "instructor" && roles.find((r) => r.id === G.id)?.role === "grader", "roles are set in the database");
  const asI = await signIn(I), asG = await signIn(G);

  console.log("Course and enrollment");
  const dom = (await asI.from("domains").select("id").eq("name", "AI/ML")).data[0].id;
  const course = await call(asI, "upsert_course", { name: `TEST course ${tag}`, domain_id: dom, starts_on: "2027-01-04", ends_on: "2027-02-26", seats: 5, schedule_text: "Mon–Fri · 9:30 PM IST", description: "Smoke test", status: "open" });
  made.courses.push(course);
  await call(asS, "request_enrollment", { course_id: course });
  const { data: req } = await asI.from("enrollments").select("id, status").eq("course_id", course);
  ok(req?.[0]?.status === "requested", "student's request is in enrollments");
  await call(asI, "decide_enrollment", { enrollment_ids: [req[0].id], approve: true });
  ok((await admin.from("enrollments").select("status").eq("id", req[0].id)).data[0].status === "approved", "instructor's approval is saved");
  ok((await admin.from("email_outbox").select("id").eq("dedupe_key", `enrollment:${req[0].id}:approved`)).data.length === 1, "approval email queued");

  console.log("Assignment and upload to Storage");
  await call(asI, "add_course_grader", { course_id: course, email: G.email });
  const aid = await call(asI, "upsert_assignment", { course_id: course, title: "Week 4: Linear regression", instructions: "Notebook", due_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    allowed_types: ["ipynb", "py"], late_policy: "accept", graders: [G.id], rubric: [{ label: "Correctness", max_points: 6 }, { label: "Style", max_points: 4 }], publish: true });
  const bytes = readFileSync(new URL("../../test-files/good/linear_regression.ipynb", import.meta.url));
  const b = await call(asS, "begin_submission", { assignment_id: aid, files: [{ name: "linear_regression.ipynb", size: bytes.length, type: "application/json" }] });
  const path = b.files[0].storage_path; made.paths.push(path);
  const { data: up, error: upErr } = await asS.storage.from("submissions").createSignedUploadUrl(path);
  if (upErr) throw upErr;
  const put = await fetch(up.signedUrl, { method: "PUT", body: bytes, headers: { "content-type": "application/json", "x-upsert": "false" } });
  ok(put.ok, `file uploaded straight to Storage (${put.status})`);
  const { data: blob } = await asS.storage.from("submissions").download(path);
  ok(blob && (await blob.arrayBuffer()).byteLength === bytes.length, "server can read the bytes back to check them");
  const other = await asI.storage.from("submissions").createSignedUploadUrl(path.replace(S.id, I.id));
  ok(!!other.error, "nobody can upload to a path that wasn't reserved for them");
  ok((await call(asS, "finish_submission", { submission_id: b.submission_id, version: b.version, checks: [{ file_id: b.files[0].id, ok: true, note: null, zip_listing: null }] })).ok, "submission recorded");

  console.log("Grading and release");
  ok((await call(asG, "claim_submission", { submission_id: b.submission_id })).ok, "grader opens it (hold taken)");
  const gd = (await asG.storage.from("submissions").createSignedUrl(path, 60)).data;
  ok(!!gd?.signedUrl, "grader gets a 60-second download link");
  const crit = (await asG.from("rubric_criteria").select("id, position").eq("assignment_id", aid).order("position")).data;
  await call(asG, "save_grade", { submission_id: b.submission_id, criterion_scores: { [crit[0].id]: 5, [crit[1].id]: 4 }, feedback: "Clear and correct." });
  ok((await asS.from("grades").select("id")).data.length === 0, "student can't see the draft");
  await call(asI, "approve_grades", { submission_ids: [b.submission_id] });
  const g = (await asS.from("grades").select("score, status")).data[0];
  ok(g?.score == 9 && g.status === "approved", "student sees the released grade (9/10)");
  ok((await asS.from("profiles").select("id").eq("id", G.id)).data.length === 1 && (await asG.from("profiles").select("id").eq("role", "student").neq("id", S.id)).data.length === 0, "privacy: grader sees only their students");

  console.log("Announcements and red counts (migration 0005)");
  const annId = await call(asI, "post_announcement", { course_id: course, title: "Smoke notice", body: "Portal only." });
  ok((await admin.from("email_outbox").select("id").like("dedupe_key", `announcement:${annId}%`)).data.length === 0, "posting an announcement queues no email");
  const t0 = new Date().toISOString();
  await call(asS, "mark_seen", { course_id: course, sections: ["assignments", "announcements", "grades"] });
  const seen = (await asS.from("section_seen").select("section, seen_at")).data ?? [];
  ok(seen.length === 3 && seen.every((x) => x.seen_at >= t0.slice(0, 19)), "opening a tab records it as seen, so its count clears");
  ok(((await asI.from("section_seen").select("user_id")).data ?? []).length === 0, "nobody else can read a student's seen times");

  console.log("Abandoned uploads");
  const ab = await call(asS, "begin_submission", { assignment_id: aid, files: [{ name: "draft.py", size: 10, type: "text/x-python" }] });
  const abPath = ab.files[0].storage_path; made.paths.push(abPath);
  const { data: abUp } = await asS.storage.from("submissions").createSignedUploadUrl(abPath);
  await fetch(abUp.signedUrl, { method: "PUT", body: "print(1)\n", headers: { "content-type": "text/x-python" } });
  await admin.from("submission_files").update({ created_at: new Date(Date.now() - 2 * 864e5).toISOString() }).eq("id", ab.files[0].id);
  const n = await cleanAbandonedUploads(admin);
  ok(n >= 1 && !(await admin.from("submission_files").select("id").eq("id", ab.files[0].id)).data.length, "an upload left unfinished for a day is cleared");
  ok(!(await admin.storage.from("submissions").download(abPath)).data, "its stored file is removed");
  ok((await admin.from("submissions").select("current_version").eq("id", b.submission_id)).data[0]?.current_version === 1, "the finished submission is untouched");

  console.log("Deleting accounts");
  const gd2 = await call(asA, "begin_delete_user", { user_id: G.id });
  ok(gd2.name === "Test Grader", "admin can delete the grader");
  await admin.auth.admin.deleteUser(G.id);
  const gr = (await admin.from("grades").select("score, graded_by").eq("submission_id", b.submission_id)).data[0];
  ok(gr?.score == 9 && gr.graded_by === null, "the grade they gave stays, without their name");
  const sd = await call(asS, "begin_delete_user", { user_id: S.id });
  ok(sd.paths.includes(path), "student deletes their own account; their file is listed");
  await admin.storage.from("submissions").remove(sd.paths);
  await admin.auth.admin.deleteUser(S.id);
  const leftS = (await admin.from("submissions").select("id").eq("student_id", S.id)).data.length + (await admin.from("enrollments").select("id").eq("student_id", S.id)).data.length;
  ok(leftS === 0, "their enrollment, submission and grade are gone");
  ok(!(await admin.storage.from("submissions").download(path)).data, "their stored file is gone");
} catch (e) {
  fail++; console.log("  ✗ stopped: " + (e.message || e));
} finally {
  console.log("Cleaning up test data");
  if (made.paths.length) await admin.storage.from("submissions").remove(made.paths);
  if (made.courses.length) await admin.from("courses").delete().in("id", made.courses);
  await admin.from("staff_invites").delete().like("email", `smelearn.test.%.${tag}@example.com`);
  await admin.from("audit_log").delete().in("actor_id", made.users);
  for (const id of made.users) await admin.auth.admin.deleteUser(id).catch(() => null);
  const left = (await admin.from("profiles").select("id").in("id", made.users)).data?.length ?? 0;
  console.log(left ? `  ✗ ${left} test profiles left` : "  ✓ test accounts and data removed");
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
