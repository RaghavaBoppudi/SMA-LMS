import { notFound, redirect } from "next/navigation";
import { getViewer, graderStudent } from "@/lib/queries";
import { TopBar } from "@/components/client";
import { Hd, List, Pill, Row } from "@/components/ui";
import { firstName, fmtDue, fmtWhen } from "@/lib/format";

const IST = "Asia/Kolkata";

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
      <TopBar back={{ href: `/grade/${courseId}`, label: d.course.name }} title={d.student.full_name} />
      <Hd t={d.student.full_name} s={d.course.name} />
      <List>
        {d.rows.map(({ assignment: a, sub, grade, state }) => {
          const open = state === "todo" || state === "draft";
          return (
            <Row key={a.id} t={a.title} ic="doc_text" ict={state === "todo" ? "o" : ""} rt={lab[state]} dim={state === "held" || state === "none"}
              s={sub ? `Submitted ${fmtWhen(sub.submitted_at!, IST)}${sub.is_late ? " · late" : ""}${grade && state !== "todo" ? ` · ${grade.score}/${a.points}` : ""}` : `Due ${fmtDue(a.due_at, IST)} IST`}
              href={open ? `/grade/${courseId}/${studentId}/${a.id}` : undefined} chev={open} />
          );
        })}
      </List>
      <p className="note">Grades you send go to {d.instructor} for approval before {firstName(d.student.full_name)} sees them.</p>
    </div>
  );
}
