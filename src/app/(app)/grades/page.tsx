import { redirect } from "next/navigation";
import { getViewer, studentGrades } from "@/lib/queries";
import { Empty, Hd, List, Row } from "@/components/ui";
import { MarkSeen } from "@/components/client";

export default async function GradesPage() {
  const v = (await getViewer())!;
  if (v.role !== "student") redirect("/");
  const all = await studentGrades(v);
  return (
    <div className="wrapc">
      <Hd t="Grades" s="Only grades your instructor has released appear here." />
      {all.length ? all.map(({ course: c, released, pending }) => {
        const avg = released.length ? Math.round((released.reduce((t, r) => t + r.grade.score / r.assignment.points, 0) / released.length) * 100) : null;
        return (
          <section key={c.id}>
            <h2>{c.name}</h2>
            <MarkSeen courseId={c.id} sections={["grades"]} />
            {released.length || pending.length ? (
              <List>
                {released.map(({ assignment: a, grade: g }) => (
                  <Row key={a.id} t={a.title} s={g.feedback ? g.feedback.slice(0, 90) + (g.feedback.length > 90 ? "…" : "") : "Released"} ic="checkmark_seal" ict="g"
                    rt={<b className="num-m" style={{ color: "var(--ink)" }}>{g.score}/{a.points}</b>} href={`/assignments/${a.id}`} />
                ))}
                {pending.map((a) => <Row key={a.id} t={a.title} s="Submitted · waiting for a grade" ic="clock" dim href={`/assignments/${a.id}`} />)}
                {avg != null && <Row t="Average so far" rt={<b className="num-m" style={{ color: "var(--ink)" }}>{avg}%</b>} chev={false} />}
              </List>
            ) : <Empty ic="checkmark_seal" t="No grades yet" s="They show up here once your instructor releases them." />}
          </section>
        );
      }) : <Empty ic="checkmark_seal" t="No grades yet" s="Enroll in a course to get started." />}
    </div>
  );
}
