import { redirect } from "next/navigation";
import { Hd } from "@/components/PageHeader";
import { getViewer, myAttendanceAll } from "@/lib/queries";
import { Empty, List, Pill, Row } from "@/components/ui";
import { AttCell } from "@/components/views/course-tabs";
import { fmtDay, fmtTime, tzLabel } from "@/lib/format";

/** A student's own attendance in every course. */
export default async function AttendancePage() {
  const v = (await getViewer())!;
  if (v.role !== "student") redirect("/");
  const all = await myAttendanceAll(v);
  const tz = v.time_zone;
  return (
    <div className="wrapc">
      <Hd t="Attendance" s={`Join Zoom as ${v.email} to be counted`} />
      {all.length ? all.map(({ course: c, stat, classes }) => (
        <section key={c.id}>
          <h2 style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "space-between" }}>{c.name} <AttCell a={stat} /></h2>
          <p className="note" style={{ marginTop: -6 }}>{stat.pct == null ? "Nothing recorded yet" : `${stat.present} of ${stat.held} classes`}</p>
          {classes.length ? (
            <List>
              {classes.slice(0, 30).map(({ session: s, row, counted }) => {
                const cancelled = s.status === "cancelled";
                const st = cancelled ? "cancelled" : row?.status ?? (counted ? "absent" : null);
                return (
                  <Row key={s.id} t={`${fmtDay(s.starts_at, tz)} · ${fmtTime(s.starts_at, tz)} ${tzLabel(tz)}`} chev={false}
                    s={[s.topic, cancelled && s.note ? s.note : null, row?.minutes ? `${row.minutes} min in class` : null].filter(Boolean).join(" · ")}
                    ic={st === "present" ? "checkmark_circle" : st === "absent" ? "xmark_circle" : cancelled ? "minus_circle" : "clock"} ict={st === "present" ? "g" : st === "absent" ? "r" : ""} dim={cancelled}
                    rt={st === "present" ? <Pill c="g">Present</Pill> : st === "absent" ? <Pill c="r">Absent</Pill> : cancelled ? <Pill>Cancelled</Pill> : <Pill>Not recorded yet</Pill>} />
                );
              })}
            </List>
          ) : <Empty ic="calendar" t="No classes held yet" />}
        </section>
      )) : <Empty ic="person_crop_circle_badge_checkmark" t="No courses yet" />}
    </div>
  );
}
