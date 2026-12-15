import { redirect } from "next/navigation";
import { Hd } from "@/components/PageHeader";
import { adminPeople, getViewer } from "@/lib/queries";
import { SearchBox } from "@/components/client";
import { Empty, List, Seg } from "@/components/ui";
import { InviteSheet, PersonRow } from "@/components/views/admin-client";
import { cap, fmtLongDate, relTime } from "@/lib/format";

export default async function People({ searchParams }: { searchParams: Promise<{ us?: string; q?: string }> }) {
  const v = (await getViewer())!;
  if (v.role !== "admin") redirect("/");
  const { us = "all", q = "" } = await searchParams;
  const all = await adminPeople();
  const ql = q.toLowerCase();
  const list = all.filter((p) => us === "all" || p.role === us).filter((p) => !ql || (p.name + " " + p.email).toLowerCase().includes(ql));
  return (
    <div className="wrapc">
      <Hd t="People" />
      <div className="actions" style={{ justifyContent: "space-between", margin: "-8px 0 14px" }}>
        <Seg name="us" cur={us} base="/admin/users" extra={q ? { q } : {}} opts={[["all", "Everyone"], ["instructor", "Instructors"], ["grader", "Graders"], ["student", "Students"], ["admin", "Admins"]]} />
        <InviteSheet />
      </div>
      <SearchBox placeholder="Search by name, or staff email" value={q} />
      {list.length ? (
        <List>
          {list.map((p) => (
            <PersonRow key={p.kind + p.id} me={v.id}
              p={{ ...p, meta: p.kind === "invite" ? `${cap(p.role)} · invited ${relTime(p.invited)} · link works until ${fmtLongDate(p.expires)}` : `${p.email ? p.email + " · " : ""}${cap(p.role)}${p.status === "deactivated" ? " · deactivated" : ""}` }} />
          ))}
        </List>
      ) : <Empty ic="search" t="No one matches" />}
    </div>
  );
}
