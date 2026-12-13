import { notFound, redirect } from "next/navigation";
import { getViewer, graderCourse } from "@/lib/queries";
import { TopBar } from "@/components/client";
import { BtnLink, Empty, Hd, List, Pill, Row, Seg } from "@/components/ui";

export default async function GraderCoursePage({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<{ gs?: string }> }) {
  const { courseId } = await params;
  const { gs = "todo" } = await searchParams;
  const v = (await getViewer())!;
  if (v.role !== "grader") redirect(`/courses/${courseId}`);
  const d = await graderCourse(courseId);
  if (!d || !d.assignments.length) notFound();
  const todo = d.students.filter((s) => s.todo);
  const list = gs === "all" ? d.students : todo;
  return (
    <div className="wrapc">
      <TopBar back={{ href: "/grade", label: "Courses" }} title={d.course.name} />
      <Hd t={d.course.name} s={`You grade: ${d.assignments.map((a) => a.title.split(":")[0]).join(", ")}`} />
      <div style={{ margin: "-8px 0 16px" }}>
        <Seg name="gs" cur={gs === "all" ? "all" : "todo"} base={`/grade/${courseId}`} opts={[["todo", `To grade (${todo.length})`], ["all", `All students (${d.students.length})`]]} />
      </div>
      {list.length ? (
        <List>
          {list.map((s) => (
            <Row key={s.id} t={s.name} av={s.name} href={`/grade/${courseId}/${s.id}`}
              s={s.todo ? `${s.todo} to grade${s.held ? ` · ${s.held} with another grader` : ""}` : s.held ? "With another grader" : "Nothing waiting"}
              rt={s.todo ? <Pill c="o">{String(s.todo)}</Pill> : null} />
          ))}
        </List>
      ) : (
        <Empty ic="checkmark_circle" t="All caught up" s={`Nothing to grade in ${d.course.name} right now.`}>
          <BtnLink href={`/grade/${courseId}?gs=all`} cls="s">Show all students</BtnLink>
        </Empty>
      )}
    </div>
  );
}
