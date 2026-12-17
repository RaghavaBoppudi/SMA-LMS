import { redirect } from "next/navigation";
import { getSidebar, getViewer } from "@/lib/queries";
import { DeviceTimeZone, NavLinks, type NavItem } from "@/components/client";
import { Av } from "@/components/ui";
import { cap, tagColor } from "@/lib/format";
import { Wordmark } from "@/components/Logo";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const v = await getViewer();
  if (!v) redirect("/login");
  if (v.status !== "active") redirect("/login?reason=deactivated");
  if (!v.onboarded_at) redirect("/onboarding");
  const sb = await getSidebar(v);

  const nav: NavItem[] = {
    student: [
      { href: "/", icon: "house", label: "Home" },
      { href: "/courses", icon: "book", label: "Courses", match: ["/assignments"] },
      { href: "/grades", icon: "checkmark_seal", label: "Grades", count: sb.newGrades },
      { href: "/attendance", icon: "person_crop_circle_badge_checkmark", label: "Attendance" },
    ],
    grader: [{ href: "/grade", icon: "book", label: "Courses", count: sb.queue }],
    instructor: [
      { href: "/", icon: "house", label: "Today" },
      { href: "/courses", icon: "book", label: "Courses", match: ["/assignments"] },
    ],
    admin: [
      { href: "/admin", icon: "square_grid_2x2", label: "Overview" },
      { href: "/admin/users", icon: "person_2", label: "People" },
      { href: "/courses", icon: "book", label: "Courses", match: ["/assignments"] },
      { href: "/admin/attendance", icon: "person_crop_circle_badge_checkmark", label: "Attendance" },
      { href: "/admin/reports", icon: "chart_bar", label: "Reports" },
      { href: "/admin/audit", icon: "list_bullet", label: "Activity log" },
    ],
  }[v.role];
  const courseBase = v.role === "grader" ? "/grade/" : "/courses/";
  const courses: NavItem[] = sb.courses.map((c) => ({ href: courseBase + c.id, icon: "book", label: c.name, dot: tagColor(c.name), count: c.count }));
  const settings: NavItem = { href: "/settings", icon: "gear_alt", label: "Settings" };

  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><Wordmark /></div>
        <nav className="nav" aria-label="Main">
          <NavLinks items={[...nav, ...(courses.length ? [{ href: "", icon: "", label: v.role === "student" ? "My courses" : v.role === "grader" ? "Grading" : "Teaching", section: true }] : []), ...courses]} variant="side" />
        </nav>
        <div style={{ marginTop: "auto" }}>
          <NavLinks items={[settings]} variant="side" />
        </div>
        <div className="me" style={{ marginTop: 4 }}>
          <Av n={v.full_name} />
          <div><b>{v.full_name}</b><small>{cap(v.role)}</small></div>
        </div>
      </aside>
      <main className="main" id="main">{children}</main>
      <DeviceTimeZone saved={v.saved_time_zone} />
      <nav className="tabbar" aria-label="Main">
        <NavLinks items={[...nav.slice(0, 4), settings]} variant="tab" />
      </nav>
    </div>
  );
}
