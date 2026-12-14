// The course page's tabs (prototype CT.*), shared by students, instructors and admins.
import Link from "next/link";
import type { Viewer, CourseCard } from "@/lib/queries";
import * as Q from "@/lib/queries";
import * as A from "@/lib/actions";
import { ActBtn, SheetForm } from "@/components/client";
import { Banner, BtnLink, Empty, Fl, I, List, Pill, Row, SecH, Seg, Av } from "@/components/ui";
import { JoinButton, MessageButton } from "./common";
import { AnnounceForm, AssignmentSheet, CourseFileDrop, RequestsPicker } from "./course-client";
import { fmtDay, fmtDue, fmtSize, fmtTime, fmtWhen, plural, relTime, startsLabel, tzLabel, utcToZoned } from "@/lib/format";

type Ctx = { v: Viewer; cv: { course: CourseCard; teaches: boolean; adminView: boolean; enrolled: boolean }; sp: Record<string, string> };
const IST = "Asia/Kolkata";

export async function Home({ v, cv }: Ctx) {
  const c = cv.course;
  const h = await Q.courseHome(c.id);
  const stu = !cv.teaches;
  const tz = stu ? v.time_zone : IST;
  const label = h.next ? startsLabel(h.next.starts_at, tz) : null;
  return (
    <>
      {h.next && c.status !== "draft" && c.status !== "closed" && (
        <div className="next">
          <div>
            <div className="when">{label === "Today" || label?.startsWith("Starting") || label === "Live now" ? <span className="live" /> : null}{label ?? "Next session"}</div>
            <h3>{h.next.topic}</h3>
            <p>{stu ? fmtWhen(h.next.starts_at, tz) : `${fmtDay(h.next.starts_at, IST)} · ${fmtTime(h.next.starts_at, IST)} IST`}</p>
          </div>
          <div className="actions">
            {c.zoom_url ? <JoinButton zoom={c.zoom_url} topic={h.next.topic} student={stu} email={v.email} /> : <span className="note" style={{ margin: 0 }}>The Zoom link hasn’t been posted yet.</span>}
          </div>
        </div>
      )}
      {!stu && c.status !== "closed" && (!c.zoom_url || !h.assignments || !h.graders) && (
        <>
          <h2>Get this course ready</h2>
          <List>
            {c.zoom_url ? <Row t="Add the Zoom link" s="Done" ic="checkmark_circle_fill" ict="g" /> : <ZoomForm course={c} row={<Row t="Add the Zoom link" s="Students join sessions from it" ic="circle" button />} />}
            <Row t="Add a grader" s={h.graders ? `${h.graders} added` : "Optional. Without one, you grade everything"} ic={h.graders ? "checkmark_circle_fill" : "circle"} ict={h.graders ? "g" : ""} href={h.graders ? undefined : `/courses/${c.id}/people?ppl=graders`} />
            <Row t="Create the first assignment" s={h.assignments ? `${h.assignments} created` : "Students are emailed when it’s published"} ic={h.assignments ? "checkmark_circle_fill" : "circle"} ict={h.assignments ? "g" : ""} href={h.assignments ? undefined : `/courses/${c.id}/assignments`} />
          </List>
        </>
      )}
      {h.latest && (
        <>
          <SecH t="Latest announcement"><Link href={`/courses/${c.id}/announcements`}>See all</Link></SecH>
          <div className="card"><div className="ann"><b>{h.latest.title}</b><p>{h.latest.body}</p><small>{relTime(h.latest.created_at)}</small></div></div>
        </>
      )}
      {stu ? (
        <>
          <h2>Instructor</h2>
          <List><Row t={c.instructor} s="Instructor" av={c.instructor} /></List>
        </>
      ) : (
        <>
          <h2>This course</h2>
          <List>
            <Row t={`${c.taken} of ${c.seats} students`} ic="person_2" href={`/courses/${c.id}/people`} />
            <Row t={plural(h.graders, "grader")} ic="person_crop_circle_badge_checkmark" href={`/courses/${c.id}/people?ppl=graders`} />
            <Row t={plural(h.assignments, "assignment")} ic="doc_text" href={`/courses/${c.id}/assignments`} />
          </List>
        </>
      )}
      {!stu && !cv.adminView && c.status !== "closed" && (
        <>
          <h2>Course status</h2>
          <List>
            <Row t={c.status === "open" ? "Open for enrollment" : c.status === "running" ? "Running" : "Draft"} s="Closing makes the course read-only for students" ic="book" chev={false}
              rt={<ActBtn action={A.closeCourse.bind(null, c.id)} label="Close course" cls="d sm" confirm={{ title: `Close ${c.name}?`, msg: `Students keep read-only access. Their uploads are deleted after ${(await Q.getSettings()).retention_days} days, with reminders first.`, ok: "Close course" }} />} />
          </List>
        </>
      )}
      {cv.adminView && c.status !== "closed" && <p className="note">Only {c.instructor} can close this course.</p>}
    </>
  );
}

function ZoomForm({ course, row }: { course: CourseCard; row?: React.ReactNode }) {
  return (
    <SheetForm trigger={{ label: course.zoom_url ? "Edit" : "Add", cls: "t sm" }} row={row} title="Zoom link" ok="Save" action={A.setZoomUrl.bind(null, course.id)}>
      <Fl label="Meeting link" name="url" hint="Use one recurring meeting for the whole course. Turn on “Only authenticated users can join” in Zoom.">
        <input className="inp" name="url" type="url" defaultValue={course.zoom_url ?? ""} placeholder="https://zoom.us/j/…" />
      </Fl>
    </SheetForm>
  );
}

export async function Assignments({ v, cv }: Ctx) {
  const c = cv.course;
  if (!cv.teaches) {
    const rows = await Q.courseAssignmentsStudent(v, c.id);
    if (!rows.length) return <Empty ic="doc_text" t="No assignments yet" s="They appear here when your instructor publishes them." />;
    return (
      <List>
        {rows.map(({ assignment: a, submission: s, grade: g }) => {
          const past = Date.parse(a.due_at) < Date.now();
          const rt = g?.status === "approved" ? <b className="num-m" style={{ color: "var(--ink)" }}>{g.score}/{a.points}</b> : s ? <Pill c="g">Submitted</Pill> : past ? <Pill>Not submitted</Pill> : <Pill c="o">Due {fmtDay(a.due_at, v.time_zone)}</Pill>;
          return <Row key={a.id} t={a.title} s={`Due ${fmtDue(a.due_at, v.time_zone)} · ${a.points} points`} ic="doc_text" ict={past ? "" : "o"} rt={rt} href={`/assignments/${a.id}`} />;
        })}
      </List>
    );
  }
  const [rows, people] = await Promise.all([Q.courseAssignmentsStaff(c.id), Q.coursePeople(c.id)]);
  return (
    <>
      {c.status !== "closed" && <div className="actions right" style={{ margin: "-8px 0 14px" }}><AssignmentSheet courseId={c.id} graders={people.graders} /></div>}
      {rows.length ? (
        <List>
          {rows.map(({ assignment: a, graders, drafts, ungraded }) => (
            <Row key={a.id} t={a.title} s={`Due ${fmtDue(a.due_at, IST)} IST · Graders: ${graders.join(", ") || "you"}`} ic="doc_text" href={`/assignments/${a.id}/submissions`}
              rt={drafts ? <Pill c="o">{drafts} to approve</Pill> : ungraded ? <Pill>{ungraded} ungraded</Pill> : <Pill c="g">Up to date</Pill>} />
          ))}
        </List>
      ) : <Empty ic="doc_text" t="No assignments yet" s="Create the first one. Students are emailed when it’s published." />}
    </>
  );
}

export async function Sessions({ cv }: Ctx) {
  const c = cv.course;
  const sessions = await Q.courseSessions(c.id);
  const upcoming = sessions.filter((s) => Date.parse(s.starts_at) > Date.now() - 3 * 3600_000);
  const past = sessions.length - upcoming.length;
  return (
    <>
      <List>
        <Row t="Zoom meeting link" s={c.zoom_url ?? "Not set yet. Students will see “Link not posted yet”."} ic="link" ict="o" chev={false} rt={<ZoomForm course={c} />} />
      </List>
      <p className="note">Only signed-in Zoom users can join. Students are asked to sign in to Zoom with the same Google account. Attendance isn’t tracked in v1.</p>
      <SecH t="Schedule"><SessionForm courseId={c.id} /></SecH>
      {upcoming.length ? (
        <List>
          {upcoming.map((s) => {
            const lbl = startsLabel(s.starts_at, IST);
            return (
              <SessionForm key={s.id} courseId={c.id} session={s} row={
                <Row t={`${fmtDay(s.starts_at, IST)} · ${fmtTime(s.starts_at, IST)} IST`} s={s.topic} ic="calendar" ict={lbl === "Today" ? "o" : ""} button
                  rt={s.status === "cancelled" ? <Pill>Cancelled</Pill> : lbl === "Today" || lbl?.startsWith("Starting") ? <Pill c="o">Tonight</Pill> : null} chev />
              } />
            );
          })}
        </List>
      ) : <Empty ic="calendar" t="No upcoming sessions" s="Add the sessions students should join." />}
      {past > 0 && <p className="note">{plural(past, "earlier session")} not shown.</p>}
    </>
  );
}

function SessionForm({ courseId, session, row }: { courseId: string; session?: { id: string; starts_at: string; topic: string; status: string }; row?: React.ReactNode }) {
  const z = session ? utcToZoned(session.starts_at, IST) : { ymd: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), hhmm: "21:30" };
  return (
    <SheetForm trigger={{ label: "Add session", cls: "t sm", icon: "plus" }} row={row} title={session ? fmtDay(session.starts_at, IST) : "Add session"} ok={session ? "Save" : "Add"} action={A.saveSession.bind(null, courseId, session?.id ?? null)}>
      <Fl label="Topic" name="topic"><input className="inp" name="topic" defaultValue={session?.topic} placeholder="e.g. Office hours" /></Fl>
      <div className="two">
        <Fl label="Date" name="date"><input className="inp" type="date" name="date" defaultValue={z.ymd} /></Fl>
        <Fl label="Start time (IST)"><input className="inp" type="time" name="time" defaultValue={z.hhmm} step={900} /></Fl>
      </div>
      <small className="note" style={{ margin: 0 }}>Students see this in their own time zone.</small>
      {session && (session.status === "cancelled"
        ? <ActBtn action={A.setSessionStatus.bind(null, session.id, "scheduled")} label="Restore session" cls="s w" />
        : <ActBtn action={A.setSessionStatus.bind(null, session.id, "cancelled")} label="Cancel this session" cls="d w" />)}
    </SheetForm>
  );
}

export async function Files({ cv }: Ctx) {
  const c = cv.course;
  const files = await Q.courseFiles(c.id);
  const ins = cv.teaches;
  return (
    <>
      {ins && c.status !== "closed" && (
        <>
          <CourseFileDrop courseId={c.id} />
          <div className="actions" style={{ justifyContent: "space-between", margin: "12px 0 16px" }}>
            <span className="note" style={{ margin: 0 }}>Recordings stay in SMATech’s Google Drive or unlisted YouTube. Paste the link here.</span>
            <SheetForm trigger={{ label: "Add recording link", cls: "s sm", icon: "link" }} title="Recording link" ok="Add" action={A.addRecordingLink.bind(null, c.id)}>
              <Fl label="Title" name="title"><input className="inp" name="title" placeholder="Recording – Ensembles" /></Fl>
              <Fl label="Link" name="url" hint="Google Drive (shared with anyone who has the link) or unlisted YouTube."><input className="inp" name="url" type="url" placeholder="https://drive.google.com/…" /></Fl>
            </SheetForm>
          </div>
        </>
      )}
      {files.length ? (
        <List>
          {files.map((f) => {
            const href = f.kind === "recording" ? f.url! : `/files/course/${f.id}`;
            const meta = f.kind === "recording" ? `Recording link · ${relTime(f.created_at)}` : `${fmtSize(f.size_bytes)} · ${relTime(f.created_at)}`;
            return ins ? (
              <Row key={f.id} t={<a href={href} target="_blank" rel="noopener" style={{ color: "inherit" }}>{f.title}</a>} s={meta} ic={f.kind === "recording" ? "play_rectangle" : "doc_richtext"} ict="o" chev={false}
                rt={<ActBtn action={A.removeCourseFile.bind(null, f.id)} label="Remove" cls="d sm" confirm={{ title: `Remove ${f.title}?`, msg: "Students won’t see it any more.", ok: "Remove" }} />} />
            ) : (
              <a key={f.id} className="row ic" href={href} target="_blank" rel="noopener">
                <span className="ico o"><I n={f.kind === "recording" ? "play_rectangle" : "doc_richtext"} /></span>
                <span className="tx"><span className="t1" style={{ display: "block" }}>{f.title}</span><span className="t2" style={{ display: "block" }}>{meta}</span></span>
                <span className="rt"><i className="f7-icons chev">{f.kind === "recording" ? "arrow_up_right" : "arrow_down_circle"}</i></span>
              </a>
            );
          })}
        </List>
      ) : <Empty ic="folder" t="Nothing here yet" s={ins ? "Upload slides and notes, or add a recording link." : "Your instructor hasn’t shared any course content yet."} />}
    </>
  );
}

export async function Announcements({ cv }: Ctx) {
  const c = cv.course;
  const list = await Q.courseAnnouncements(c.id);
  const ins = cv.teaches;
  return (
    <>
      {ins && c.status !== "closed" && <AnnounceForm courseId={c.id} />}
      {list.length ? (
        <div className="card">
          {list.map((a) => (
            <div className="ann" key={a.id}>
              <div style={{ display: "flex", gap: 12, justifyContent: "space-between" }}>
                <b>{a.title}</b>
                {ins && <ActBtn action={A.deleteAnnouncement.bind(null, a.id)} label="Delete" cls="d sm" confirm={{ title: "Delete this announcement?", msg: "Students won’t see it any more.", ok: "Delete" }} />}
              </div>
              <p>{a.body}</p>
              <small>{a.author} · {relTime(a.created_at)}</small>
            </div>
          ))}
        </div>
      ) : <Empty ic="bell" t="No announcements" s="Nothing to read yet." />}
    </>
  );
}

export async function Grades({ v, cv }: Ctx) {
  const c = cv.course;
  if (!cv.teaches) return <StudentCourseGrades v={v} courseId={c.id} />;
  const gb = await Q.gradebook(c.id);
  const short = (t: string) => t.split(":")[0];
  return (
    <>
      <div className="actions" style={{ justifyContent: "space-between", margin: "-8px 0 14px" }}>
        <span className="note" style={{ margin: 0 }}>
          {gb.drafts.length ? <><span className="draft">{plural(gb.drafts.length, "draft grade")}</span> {gb.drafts.length === 1 ? "is" : "are"} waiting for your approval. Students can’t see them yet.</> : "Every grade is released."}
        </span>
        <div className="actions">
          <BtnLink href={`/api/export?course=${c.id}`} cls="s" icon="arrow_down_doc">Export</BtnLink>
          {gb.drafts.length > 0 && <ActBtn action={A.approveGrades.bind(null, gb.drafts)} label={`Approve ${gb.drafts.length}`} confirm={{ title: `Release ${plural(gb.drafts.length, "grade")}?`, msg: "Students see them straight away and get an email.", ok: "Release", red: false }} />}
        </div>
      </div>
      {gb.students.length ? (
        <div className="tw">
          <table>
            <thead><tr><th>Student</th>{gb.assignments.map((a) => <th key={a.id} className="num" title={a.title}>{short(a.title)}</th>)}</tr></thead>
            <tbody>
              {gb.students.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  {gb.assignments.map((a) => {
                    const x = gb.cell(a.id, s.id);
                    const past = Date.parse(a.due_at) < Date.now();
                    return (
                      <td key={a.id} className="num">
                        {!x ? <span style={{ color: "var(--ink3)", fontSize: 13 }}>{past ? "Missing" : "Not submitted"}</span> : (
                          <span className="gcell">
                            {x.grade?.status === "draft" ? <Link className="draft" href={`/grade/${c.id}/${s.id}/${a.id}`}>{x.grade.score}</Link>
                              : x.grade ? <Link href={`/grade/${c.id}/${s.id}/${a.id}`} style={{ color: "var(--ink)" }}>{x.grade.score}</Link>
                              : <Link href={`/grade/${c.id}/${s.id}/${a.id}`} style={{ color: "var(--ink2)", fontSize: 13 }}>Ungraded</Link>}
                            <Link className="btn s sm" href={`/grade/${c.id}/${s.id}/${a.id}`} aria-label={`View ${s.name}’s submission for ${a.title}`}>View</Link>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty ic="person_2" t="No students yet" s="Approve requests on the People tab." />}
    </>
  );
}

export async function StudentCourseGrades({ v, courseId }: { v: Viewer; courseId: string }) {
  const g = await Q.courseStudentGrades(v, courseId);
  return (
    <>
      {g.released.length ? (
        <List>{g.released.map(({ assignment: a, grade }) => <Row key={a.id} t={a.title} s={grade.feedback} rt={<b className="num-m" style={{ color: "var(--ink)" }}>{grade.score}/{a.points}</b>} href={`/assignments/${a.id}`} />)}</List>
      ) : <Empty ic="checkmark_seal" t="No grades yet" s="They appear here once your instructor releases them." />}
      {g.pending.length > 0 && <p className="note">{g.pending.length === 1 ? `${g.pending[0].title} is` : `${g.pending.length} assignments are`} with your grader. You’ll get an email when {g.pending.length === 1 ? "it’s" : "they’re"} ready.</p>}
    </>
  );
}

export async function People({ cv, sp }: Ctx) {
  const c = cv.course;
  const p = await Q.coursePeople(c.id);
  const seg = sp.ppl ?? (p.requests.length ? "requests" : "students");
  const head = (
    <div className="actions" style={{ justifyContent: "space-between", margin: "-8px 0 16px" }}>
      <Seg name="ppl" base={`/courses/${c.id}/people`} cur={seg} opts={[["requests", `Requests${p.requests.length ? ` (${p.requests.length})` : ""}`], ["students", `Students (${p.students.length})`], ["graders", `Graders (${p.graders.length})`]]} />
      {seg === "graders" && (
        <SheetForm trigger={{ label: "Add grader", icon: "plus" }} title="Add grader" ok="Add" action={A.addCourseGrader.bind(null, c.id)}>
          <Fl label="Email" name="email" hint="Their grader account email. New graders are invited by an admin first."><input className="inp" name="email" type="email" placeholder="name@gmail.com" /></Fl>
        </SheetForm>
      )}
    </div>
  );
  if (seg === "requests")
    return <>{head}{p.requests.length ? <RequestsPicker seatsLeft={c.seats - c.taken} seats={c.seats} requests={p.requests.map((r) => ({ id: r.id, name: r.name, sub: `${tzLabel(r.tz)} Time · requested ${relTime(r.requested_at)}` }))} /> : <Empty ic="checkmark_circle" t="No requests" s="New requests show up here and on your dashboard." />}</>;
  if (seg === "graders")
    return (
      <>{head}{p.graders.length ? (
        <List>{p.graders.map((g) => <Row key={g.id} t={g.name} s={plural(g.assignments, "assignment")} av={g.name} chev={false}
          rt={<ActBtn action={A.removeCourseGrader.bind(null, c.id, g.id)} label="Remove" cls="d sm" confirm={g.assignments ? { title: `Remove ${g.name}?`, msg: `They’re grading ${plural(g.assignments, "assignment")}. Other graders on those keep going; if they were the only one, you’ll grade it.`, ok: "Remove" } : undefined} />} />)}</List>
      ) : <Empty ic="person_crop_circle_badge_checkmark" t="No graders yet" s="Add a grader, then pick them when you create an assignment." />}</>
    );
  return (
    <>
      {head}
      {p.students.length ? (
        <div className="tw">
          <table>
            <thead><tr><th>Name</th><th>Time zone</th><th className="num">Average</th><th /></tr></thead>
            <tbody>
              {p.students.map((s) => (
                <tr key={s.id}>
                  <td><span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}><Av n={s.name} size={26} />{s.name}</span></td>
                  <td style={{ color: "var(--ink2)" }}>{tzLabel(s.tz)}</td>
                  <td className="num">{s.avg}</td>
                  <td className="num">
                    <span className="actions" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                      <MessageButton courseId={c.id} studentId={s.id} name={s.name} />
                      <ActBtn action={A.removeStudent.bind(null, c.id, s.id)} label="Remove" cls="d sm" confirm={{ title: `Remove ${s.name}?`, msg: `They lose access to ${c.name}. Their submissions and grades are kept.`, ok: "Remove" }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty ic="person_2" t="No students yet" s="Approve requests to fill the course." />}
      <p className="note">Student email addresses stay private. Use Message to reach a student through the portal.</p>
    </>
  );
}

export { Banner };
