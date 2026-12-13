import { redirect } from "next/navigation";
import { getViewer, instructorHome, studentHome } from "@/lib/queries";
import { TopBar } from "@/components/client";
import { ActBtn } from "@/components/client";
import { BtnLink, Empty, Hd, List, Row, SecH } from "@/components/ui";
import { JoinButton, MessageButton, NewCourseButton } from "@/components/views/common";
import { withdrawRequest } from "@/lib/actions";
import { firstName, fmtDue, fmtTime, fmtToday, fmtWhen, greeting, plural, startsLabel, tzLabel } from "@/lib/format";
import Link from "next/link";

export default async function Home() {
  const v = (await getViewer())!;
  if (v.role === "grader") redirect("/grade");
  if (v.role === "admin") redirect("/admin");
  return v.role === "student" ? <StudentHome /> : <InstructorHome />;
}

async function StudentHome() {
  const v = (await getViewer())!;
  const h = await studentHome(v);
  const tz = v.time_zone;
  const label = h.next ? startsLabel(h.next.session.starts_at, tz) : null;
  return (
    <div className="wrapc">
      <TopBar title="Home" />
      <Hd t={`${greeting(tz)}, ${firstName(v.full_name)}`} eye={fmtToday(tz)} />
      {h.next ? (
        <div className="next">
          <div>
            <div className="when">{label && label !== "Tomorrow" && <span className="live" />}{label ?? "Next session"}</div>
            <h3>{h.next.session.topic}</h3>
            <p>{h.next.course.name} · {fmtWhen(h.next.session.starts_at, tz)}</p>
          </div>
          <div className="actions">
            {h.next.course.zoom_url ? <JoinButton zoom={h.next.course.zoom_url} topic={h.next.session.topic} student email={v.email} /> : <span className="note" style={{ margin: 0 }}>The Zoom link hasn’t been posted yet.</span>}
          </div>
        </div>
      ) : h.mine.length ? null : (
        <Empty ic="book" t="Start with a course" s="Browse what’s open and request a seat. Your instructor approves it."><BtnLink href="/courses">Browse courses</BtnLink></Empty>
      )}
      {h.due.length > 0 && (
        <>
          <SecH t="Coming up" />
          <List>{h.due.map((a) => <Row key={a.id} t={a.title} s={`Due ${fmtDue(a.due_at, tz)} · ${a.courseName}`} ic="doc_text" ict="o" href={`/assignments/${a.id}`} />)}</List>
        </>
      )}
      {(h.mine.length > 0 || h.requested.length > 0) && (
        <>
          <SecH t="My courses"><Link href="/courses">Browse courses</Link></SecH>
          <List>
            {h.mine.map((c) => <Row key={c.id} t={c.name} s={`${c.schedule_text} · ${c.instructor}`} ic="book" href={`/courses/${c.id}`} />)}
            {h.requested.map((c) => <Row key={c.id} t={c.name} s="Waiting for instructor approval" ic="hourglass" rt={<ActBtn action={withdrawRequest.bind(null, c.id)} label="Withdraw" cls="t sm" />} chev={false} />)}
          </List>
        </>
      )}
      <p className="note" style={{ marginTop: 24 }}>Times show in {tzLabel(tz)} Time. Change it in Settings.</p>
    </div>
  );
}

async function InstructorHome() {
  const v = (await getViewer())!;
  const h = await instructorHome(v);
  const tz = v.time_zone;
  const items = [
    ...h.tonight.slice(0, 1).map(({ session, course }) => (
      <Row key={"s" + session.id} t={startsLabel(session.starts_at, tz) === "Tomorrow" ? "Next session" : "Start tonight’s session"} s={`${course.name} · ${session.topic} · ${fmtTime(session.starts_at, "Asia/Kolkata")} IST`} ic="videocam" ict="o" chev={false}
        rt={course.zoom_url ? <JoinButton zoom={course.zoom_url} topic={session.topic} student={false} cls="p sm" /> : <BtnLink href={`/courses/${course.id}/sessions`} cls="s sm">Add Zoom link</BtnLink>} />
    )),
    ...h.drafts.map(({ assignment, count }) => (
      <Row key={"d" + assignment.id} t={`Approve ${plural(count, "grade")}`} s={assignment.title} ic="checkmark_seal" ict="o" chev={false} rt={<BtnLink href={`/assignments/${assignment.id}/submissions?f=approve`} cls="s sm">Review</BtnLink>} />
    )),
    ...h.requests.map(({ course, count }) => (
      <Row key={"r" + course.id} t={plural(count, "join request")} s={course.name} ic="person_badge_plus" ict="o" chev={false} rt={<BtnLink href={`/courses/${course.id}/people?ppl=requests`} cls="s sm">Review</BtnLink>} />
    )),
  ];
  return (
    <div className="wrapc">
      <TopBar title="Today" />
      <Hd t={`${greeting(tz)}, ${firstName(v.full_name)}`} s={items.length ? `${plural(items.length, "thing")} for today.` : "Nothing needs you right now."} eye={fmtToday(tz)} />
      <div className="actions right" style={{ margin: "-12px 0 16px" }}><NewCourseButton cls="s" /></div>
      {items.length ? <List>{items}</List> : <Empty ic="checkmark_circle" t="You’re all set" s="Grades, requests and sessions that need you will appear here." />}
      {h.missing.length > 0 && (
        <>
          <SecH t="Worth a check-in" />
          <List>{h.missing.map((m) => <Row key={m.id} t={m.name} s={`Hasn’t submitted ${m.titles.join(", ")}`} av={m.name} chev={false} rt={<MessageButton courseId={m.courseId} studentId={m.id} name={m.name} />} />)}</List>
        </>
      )}
    </div>
  );
}
