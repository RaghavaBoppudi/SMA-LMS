import { redirect } from "next/navigation";
import { catalog, getViewer, staffCourses } from "@/lib/queries";
import { ActBtn, TopBar } from "@/components/client";
import { Empty, Hd, I, List, Pill, Row, Seg } from "@/components/ui";
import { NewCourseButton } from "@/components/views/common";
import { requestEnrollment, withdrawRequest } from "@/lib/actions";
import { cap, fmtRange } from "@/lib/format";

export default async function Courses({ searchParams }: { searchParams: Promise<{ cs?: string }> }) {
  const v = (await getViewer())!;
  if (v.role === "grader") redirect("/grade");
  const sp = await searchParams;
  return v.role === "student" ? <StudentCourses /> : <StaffCourses admin={v.role === "admin"} seg={sp.cs} />;
}

async function StudentCourses() {
  const v = (await getViewer())!;
  const { enrolled, requested, available } = await catalog(v);
  return (
    <div className="wrapc">
      <TopBar title="Courses" />
      <Hd t="Courses" s="One course per subject at a time" />
      <h2>Enrolled</h2>
      {enrolled.length ? (
        <List>{enrolled.map((c) => <Row key={c.id} t={c.name} s={`${c.schedule_text} · ${c.instructor}${c.status === "closed" ? " · closed" : ""}`} ic="book" ict={c.status === "closed" ? "" : "o"} href={`/courses/${c.id}`} />)}</List>
      ) : (
        <div className="card empty" style={{ padding: 28 }}>You’re not enrolled in anything yet. Pick a course below.</div>
      )}
      {requested.length > 0 && (
        <>
          <h2>Waiting for approval</h2>
          <List>{requested.map((c) => <Row key={c.id} t={c.name} s={`Requested · ${c.instructor} usually replies within a day`} ic="hourglass" chev={false} rt={<ActBtn action={withdrawRequest.bind(null, c.id)} label="Withdraw" cls="t sm" />} />)}</List>
        </>
      )}
      <h2>Available</h2>
      {!available.length && <div className="card empty" style={{ padding: 28 }}>No other courses are open right now.</div>}
      <div className="grid2">
        {available.map((c) => (
          <div key={c.id} className="card pad" style={{ display: "grid", gap: 10, alignContent: "start", opacity: c.locked || c.full ? 0.7 : 1 }}>
            <div className="eyebrow" style={{ margin: 0 }}>{c.domain}</div>
            <div style={{ font: "600 19px/1.25 var(--display)", letterSpacing: "-.018em" }}>{c.name}</div>
            <div style={{ color: "var(--ink2)" }}>{c.description}</div>
            <dl className="kv">
              <dt><I n="calendar" /></dt><dd>{fmtRange(c.starts_on, c.ends_on)} · 8 weeks</dd>
              <dt><I n="clock" /></dt><dd>{c.schedule_text}</dd>
              <dt><I n="person_2" /></dt><dd>{c.full ? "Full" : `${c.seats - c.taken} of ${c.seats} seats left`}</dd>
            </dl>
            <div style={{ marginTop: 6 }}>
              {c.locked ? <div className="note" style={{ margin: 0 }}><I n="lock" /> You’re already taking {/^[aeiou]/i.test(c.domain) ? "an" : "a"} {c.domain} course.</div>
                : c.full ? <div className="note" style={{ margin: 0 }}>This course is full.</div>
                : <ActBtn action={requestEnrollment.bind(null, c.id)} label="Request to join" />}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

async function StaffCourses({ admin, seg: s }: { admin: boolean; seg?: string }) {
  const v = (await getViewer())!;
  const all = await staffCourses(v);
  const seg = s ?? (admin ? "running" : "active");
  const cs = admin ? all.filter((c) => c.status === seg) : all.filter((c) => (seg === "active" ? c.status !== "closed" : c.status === "closed"));
  return (
    <div className="wrapc">
      <TopBar title="Courses" />
      <Hd t="Courses" s={admin ? "Every course across instructors." : undefined} />
      <div className="actions" style={{ justifyContent: "space-between", margin: "-8px 0 16px" }}>
        {admin ? <Seg name="cs" base="/courses" cur={seg} opts={[["running", "Running"], ["open", "Open"], ["draft", "Draft"], ["closed", "Closed"]]} />
          : <Seg name="cs" base="/courses" cur={seg} opts={[["active", "Active"], ["closed", "Closed"]]} />}
        {!admin && <NewCourseButton />}
      </div>
      {cs.length ? (
        <List>{cs.map((c) => <Row key={c.id} t={c.name} s={`${admin ? c.instructor + " · " : ""}${c.taken} of ${c.seats} · ${fmtRange(c.starts_on, c.ends_on)}`} ic="book" ict={c.status === "closed" ? "" : "o"} href={`/courses/${c.id}`} rt={<Pill c={c.status === "open" ? "g" : c.status === "running" ? "o" : ""}>{cap(c.status)}</Pill>} />)}</List>
      ) : <Empty ic="book" t="No courses here" s={admin ? "" : "Create a course to get started."} />}
    </div>
  );
}
