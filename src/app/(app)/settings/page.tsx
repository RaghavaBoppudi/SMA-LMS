import { zoomConfigured } from "@/lib/zoom";
import { getSettings, getSidebar, getViewer } from "@/lib/queries";
import * as A from "@/lib/actions";
import { SelectSave, Switch, ThemeSeg } from "@/components/client";
import { Av, Hd, List, Row } from "@/components/ui";
import { DeleteAccountRow, SignOutRow } from "@/components/views/SignOutRow";
import { cap, TIME_ZONES } from "@/lib/format";

export default async function Settings() {
  const v = (await getViewer())!;
  const P = v.prefs ?? {};
  const S = await getSettings();
  const sb = v.role === "student" ? await getSidebar(v) : null;
  return (
    <div className="wrapc">
      <Hd t="Settings" />
      <h2>Profile</h2>
      <div className="card pad form">
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Av n={v.full_name} size={52} />
          <div><b style={{ fontSize: 17 }}>{v.full_name}</b><div style={{ color: "var(--ink2)", fontSize: 14 }}>{v.email} · {cap(v.role)}</div></div>
        </div>
        <label className="fl"><span>Time zone</span>
          <SelectSave label="Time zone" value={v.time_zone} options={TIME_ZONES.map((z) => [z.value, `${z.label} Time`])} action={A.updateTimeZone} style={{ width: "100%", height: 44, fontSize: 16 }} />
          <small>Session times and due dates across the portal follow this.</small>
        </label>
      </div>
      <h2>Appearance</h2>
      <div className="card pad"><ThemeSeg /></div>
      {v.role === "student" && sb && (
        <>
          <h2>Your files</h2>
          <List>{sb.courses.map((c) => <Row key={c.id} t={c.name} s="Open an assignment to download what you submitted" ic="folder" ict="o" href={`/courses/${c.id}/assignments`} />)}</List>
          <p className="note">Files are kept for {S.retention_days} days after a course ends. You’ll get reminder emails before they’re deleted.</p>
        </>
      )}
      {v.role === "admin" && (
        <>
          <h2>Connections</h2>
          <List>
            <Row t="Zoom" s={zoomConfigured() ? "Connected. Attendance is read from Zoom after each class." : "Instructors paste a meeting link for each course. Attendance needs the Zoom keys (see the go-live guide)."} ic="videocam" ict={zoomConfigured() ? "g" : ""} chev={false} />
            <Row t="Email" s={process.env.RESEND_API_KEY ? "Sending through Resend" : "Not set up yet. Emails wait in the outbox."} ic="envelope" ict={process.env.RESEND_API_KEY ? "g" : ""} chev={false} />
          </List>
          <h2>Policies</h2>
          <List>
            <Row t="Delete uploads after a course ends" s="Students get reminders 30 and 7 days before" chev={false}
              rt={<SelectSave label="Retention" value={String(S.retention_days)} options={["30", "60", "90", "180"].map((d) => [d, `${d} days`])} action={async (x) => { "use server"; return A.updateSettings({ retention_days: Number(x) }); }} />} />
            <Row t="Largest file students can upload" chev={false}
              rt={<SelectSave label="Max upload" value={String(S.max_upload_mb)} options={["10", "20", "50"].map((d) => [d, `${d} MB`])} action={async (x) => { "use server"; return A.updateSettings({ max_upload_mb: Number(x) }); }} />} />
            <Row t="Students can join a class from" s="Before that the Join button stays locked and the Zoom link is not shown" chev={false}
              rt={<SelectSave label="Join window" value={String(S.join_open_min ?? 10)} options={["5", "10", "15", "30"].map((d) => [d, `${d} min before`])} action={async (x) => { "use server"; return A.setJoinWindow(Number(x)); }} />} />
            <Row t="Count a student present after" s="Share of the class they were in the Zoom meeting" chev={false}
              rt={<SelectSave label="Attendance threshold" value={String(S.attendance_min_pct ?? 50)} options={["25", "50", "60", "75", "90"].map((d) => [d, `${d}%`])} action={async (x) => { "use server"; return A.setAttendanceThreshold(Number(x)); }} />} />
            <Row t="Instructor approves grades before students see them" s="Always on in this version" chev={false} />
          </List>
        </>
      )}
      <h2>Notifications</h2>
      <List>
        {v.role === "student" ? (
          <>
            <Row t="Email me when a grade is ready" chev={false} rt={<Switch on={P.gradeMail ?? true} label="Grade emails" action={async (x) => { "use server"; return A.updatePrefs({ gradeMail: x }); }} />} />
            <Row t="Session reminders" s="Coming soon. Check Today for your next session." chev={false} />
          </>
        ) : (
          <Row t="Daily summary" s="Coming soon" chev={false} />
        )}
      </List>
      <h2>Account</h2>
      <List><SignOutRow /><DeleteAccountRow student={v.role === "student"} /></List>
    </div>
  );
}
