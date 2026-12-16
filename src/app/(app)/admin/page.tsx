import { redirect } from "next/navigation";
import { Hd } from "@/components/PageHeader";
import { adminOverview, getViewer } from "@/lib/queries";
import Link from "next/link";
import { Empty, I, List, Row, SecH } from "@/components/ui";
import { ResendBtn } from "@/components/views/admin-client";
import { fmtLongDate, fmtToday, relTime } from "@/lib/format";

export default async function AdminOverview() {
  const v = (await getViewer())!;
  if (v.role !== "admin") redirect("/");
  const o = await adminOverview();
  const needs = o.invites.length + (o.noGrader ? 1 : 0) + (o.stuck ? 1 : 0);
  return (
    <div className="wrapc">
      <Hd t="Overview" eye={fmtToday(v.time_zone)} />
      <div className="grid3">
        <Link href="/courses?cs=running" className="card fig"><div className="l">Running courses<I n="arrow_up_right" /></div><div className="k">{o.running}</div></Link>
        <Link href="/admin/users?us=student" className="card fig"><div className="l">Active students<I n="arrow_up_right" /></div><div className="k">{o.students}</div></Link>
        <Link href="/admin/users" className="card fig"><div className="l">Pending invites<I n="arrow_up_right" /></div><div className="k">{o.invites.length}</div></Link>
      </div>
      <SecH t="Needs you" />
      {needs ? (
        <List>
          {o.invites.map((i) => (
            <Row key={i.id} t={`Invite to ${i.email} not accepted`} s={`${i.role === "grader" ? "Grader" : "Instructor"} · sent ${relTime(i.created_at)} · link works until ${fmtLongDate(i.expires_at)}`}
              ic="envelope" ict="o" chev={false} rt={<ResendBtn id={i.id} />} />
          ))}
          {o.noGrader > 0 && <Row t={`${o.noGrader} assignment${o.noGrader > 1 ? "s have" : " has"} no grader`} s="Its instructor grades it alone" ic="person_crop_circle_badge_checkmark" ict="o" chev={false} />}
          {o.stuck > 0 && <Row t={`${o.stuck} email${o.stuck > 1 ? "s" : ""} not sent`} s="Check the email settings" ic="exclamationmark_triangle" ict="o" chev={false} />}
        </List>
      ) : <Empty ic="checkmark_circle" t="Nothing needs you" />}
    </div>
  );
}
