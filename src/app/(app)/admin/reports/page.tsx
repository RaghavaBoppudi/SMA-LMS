import { redirect } from "next/navigation";
import { getViewer, reportCourses } from "@/lib/queries";
import { BtnLink, Hd, List, Pill, Row } from "@/components/ui";
import { fmtRange } from "@/lib/format";

export default async function Reports() {
  const v = (await getViewer())!;
  if (v.role !== "admin") redirect("/");
  const cs = await reportCourses();
  return (
    <div className="wrapc">
      <Hd t="Reports" s="Excel downloads. Student email addresses are never included." />
      <List>
        <Row t="Everything" s="Courses, people, submissions, grades and attendance" ic="tray_full" ict="o" chev={false} rt={<BtnLink href="/api/export?course=all" cls="s sm">Download</BtnLink>} />
        {cs.map((c) => (
          <Row key={c.id} t={c.name} s={`${c.taken} students · ${fmtRange(c.starts_on, c.ends_on)}`} ic="book" chev={false} rt={<BtnLink href={`/api/export?course=${c.id}`} cls="t sm">Download</BtnLink>} />
        ))}
      </List>
      <h2>Backups</h2>
      <List>
        <Row t="Supabase daily backups" s="Database backed up every day by Supabase · kept 7 days on the Pro plan" ic="checkmark_shield" ict="g" chev={false} rt={<Pill c="g">Managed</Pill>} />
      </List>
    </div>
  );
}
