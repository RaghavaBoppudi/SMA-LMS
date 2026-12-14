import Link from "next/link";
import { redirect } from "next/navigation";
import { adminAttendance, getViewer } from "@/lib/queries";
import { BtnLink, Empty, Hd, List, Pill, Row } from "@/components/ui";
import { AttCell } from "@/components/views/course-tabs";
import { fmtDay, fmtRange, fmtTime, plural } from "@/lib/format";

const IST = "Asia/Kolkata";

/** Admin: attendance per batch, per student, and each student's classes. */
export default async function AdminAttendance({ searchParams }: { searchParams: Promise<{ course?: string; student?: string }> }) {
  const v = (await getViewer())!;
  if (v.role !== "admin") redirect("/");
  const sp = await searchParams;
  const rows = await adminAttendance(sp.course);

  if (sp.course && sp.student) {
    const r = rows[0];
    const st = r?.students.find((x) => x.id === sp.student);
    if (!r || !st) return <div className="wrapc"><Empty ic="person" t="Not found" /></div>;
    const classes = r.data.sessions.filter((s) => s.course_id === r.course.id && Date.parse(s.starts_at) + s.duration_min * 60_000 <= Date.now());
    return (
      <div className="wrapc">
        <p style={{ margin: "0 0 10px" }}><Link href={`/admin/attendance?course=${r.course.id}`}>‹ {r.course.name}</Link></p>
        <Hd t={st.name} s={`${r.course.name} · ${st.stat.pct == null ? "no attendance recorded yet" : `${st.stat.pct}% · ${st.stat.present} of ${st.stat.held} classes`}`} />
        <List>
          {classes.map((s) => {
            const row = r.data.rows.find((x) => x.session_id === s.id && x.student_id === st.id);
            const cancelled = s.status === "cancelled";
            const status = cancelled ? "cancelled" : row?.status ?? (r.data.counted.has(s.id) ? "absent" : null);
            return <Row key={s.id} t={`${fmtDay(s.starts_at, IST)} · ${fmtTime(s.starts_at, IST)} IST`} chev={false} dim={cancelled}
              s={[s.topic, row?.minutes ? `${row.minutes} min in Zoom` : null, row?.source === "manual" ? "marked by instructor" : null].filter(Boolean).join(" · ")}
              rt={status === "present" ? <Pill c="g">Present</Pill> : status === "absent" ? <Pill c="r">Absent</Pill> : cancelled ? <Pill>Cancelled</Pill> : <Pill>Not recorded</Pill>} />;
          })}
        </List>
      </div>
    );
  }

  if (sp.course) {
    const r = rows[0];
    if (!r) return <div className="wrapc"><Empty ic="book" t="Course not found" /></div>;
    return (
      <div className="wrapc">
        <p style={{ margin: "0 0 10px" }}><Link href="/admin/attendance">‹ All courses</Link></p>
        <Hd t={r.course.name} s={`${plural(r.held, "class", "classes")} held with attendance · average ${r.avg == null ? "—" : r.avg + "%"}`} />
        <div className="actions right" style={{ margin: "-12px 0 16px" }}><BtnLink href={`/api/export?course=${r.course.id}`} cls="s" icon="arrow_down_doc">Export</BtnLink></div>
        {r.students.length ? (
          <List>{r.students.map((s) => <Row key={s.id} t={s.name} av={s.name} href={`/admin/attendance?course=${r.course.id}&student=${s.id}`} rt={<AttCell a={s.stat} />} />)}</List>
        ) : <Empty ic="person_2" t="No students yet" />}
      </div>
    );
  }

  return (
    <div className="wrapc">
      <Hd t="Attendance" s="Per batch and per student. Counts classes held (not cancelled) once attendance is recorded from Zoom or by the instructor." />
      <div className="actions right" style={{ margin: "-12px 0 16px" }}><BtnLink href="/api/export?course=all" cls="s" icon="arrow_down_doc">Export all</BtnLink></div>
      {rows.length ? (
        <div className="tw">
          <table>
            <thead><tr><th>Batch</th><th>Dates</th><th className="num">Students</th><th className="num">Classes held</th><th className="num">Average attendance</th><th className="num">Below 75%</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.course.id}>
                  <td><Link href={`/admin/attendance?course=${r.course.id}`}>{r.course.name}</Link></td>
                  <td style={{ color: "var(--ink2)" }}>{fmtRange(r.course.starts_on, r.course.ends_on)}</td>
                  <td className="num">{r.students.length}</td>
                  <td className="num">{r.held}</td>
                  <td className="num">{r.avg == null ? <span style={{ color: "var(--ink3)" }}>—</span> : <span className={`gb ${r.avg >= 80 ? "hi" : r.avg >= 60 ? "mid" : "lo"}`}><b>{r.avg}%</b></span>}</td>
                  <td className="num">{r.students.filter((s) => s.stat.pct != null && s.stat.pct < 75).length || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty ic="book" t="No courses yet" />}
    </div>
  );
}
