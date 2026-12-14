// Shared pieces used by several screens.
import { createCourse, messageStudent } from "@/lib/actions";
import { domains } from "@/lib/queries";
import { InfoSheet, JoinGate, SessionWhen, SheetForm, ZoomLink } from "@/components/client";
import { getSettings } from "@/lib/queries";
import { Fl, I } from "@/components/ui";
import { firstName, fmtDay, fmtTime, fmtWhen, startsLabel, tzLabel, WEEKDAYS } from "@/lib/format";
import type { Session } from "@/lib/data/types";

/** Join / Start session: a sheet explaining Zoom sign-in, with the meeting link. */
export function JoinButton({ topic, student, email, cls = "p l", sessionId, openMin = 10 }: { topic: string; student: boolean; email?: string; cls?: string; sessionId: string; openMin?: number }) {
  return (
    <InfoSheet trigger={{ label: student ? "Join session" : "Start session", cls, icon: "videocam_fill" }} title={student ? "Join session" : "Start session"}>
      <div style={{ textAlign: "center", padding: "6px 0 4px" }}>
        <div className="ico o" style={{ width: 56, height: 56, borderRadius: 16, margin: "0 auto 14px" }}><I n="videocam_fill" /></div>
        <div style={{ font: "600 19px/1.3 var(--display)" }}>{topic}</div>
        <p style={{ color: "var(--ink2)", margin: "6px 0 18px" }}>
          {student ? <>This meeting only admits signed-in Zoom users. Sign in to Zoom as <b style={{ color: "var(--ink)" }}>{email}</b> before joining.</> : `You’ll open the meeting as host. Students can join from ${openMin} minutes before the start.`}
        </p>
        <ZoomLink href={`/join/${sessionId}`} label={student ? "Open Zoom" : "Open Zoom as host"} />
        <p className="note" style={{ textAlign: "center" }}>Opens in a new tab.</p>
      </div>
    </InfoSheet>
  );
}

/**
 * The big class card: "Starting in 10 minutes · Topic · Course · time" with Join session.
 * A cancelled class shows as "Session cancelled" with the instructor's note and no Join button.
 */
export async function SessionCard({ session: s, course, tz, student, email, showCourse = true }: {
  session: Session; course: { name: string; has_zoom: boolean }; tz: string; student: boolean; email?: string; showCourse?: boolean;
}) {
  const openMin = (await getSettings()).join_open_min;
  const when = student ? `${fmtTime(s.starts_at, tz)} ${tzLabel(tz)}` : `${fmtTime(s.starts_at, "Asia/Kolkata")} IST`;
  const label = startsLabel(s.starts_at, tz);
  const day = label === "Today" || label === "Tomorrow" ? label : fmtDay(s.starts_at, tz);
  if (s.status === "cancelled") {
    return (
      <div className="next off">
        <div>
          <div className="when"><I n="xmark_circle_fill" />Session cancelled · {day}</div>
          <h3>{s.topic}</h3>
          <p>{showCourse ? `${course.name} · ` : ""}{when}{s.note ? ` · ${s.note}` : ""}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="next">
      <div>
        <SessionWhen start={s.starts_at} minutes={s.duration_min} fallback={label === "Today" ? "Today" : label === "Tomorrow" ? "Tomorrow" : "Next session"} />
        <h3>{s.topic}</h3>
        <p>{showCourse ? `${course.name} · ` : ""}{label === "Today" || label === "Tomorrow" || label?.startsWith("Starting") || label === "Live now" ? when : student ? fmtWhen(s.starts_at, tz) : `${fmtDay(s.starts_at, "Asia/Kolkata")} · ${when}`}</p>
      </div>
      <div className="actions">
        {course.has_zoom ? (student
          ? <JoinGate start={s.starts_at} minutes={s.duration_min} openMin={openMin}><JoinButton topic={s.topic} student email={email} sessionId={s.id} openMin={openMin} /></JoinGate>
          : <JoinButton topic={s.topic} student={false} sessionId={s.id} openMin={openMin} />) : <span className="note" style={{ margin: 0 }}>The Zoom link hasn’t been posted yet.</span>}
      </div>
    </div>
  );
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** Weekly class schedule: weekday chips, start time (IST) and length. */
export function ScheduleFields({ days, time, duration }: { days: number[]; time: string; duration: number }) {
  return (
    <>
      <Fl label="Class days" name="days">
        <div className="daypick">
          {WEEKDAYS.map((d, i) => (
            <label key={d}><input type="checkbox" name="days" value={i + 1} defaultChecked={days.includes(i + 1)} /><span>{d}</span></label>
          ))}
        </div>
      </Fl>
      <div className="two">
        <Fl label="Start time (IST)" name="time"><input className="inp" type="time" name="time" defaultValue={time.slice(0, 5)} step={900} /></Fl>
        <Fl label="Length" name="duration">
          <select className="inp" name="duration" defaultValue={String(duration)}>
            {[45, 60, 75, 90, 120, 150, 180].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`}</option>)}
            {![45, 60, 75, 90, 120, 150, 180].includes(duration) && <option value={duration}>{duration} minutes</option>}
          </select>
        </Fl>
      </div>
    </>
  );
}
export async function NewCourseButton({ cls = "p" }: { cls?: string }) {
  const ds = await domains();
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + ((8 - now.getUTCDay()) % 7 || 7) + 21));
  const end = new Date(start.getTime() + 53 * 86_400_000); // Friday of week 8
  return (
    <SheetForm trigger={{ label: "New course", cls, icon: "plus" }} title="New course" ok="Create" action={createCourse} go>
      <Fl label="Course name" name="name"><input className="inp" name="name" placeholder="AI/ML Batch 9" /></Fl>
      <Fl label="Subject" hint="Students can take one course per subject at a time.">
        <select className="inp" name="domain_id">{ds.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      </Fl>
      <div className="two">
        <Fl label="Starts"><input className="inp" type="date" name="starts_on" defaultValue={ymd(start)} /></Fl>
        <Fl label="Ends" name="ends_on" hint="Batches run 8 weeks."><input className="inp" type="date" name="ends_on" defaultValue={ymd(end)} /></Fl>
      </div>
      <ScheduleFields days={[1, 2, 3, 4, 5]} time="21:30" duration={90} />
      <small className="note" style={{ margin: "-6px 0 0" }}>A class is added for every one of these days between the start and end dates. You can cancel single days later.</small>
      <Fl label="Seats" name="seats"><input className="inp" name="seats" inputMode="numeric" defaultValue="40" /></Fl>
      <Fl label={<>Description <span style={{ fontWeight: 400 }}>(shown to students)</span></>}><textarea className="inp" name="description" placeholder="One or two sentences on what they’ll learn." /></Fl>
      <Fl label="Open for enrollment">
        <select className="inp" name="status"><option value="open">Yes, students can request a seat now</option><option value="draft">Not yet, keep it as a draft</option></select>
      </Fl>
    </SheetForm>
  );
}

export function MessageButton({ courseId, studentId, name }: { courseId: string; studentId: string; name: string }) {
  return (
    <SheetForm trigger={{ label: "Message", cls: "t sm" }} title={`Message ${firstName(name)}`} ok="Send" action={messageStudent.bind(null, courseId, studentId)}>
      <Fl label="To" hint="Sent through the portal to their inbox, with no reply-to. Their email address stays private."><input className="inp" readOnly value={name} /></Fl>
      <Fl label="Message" name="body"><textarea className="inp" name="body" defaultValue={`Hi ${firstName(name)}, I noticed a couple of assignments are missing. Is everything okay? Happy to help you catch up.`} /></Fl>
    </SheetForm>
  );
}
