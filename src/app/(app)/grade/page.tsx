import { redirect } from "next/navigation";
import { getViewer, graderCourses } from "@/lib/queries";
import { Empty, Hd, List, Pill, Row } from "@/components/ui";
import { plural } from "@/lib/format";

export default async function GraderHome() {
  const v = (await getViewer())!;
  if (v.role !== "grader") redirect("/");
  const cs = await graderCourses();
  return (
    <div className="wrapc">
      <Hd t="Courses" s="Pick a course, then a student" />
      {cs.length ? (
        <List>
          {cs.map(({ course: c, assignments, todo }) => (
            <Row key={c.id} t={c.name} s={`${plural(assignments, "assignment")} to grade · ${c.instructor}`} ic="book" ict="o"
              rt={todo ? <Pill c="o">{todo} to grade</Pill> : <Pill c="g">All graded</Pill>} href={`/grade/${c.id}`} />
          ))}
        </List>
      ) : <Empty ic="book" t="No courses yet" s="An instructor adds you to an assignment, and its course appears here." />}
    </div>
  );
}
