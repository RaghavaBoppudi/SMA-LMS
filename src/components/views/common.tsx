// Shared pieces used by several screens.
import { createCourse, messageStudent } from "@/lib/actions";
import { domains } from "@/lib/queries";
import { InfoSheet, SheetForm } from "@/components/client";
import { Fl, I } from "@/components/ui";
import { firstName } from "@/lib/format";

/** Join / Start session: a sheet explaining Zoom sign-in, with the meeting link. */
export function JoinButton({ zoom, topic, student, email, cls = "p l" }: { zoom: string; topic: string; student: boolean; email?: string; cls?: string }) {
  return (
    <InfoSheet trigger={{ label: student ? "Join session" : "Start session", cls, icon: "videocam_fill" }} title={student ? "Join session" : "Start session"}>
      <div style={{ textAlign: "center", padding: "6px 0 4px" }}>
        <div className="ico o" style={{ width: 56, height: 56, borderRadius: 16, margin: "0 auto 14px" }}><I n="videocam_fill" /></div>
        <div style={{ font: "600 19px/1.3 var(--display)" }}>{topic}</div>
        <p style={{ color: "var(--ink2)", margin: "6px 0 18px" }}>
          {student ? <>This meeting only admits signed-in Zoom users. Sign in to Zoom as <b style={{ color: "var(--ink)" }}>{email}</b> before joining.</> : "You’ll open the meeting as host. Students can join from 15 minutes before the start."}
        </p>
        <a className="btn p l w" href={zoom} target="_blank" rel="noopener">{student ? "Open Zoom" : "Open Zoom as host"}</a>
        <p className="note" style={{ textAlign: "center" }}>Opens in a new tab.</p>
      </div>
    </InfoSheet>
  );
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);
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
      <div className="two">
        <Fl label="Days"><select className="inp" name="days"><option>Mon–Fri</option><option>Mon–Thu</option><option>Tue & Thu</option></select></Fl>
        <Fl label="Time (IST)"><select className="inp" name="time"><option>9:30 PM</option><option>8:30 PM</option><option>10:00 PM</option></select></Fl>
      </div>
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
