import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { layout, sendEmail } from "@/lib/email";
import { describeSession, todayIST } from "@/lib/schedule";

// All functions here run with the service role AFTER the caller's permission was checked.
// They never throw: a failed email must not break the user's action.
const safe = <A extends unknown[]>(fn: (...a: A) => Promise<unknown>) =>
  async (...a: A) => {
    try {
      await fn(...a);
    } catch (e) {
      console.error("[notify]", e);
    }
  };

async function batchStudents(batchId: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("enrollments")
    .select("profiles!enrollments_student_id_fkey(id, email, name, time_zone, status)")
    .eq("batch_id", batchId)
    .eq("status", "approved")
    .returns<{ profiles: { id: string; email: string; name: string | null; time_zone: string | null; status: string } }[]>();
  return (data ?? []).map((d) => d.profiles).filter((p) => p && p.status === "active");
}

async function batchMentors(batchId: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("batch_mentors")
    .select("profiles!batch_mentors_mentor_id_fkey(id, email, name)")
    .eq("batch_id", batchId)
    .returns<{ profiles: { id: string; email: string; name: string | null } }[]>();
  return (data ?? []).map((d) => d.profiles).filter(Boolean);
}

export const notifyWelcome = safe(async (userId: string) => {
  const db = createAdminClient();
  const { data: p } = await db.from("profiles").select("id, email, name, role").eq("id", userId).single();
  if (!p) return;
  await sendEmail({
    kind: "welcome", entityId: p.id, to: [p],
    subject: "Welcome to SMATech LMS",
    html: layout(`Welcome, ${p.name ?? ""}`.trim(), [
      p.role === "student"
        ? "Your profile is set up. Next, open the portal and request to join your batch. Once your mentor approves you, you'll see the Zoom link, notes, recordings and assignments in one place."
        : "Your account is ready. Open the portal to see your batches.",
    ], { label: "Open SMATech LMS", path: "/" }),
  });
});

export const notifyEnrollment = safe(async (enrollmentIds: string[], status: string) => {
  if (!["approved", "rejected", "removed"].includes(status)) return;
  const db = createAdminClient();
  const { data } = await db
    .from("enrollments")
    .select("id, batch_id, batches(name), profiles!enrollments_student_id_fkey(id, email, name)")
    .in("id", enrollmentIds)
    .eq("status", status)
    .returns<{ id: string; batch_id: string; batches: { name: string }; profiles: { id: string; email: string; name: string | null } }[]>();
  for (const e of data ?? []) {
    const msg =
      status === "approved"
        ? { s: `You're in: ${e.batches.name}`, l: [`Your request to join ${e.batches.name} was approved. The Zoom link, schedule, notes and recordings are now on your dashboard.`], cta: { label: "Open my batch", path: `/batches/${e.batch_id}` } }
        : status === "rejected"
          ? { s: `About your request for ${e.batches.name}`, l: [`Your request to join ${e.batches.name} wasn't approved this time. Reply to your mentor or the SMATech team if you think this is a mistake.`], cta: { label: "See open batches", path: "/student" } }
          : { s: `You've been removed from ${e.batches.name}`, l: [`You no longer have access to ${e.batches.name}. Contact the SMATech team if you have questions.`], cta: undefined };
    await sendEmail({ kind: `enrollment_${status}`, entityId: e.id, to: [e.profiles], subject: msg.s, html: layout(msg.s, msg.l, msg.cta) });
  }
});

export const notifySessionChanged = safe(async (sessionId: string) => {
  const db = createAdminClient();
  const { data: s } = await db
    .from("sessions")
    .select("id, batch_id, date, start_time_ist, zoom_link, status, updated_at, batches(name, zoom_link)")
    .eq("id", sessionId)
    .single<{ id: string; batch_id: string; date: string; start_time_ist: string; zoom_link: string | null; status: string; updated_at: string; batches: { name: string; zoom_link: string | null } }>();
  if (!s || s.date < todayIST()) return;
  const students = await batchStudents(s.batch_id);
  // one email per change: key on the session's state
  const key = `${s.id}:${s.status}:${s.start_time_ist}:${s.zoom_link ?? ""}`;
  for (const st of students) {
    const when = describeSession(s, st.time_zone);
    const cancelled = s.status === "cancelled";
    const subject = cancelled ? `Cancelled: ${s.batches.name} on ${s.date}` : `Change for ${s.batches.name}: ${when}`;
    await sendEmail({
      kind: "session_change", entityId: key, to: [st], subject,
      html: layout(subject, cancelled ? [`The session on ${when} is cancelled.`] : [`The session is now at ${when}.`, s.zoom_link ? "This session uses a different Zoom link. Use the Join button on your dashboard." : ""].filter(Boolean), { label: "Open dashboard", path: "/student" }),
    });
  }
});

export const notifyBatchLinkChanged = safe(async (batchId: string, link: string) => {
  const db = createAdminClient();
  const { data: b } = await db.from("batches").select("name").eq("id", batchId).single();
  const students = await batchStudents(batchId);
  await sendEmail({
    kind: "zoom_link_change", entityId: `${batchId}:${link}`, to: students,
    subject: `New Zoom link for ${b?.name ?? "your batch"}`,
    html: layout(`New Zoom link for ${b?.name ?? "your batch"}`, ["Your batch has a new recurring Zoom link. The Join button on your dashboard already uses it."], { label: "Open dashboard", path: `/batches/${batchId}` }),
  });
});

export const notifyAssignmentPublished = safe(async (assignmentId: string) => {
  const db = createAdminClient();
  const { data: a } = await db.from("assignments").select("id, batch_id, title, due_at, is_capstone, published").eq("id", assignmentId).single();
  if (!a?.published) return;
  const students = await batchStudents(a.batch_id);
  for (const st of students) {
    const due = a.due_at ? new Intl.DateTimeFormat("en-US", { timeZone: st.time_zone ?? "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(a.due_at)) : null;
    await sendEmail({
      kind: "assignment_published", entityId: a.id, to: [st],
      subject: `${a.is_capstone ? "Capstone" : "New assignment"}: ${a.title}`,
      html: layout(a.title, [`A new ${a.is_capstone ? "capstone milestone" : "assignment"} is up.`, due ? `Due ${due}.` : ""].filter(Boolean), { label: "View assignment", path: `/batches/${a.batch_id}/assignments/${a.id}` }),
    });
  }
});

export const notifyGrade = safe(async (submissionId: string) => {
  const db = createAdminClient();
  const { data: s } = await db
    .from("submissions")
    .select("id, graded_at, marks, assignments(id, batch_id, title, max_marks), profiles!submissions_student_id_fkey(id, email)")
    .eq("id", submissionId)
    .single<{ id: string; graded_at: string | null; marks: number | null; assignments: { id: string; batch_id: string; title: string; max_marks: number }; profiles: { id: string; email: string } }>();
  if (!s?.graded_at) return;
  await sendEmail({
    kind: "grade_released", entityId: `${s.id}:${s.graded_at}`, to: [s.profiles],
    subject: `Graded: ${s.assignments.title}`,
    html: layout(`Your work on "${s.assignments.title}" was graded`, [`Marks: ${s.marks ?? "—"} / ${s.assignments.max_marks}. Open the portal to read your mentor's feedback.`], { label: "See feedback", path: `/batches/${s.assignments.batch_id}/assignments/${s.assignments.id}` }),
  });
});

export const notifyAnnouncement = safe(async (announcementId: string) => {
  const db = createAdminClient();
  const { data: a } = await db.from("announcements").select("id, batch_id, title, body").eq("id", announcementId).single();
  if (!a) return;
  let to: { id: string; email: string }[];
  if (a.batch_id) to = [...(await batchStudents(a.batch_id)), ...(await batchMentors(a.batch_id))];
  else to = (await db.from("profiles").select("id, email").eq("status", "active")).data ?? [];
  await sendEmail({ kind: "announcement", entityId: a.id, to, subject: a.title, html: layout(a.title, [a.body], { label: "Open SMATech LMS", path: "/announcements" }) });
});

/** Daily job: assignments due tomorrow, and weekly low-attendance alerts. */
export async function runDailyReminders() {
  const db = createAdminClient();
  const now = new Date();
  const in24 = new Date(now.getTime() + 24 * 3600_000);
  const in48 = new Date(now.getTime() + 48 * 3600_000);
  let count = 0;

  // Due tomorrow (due in 24-48h from now), only to students who haven't submitted.
  const { data: due } = await db.from("assignments").select("id, batch_id, title, due_at").eq("published", true).gte("due_at", in24.toISOString()).lt("due_at", in48.toISOString());
  for (const a of due ?? []) {
    const students = await batchStudents(a.batch_id);
    const { data: subs } = await db.from("submissions").select("student_id").eq("assignment_id", a.id);
    const missing = students.filter((s) => !subs?.some((x) => x.student_id === s.id));
    count += await sendEmail({
      kind: "due_tomorrow", entityId: a.id, to: missing,
      subject: `Due tomorrow: ${a.title}`,
      html: layout(`Reminder: "${a.title}" is due tomorrow`, ["You haven't submitted yet. Push your work to your repo and submit the link in the portal."], { label: "Submit now", path: `/batches/${a.batch_id}/assignments/${a.id}` }),
    });
  }

  // Low attendance (<75%), at most once a week per student, to the student and their mentors.
  const week = `${now.getUTCFullYear()}-w${Math.ceil(((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)}`;
  const { data: low } = await db.from("attendance_summary").select("batch_id, student_id, percent, sessions_counted").lt("percent", 75).gte("sessions_counted", 3);
  for (const r of low ?? []) {
    const { data: st } = await db.from("profiles").select("id, email, name, status").eq("id", r.student_id).single();
    if (!st || st.status !== "active") continue;
    const { data: b } = await db.from("batches").select("name, status").eq("id", r.batch_id).single();
    if (!b || b.status === "closed") continue;
    count += await sendEmail({
      kind: "low_attendance", entityId: `${r.batch_id}:${r.student_id}:${week}`, to: [st],
      subject: `Your attendance in ${b.name} is ${r.percent}%`,
      html: layout(`Your attendance is ${r.percent}%`, [`You need at least 75% in ${b.name}. Please join every session from now on, and tell your mentor if something is getting in the way.`], { label: "See my attendance", path: `/batches/${r.batch_id}/attendance` }),
    });
    count += await sendEmail({
      kind: "low_attendance_mentor", entityId: `${r.batch_id}:${r.student_id}:${week}`, to: await batchMentors(r.batch_id),
      subject: `At risk: ${st.name ?? st.email} (${r.percent}%) in ${b.name}`,
      html: layout(`${st.name ?? st.email} is at ${r.percent}% attendance`, [`In ${b.name}, after ${r.sessions_counted} sessions.`], { label: "Open attendance", path: `/batches/${r.batch_id}/attendance` }),
    });
  }
  return count;
}
