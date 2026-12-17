import { notFound, redirect } from "next/navigation";
import { Hd } from "@/components/PageHeader";
import { getViewer, graderStudent } from "@/lib/queries";
import { List, Pill, Row } from "@/components/ui";
import { fmtDue, fmtWhen, tzLabel } from "@/lib/format";


export default async function GraderStudentPage({ params }: { params: Promise<{ courseId: string; studentId: string }> }) {
  const { courseId, studentId } = await params;
  const v = (await getViewer())!;
  if (v.role !== "grader") redirect(`/courses/${courseId}/grades`);
  const d = await graderStudent(courseId, studentId);
  if (!d) notFound();
  const lab = {
    todo: <Pill c="o">To grade</Pill>,
    held: <span style={{ fontSize: 13 }}>Another grader has it open</span>,
    draft: <Pill>Sent for approval</Pill>,
    approved: <Pill c="g">Released</Pill>,
    none: <span style={{ fontSize: 13 }}>Not submitted</span>,
  };
  return (
    <div className="wrapc">
      <Hd back={{ href: `/grade/${courseId}`, label: d.course.name }} t={d.student.full_name} s={d.course.name} />
      <List>
        {d.rows.map(({ assignment: a, sub, grade, state }) => {
          const open = state === "todo" || state === "draft";
          return (
            <Row key={a.id} t={a.title} ic="doc_text" ict={state === "todo" ? "o" : ""} rt={lab[state]} dim={state === "held" || state === "none"}
              s={sub ? `Submitted ${fmtWhen(sub.submitted_at!, v.time_zone)}${sub.is_late ? " · late" : ""}${grade && state !== "todo" ? ` · ${grade.score}/${a.points}` : ""}` : `Due ${fmtDue(a.due_at, v.time_zone)} ${tzLabel(v.time_zone)}`}
              href={open ? `/grade/${courseId}/${studentId}/${a.id}` : undefined} chev={open} />
          );
        })}
      </List>
    </div>
  );
}
