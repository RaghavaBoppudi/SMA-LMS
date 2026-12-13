import { redirect } from "next/navigation";
import { auditLog, getViewer } from "@/lib/queries";
import { Empty, Hd, List, Row, Seg } from "@/components/ui";
import { relTime } from "@/lib/format";

const ICON = { grades: "checkmark_seal", roles: "person_crop_circle", enrollments: "person_badge_plus", courses: "book" } as const;

export default async function Audit({ searchParams }: { searchParams: Promise<{ au?: string }> }) {
  const v = (await getViewer())!;
  if (v.role !== "admin") redirect("/");
  const { au = "all" } = await searchParams;
  const rows = (await auditLog()).filter((x) => au === "all" || x.kind === au).slice(0, 300);
  return (
    <div className="wrapc">
      <Hd t="Activity log" s="Every change to grades, roles and enrollments, newest first." />
      <div style={{ margin: "-8px 0 14px" }}>
        <Seg name="au" cur={au} base="/admin/audit" opts={[["all", "All"], ["grades", "Grades"], ["roles", "Roles"], ["enrollments", "Enrollments"], ["courses", "Courses"]]} />
      </div>
      {rows.length ? (
        <List>{rows.map((x) => <Row key={x.id} t={x.summary} s={x.detail} ic={ICON[x.kind] ?? "clock"} chev={false} rt={<span style={{ fontSize: 13 }}>{relTime(x.at)}</span>} />)}</List>
      ) : <Empty ic="list_bullet" t="Nothing yet" s="Changes will be recorded here." />}
    </div>
  );
}
