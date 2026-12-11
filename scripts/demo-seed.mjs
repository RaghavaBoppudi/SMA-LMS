// Fills the database with clearly marked demo data so every screen can be reviewed.
// Batches are named "DEMO …", users are demo.*@example.com (no real inboxes; sign in with dev-login).
// Re-running replaces the previous demo data. Remove it all with: npm run demo:clear
// Usage: npm run demo:seed
import { createClient } from "@supabase/supabase-js";
import { clearDemo } from "./demo-clear.mjs";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };

// Small deterministic random so every run looks the same.
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const todayIST = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const ist = (date, time) => new Date(`${date}T${time}:00+05:30`).toISOString();

await clearDemo(db);

const track = must(await db.from("tracks").select("id, name").order("created_at").limit(1).single(), "track");

async function user(email, fields) {
  const created = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: fields.name } });
  if (created.error) throw new Error(`${email}: ${created.error.message}`);
  const id = created.data.user.id;
  must(await db.from("profiles").update({ status: "active", ...fields }).eq("id", id), `profile ${email}`);
  return { id, email, ...fields };
}

await user("demo.admin@example.com", { name: "Demo Admin", role: "admin", time_zone: "Asia/Kolkata" });
const mentor = await user("demo.mentor@example.com", { name: "Meera Iyer", role: "mentor", phone: "+91 98450 00000", time_zone: "Asia/Kolkata" });
const mentor2 = await user("demo.mentor2@example.com", { name: "Karthik Rao", role: "mentor", phone: "+91 98450 11111", time_zone: "Asia/Kolkata" });
must(await db.from("track_mentors").insert([{ track_id: track.id, mentor_id: mentor.id }, { track_id: track.id, mentor_id: mentor2.id }]), "track mentors");

const people = [
  ["Aarav Shah", "America/New_York", 0.96], ["Diya Patel", "America/Chicago", 0.92], ["Rohan Mehta", "America/Los_Angeles", 0.62],
  ["Ananya Reddy", "America/New_York", 0.88], ["Vikram Nair", "America/Denver", 0.79], ["Isha Kapoor", "America/Phoenix", 0.98],
  ["Arjun Menon", "America/Los_Angeles", 0.55], ["Sneha Kulkarni", "America/New_York", 0.9], ["Kabir Joshi", "America/Chicago", 0.84],
  ["Priya Sharma", "America/New_York", 0.94],
];
const students = [];
for (const [name, tz, rate] of people) {
  const slug = name.split(" ")[0].toLowerCase();
  students.push({ ...(await user(`demo.${slug}@example.com`, {
    name, role: "student", time_zone: tz, phone: `+1 555 01${String(students.length).padStart(2, "0")}`,
    github_profile: `https://github.com/demo-${slug}`, repo_url: `https://github.com/demo-${slug}/smatech-aiml`,
  })), rate });
}
const applicants = [];
for (const [name, tz] of [["Neha Gupta", "America/Chicago"], ["Siddharth Das", "America/New_York"], ["Tara Bose", "America/Los_Angeles"]]) {
  const slug = name.split(" ")[0].toLowerCase();
  applicants.push(await user(`demo.${slug}@example.com`, { name, role: "student", time_zone: tz, github_profile: `https://github.com/demo-${slug}` }));
}
// One user who signed in but never finished the profile form.
const pend = await db.auth.admin.createUser({ email: "demo.pending@example.com", email_confirm: true });
if (pend.error) throw pend.error;

// Running batch with history, plus an open batch taking requests.
const start = addDays(todayIST, -40);
const running = must(await db.from("batches").insert({
  track_id: track.id, name: "DEMO · AI/ML Evening Batch", status: "running", start_date: start, end_date: addDays(start, 120),
  days: [1, 2, 3, 4, 5], start_time_ist: "21:30", duration_min: 90, capacity: 40,
  zoom_link: "https://zoom.us/j/0000000000", zoom_meeting_id: "000 000 0000", created_by: mentor.id,
  description: "Demo batch. Evening IST sessions, Monday to Friday, which is morning for US students.\nSQL → Python → Statistics → ML → NLP → GenAI, ending with a capstone project.",
}).select().single(), "running batch");
const open = must(await db.from("batches").insert({
  track_id: track.id, name: "DEMO · AI/ML Weekend Batch", status: "open", start_date: addDays(todayIST, 30), end_date: addDays(todayIST, 200),
  days: [6, 7], start_time_ist: "20:00", duration_min: 120, capacity: 25, created_by: mentor2.id,
  description: "Demo batch open for enrollment. Saturday and Sunday, 2 hours.",
}).select().single(), "open batch");
must(await db.from("batch_mentors").insert([
  { batch_id: running.id, mentor_id: mentor.id }, { batch_id: running.id, mentor_id: mentor2.id }, { batch_id: open.id, mentor_id: mentor2.id },
]), "batch mentors");

must(await db.from("enrollments").insert(students.map((s) => ({
  batch_id: running.id, student_id: s.id, status: "approved", decided_by: mentor.id, decided_at: ist(addDays(start, -3), "12:00"),
}))), "enrollments");
must(await db.from("enrollments").insert([
  ...applicants.map((s) => ({ batch_id: open.id, student_id: s.id, status: "requested" })),
  { batch_id: open.id, student_id: students[0].id, status: "requested" },
]), "requests");

// Sessions: every weekday of the running batch; past ones held (one cancelled holiday).
const topics = ["SQL basics: SELECT, WHERE", "SQL joins", "Aggregations and GROUP BY", "Window functions", "Database design and normalisation",
  "Data warehousing: star schema", "Python refresher", "Pandas: DataFrames", "Pandas: cleaning data", "Visualisation with Matplotlib",
  "Statistics: distributions", "Hypothesis testing", "Linear regression", "Classification", "Model evaluation", "Trees and ensembles",
  "Feature engineering", "NLP basics: tokenisation", "Word embeddings", "Transformer architecture", "Prompt engineering", "Building with LLM APIs", "RAG basics", "Capstone kickoff"];
const sessionRows = [];
for (let d = start, i = 0; d <= running.end_date; d = addDays(d, 1)) {
  const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
  if (dow === 0 || dow === 6) continue;
  const past = d < todayIST;
  const holiday = i === 12;
  sessionRows.push({
    batch_id: running.id, date: d, start_time_ist: i === 7 ? "20:30" : "21:30", topic: topics[i % topics.length],
    status: holiday ? "cancelled" : past ? "held" : "scheduled",
  });
  i++;
}
const sessions = must(await db.from("sessions").insert(sessionRows).select("id, date, status"), "sessions");
must(await db.from("sessions").insert({ batch_id: open.id, date: open.start_date, start_time_ist: "20:00", topic: "Orientation", status: "scheduled" }), "open session");

// Attendance for held sessions (all confirmed except the most recent one, which is left for the mentor to review).
const held = sessions.filter((s) => s.status === "held").sort((a, b) => a.date.localeCompare(b.date));
const att = [];
held.forEach((s, idx) => {
  const last = idx === held.length - 1;
  for (const st of students) {
    const r = rnd();
    const status = r < st.rate ? "present" : r < st.rate + (1 - st.rate) / 2 ? "partial" : rnd() < 0.15 ? "excused" : "absent";
    const minutes = status === "present" ? 75 + Math.floor(rnd() * 15) : status === "partial" ? 25 + Math.floor(rnd() * 30) : 0;
    att.push({ session_id: s.id, student_id: st.id, status, minutes, source: "csv", confirmed_by: last ? null : mentor.id, confirmed_at: last ? null : ist(s.date, "23:30") });
  }
});
must(await db.from("attendance").insert(att), "attendance");

// Notes and recordings (placeholder links until Google Drive is connected).
const mats = held.slice(-8).flatMap((s, i) => [
  { batch_id: running.id, session_id: s.id, type: "recording", title: `Recording · ${sessionRows.find((r) => r.date === s.date).topic}`, url: `https://example.com/demo/recording-${i + 1}`, uploaded_by: mentor.id, created_at: ist(s.date, "23:45") },
  ...(i % 2 ? [] : [{ batch_id: running.id, session_id: s.id, type: "note", title: `Notes · ${sessionRows.find((r) => r.date === s.date).topic}`, url: `https://example.com/demo/notes-${i + 1}.pdf`, uploaded_by: mentor.id, created_at: ist(s.date, "23:50") }]),
]);
mats.push({ batch_id: running.id, type: "other", title: "Course handbook and setup guide", url: "https://example.com/demo/handbook.pdf", uploaded_by: mentor.id, created_at: ist(start, "10:00") });
must(await db.from("materials").insert(mats), "materials");

// Assignments
const rubricLines = [
  { key: "sql", label: "SQL", max: 10 }, { key: "python_pandas", label: "Python / Pandas", max: 10 }, { key: "visualisation", label: "Data visualisation", max: 10 },
  { key: "warehousing", label: "Data warehousing", max: 10 }, { key: "db_design", label: "Database design (normalisation)", max: 10 }, { key: "statistics", label: "Statistics", max: 10 },
  { key: "ml", label: "Machine learning", max: 10 }, { key: "nlp", label: "NLP basics", max: 10 }, { key: "transformers", label: "Transformer architecture", max: 10 },
  { key: "genai", label: "Prompt engineering & GenAI", max: 10 },
];
const asg = [
  { title: "SQL practice set: joins and aggregations", due: -28, tags: ["SQL"], instructions: "Solve the 15 queries in week1/sql-practice.md on the sample retail database. Commit one .sql file per question." },
  { title: "Design a normalised schema", due: -18, tags: ["DB design", "Warehousing"], instructions: "Take the flat orders.csv and design a 3NF schema plus a star schema for reporting. Include an ER diagram image." },
  { title: "Pandas data cleaning", due: -7, tags: ["Python", "Pandas"], instructions: "Clean the messy housing dataset: fix types, handle missing values, remove duplicates. Explain each step in a notebook." },
  { title: "Exploratory analysis with charts", due: 5, tags: ["Visualisation", "Statistics"], instructions: "Pick a public dataset and produce 6 charts that tell a story. Write a short summary of what you found." },
  { title: "Capstone project", due: 75, tags: ["SQL", "Python", "ML", "GenAI"], capstone: true, instructions: "End-to-end project covering every topic of the course. Scored on the 10-topic rubric, 10 points each." },
];
const assignments = must(await db.from("assignments").insert(asg.map((a) => ({
  batch_id: running.id, title: a.title, instructions: a.instructions, due_at: ist(addDays(todayIST, a.due), "23:59"),
  max_marks: 100, is_capstone: !!a.capstone, rubric: a.capstone ? rubricLines : null, topic_tags: a.tags,
  published: true, published_at: ist(addDays(todayIST, a.due - 10), "10:00"), allow_resubmit: true, created_by: mentor.id,
}))).select("id, title, due_at, is_capstone"), "assignments");
must(await db.from("assignments").insert({
  batch_id: running.id, title: "Regression mini-project (draft)", instructions: "Draft, not visible to students yet.", due_at: ist(addDays(todayIST, 20), "23:59"),
  max_marks: 50, topic_tags: ["ML"], published: false, created_by: mentor.id,
}), "draft assignment");

const subs = [];
assignments.forEach((a, ai) => {
  const due = new Date(a.due_at);
  for (const st of students) {
    const slug = st.email.split(".")[1].split("@")[0];
    const pastDue = due < new Date();
    const willSubmit = a.is_capstone ? rnd() < 0.3 : pastDue ? rnd() < st.rate + 0.05 : rnd() < 0.4;
    if (!willSubmit) continue;
    const late = pastDue && rnd() < 0.15;
    const submitted = new Date(due.getTime() + (late ? 1 : -1) * (2 + rnd() * 48) * 3600e3);
    const graded = pastDue && ai < 2 ? true : ai === 2 ? rnd() < 0.5 : a.is_capstone && subs.filter((s) => s.assignment_id === a.id && s.marks != null).length === 0;
    let marks = null, rubric_scores = null;
    if (graded) {
      if (a.is_capstone) {
        rubric_scores = Object.fromEntries(rubricLines.map((l) => [l.key, 5 + Math.floor(rnd() * 6)]));
        marks = Object.values(rubric_scores).reduce((t, v) => t + v, 0);
      } else marks = Math.round(55 + st.rate * 30 + rnd() * 15);
    }
    subs.push({
      assignment_id: a.id, student_id: st.id, repo_url: `https://github.com/demo-${slug}/smatech-aiml/tree/main/${a.is_capstone ? "capstone" : `week${ai + 1}`}`,
      note: rnd() < 0.3 ? "I wasn't sure about the last part, would love feedback on it." : null,
      submitted_at: submitted.toISOString(), is_late: late, marks, rubric_scores,
      feedback: graded ? (marks >= 85 ? "Excellent work. Clean and well explained." : marks >= 70 ? "Good work. See inline comments on the repo for a few improvements." : "Please revisit the edge cases and resubmit if you can.") : null,
      graded_by: graded ? mentor.id : null, graded_at: graded ? new Date(submitted.getTime() + 36 * 3600e3).toISOString() : null,
    });
  }
});
must(await db.from("submissions").insert(subs), "submissions");

const admin = await db.from("profiles").select("id").eq("role", "admin").limit(1).maybeSingle();
must(await db.from("announcements").insert([
  { batch_id: running.id, title: "[DEMO] Thursday's session moves to 8:30 PM IST", body: "Only this week: we start an hour earlier on Thursday. Same Zoom link.", author_id: mentor.id, created_at: ist(addDays(todayIST, -2), "11:00") },
  { batch_id: running.id, title: "[DEMO] Capstone brief is out", body: "The capstone brief is now in Assignments. Start forming ideas this week; we'll discuss them in Friday's session.", author_id: mentor.id, created_at: ist(addDays(todayIST, -6), "18:00") },
  { batch_id: null, title: "[DEMO] Welcome to the SMATech LMS", body: "Sessions, attendance, notes, recordings and assignments now all live here. Reply to your mentor if anything looks off.", author_id: admin.data?.id ?? null, created_at: ist(addDays(todayIST, -30), "10:00") },
]), "announcements");

console.log(`Demo data ready:
  batches: "${running.name}" (running, ${sessions.length} sessions, ${held.length} held) and "${open.name}" (open, ${applicants.length + 1} requests)
  admin:   demo.admin@example.com
  mentor:  demo.mentor@example.com      students: demo.aarav@example.com, demo.rohan@example.com (low attendance), …
  sign in: node --env-file=.env.local scripts/dev-login.mjs demo.mentor@example.com
  remove:  npm run demo:clear`);
