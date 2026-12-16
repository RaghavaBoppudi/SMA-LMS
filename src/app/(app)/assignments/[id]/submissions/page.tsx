import { notFound, redirect } from "next/navigation";
import { Hd } from "@/components/PageHeader";
import { getSettings, getViewer, submissionsFor } from "@/lib/queries";
import { approveGrades } from "@/lib/actions";
import { ActBtn } from "@/components/client";
import { Empty, List, Pill, Row, Seg, GradeBadge } from "@/components/ui";
import { AssignmentActions } from "@/components/views/course-client";
import { GradersSheet } from "@/components/views/GradersSheet";
import { fmtDue, fmtWhen, tzLabel } from "@/lib/format";


export default async function SubmissionsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ f?: string }> }) {
  const { id } = await params;
  const { f = "all" } = await searchParams;
  const v = (await getViewer())!;
  if (v.role === "student") redirect(`/assignments/${id}`);
  if (v.role === "grader") redirect("/grade");
  const d = await submissionsFor(v, id);
  if (!d || (v.role !== "admin" && d.course.instructor_id !== v.id)) notFound();
  const { assignment: a, course: c, rows } = d;
  const past = Date.parse(a.due_at) < Date.now();
  const test = {
    all: () => true,
    approve: (r: (typeof rows)[number]) => r.grade?.status === "draft",
    ungraded: (r: (typeof rows)[number]) => !!r.sub && !r.grade,
    missing: (r: (typeof rows)[number]) => !r.sub,
  } as const;
  const key = (f in test ? f : "all") as keyof typeof test;
  const n = (k: keyof typeof test) => rows.filter(test[k]).length;
  const shown = rows.filter(test[key]);
  const drafts = rows.filter(test.approve).map((r) => r.sub!.id);

  return (
    <div className="wrapc">
      <Hd back={{ href: `/courses/${c.id}/assignments`, label: c.name }} t={a.title} s={`Due ${fmtDue(a.due_at, v.time_zone)} ${tzLabel(v.time_zone)} · ${a.points} points`} eye={c.name} />
      {c.status !== "closed" && <div style={{ margin: "-8px 0 16px" }}><AssignmentActions courseId={c.id} graders={d.courseGraders} a={d.edit} defaultMb={(await getSettings()).max_upload_mb} /></div>}
      <List>
        <Row t="Graders" s={d.graders.map((g) => g.name).join(", ") || "Only you"} ic="person_crop_circle_badge_checkmark" chev={false}
          rt={c.status !== "closed" ? <GradersSheet assignmentId={a.id} all={d.courseGraders} current={d.graders.map((g) => g.id)} /> : null} />
      </List>
      <div className="actions mt" style={{ justifyContent: "space-between", marginBottom: 14 }}>
        <Seg name="f" cur={key} base={`/assignments/${a.id}/submissions`}
          opts={[["all", `All ${rows.length}`], ["approve", `To approve ${n("approve")}`], ["ungraded", `Ungraded ${n("ungraded")}`], ["missing", `${past ? "Missing" : "Not yet"} ${n("missing")}`]]} />
        {drafts.length > 0 && <ActBtn action={approveGrades.bind(null, drafts)} label={`Approve ${drafts.length}`}
          confirm={{ title: `Release ${drafts.length} grade${drafts.length === 1 ? "" : "s"}?`, msg: "Students see their score and feedback, and get an email.", ok: "Release", red: false }} />}
      </div>
      {shown.length ? (
        <List>
          {shown.map((r) => (
            <Row key={r.studentId} t={r.name} av={r.name}
              s={r.sub ? `Submitted ${fmtWhen(r.sub.submitted_at!, v.time_zone)}${r.sub.is_late ? " · late" : ""}${r.gradedBy ? " · " + r.gradedBy : ""}${r.heldBy ? ` · ${r.heldBy} is grading` : ""}` : past ? "Didn’t submit" : "Not submitted yet"}
              rt={r.grade?.status === "draft" ? <><GradeBadge score={r.grade.score} points={a.points} draft /><Pill c="o">Draft</Pill></> : r.grade ? <><GradeBadge score={r.grade.score} points={a.points} /><Pill c="g">Released</Pill></> : r.sub ? <Pill>Ungraded</Pill> : null}
              href={r.sub ? `/grade/${c.id}/${r.studentId}/${a.id}` : undefined} chev={!!r.sub} />
          ))}
        </List>
      ) : <Empty ic="checkmark_circle" t="No students here" />}
    </div>
  );
}
