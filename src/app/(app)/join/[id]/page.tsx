import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/data";
import { DbError } from "@/lib/data/db";
import { Empty } from "@/components/ui";

/**
 * Join session. The database hands out the Zoom link only while joining is open
 * (from the set minutes before the start until the end; staff at any time), and
 * records the press for attendance. So the link never reaches a student early.
 */
export default async function Join({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  let url: string | null = null, msg = "";
  try {
    url = await db.rpc("join_session", { session_id: id });
  } catch (e) {
    if (!(e instanceof DbError)) throw e;
    msg = e.message;
  }
  if (url) redirect(url);
  const [s] = await db.select("sessions", { id });
  return (
    <div className="wrapc">
      <Empty ic="lock_fill" t="You can’t join yet" s={msg || "This class isn’t available."} />
      {s && <p style={{ textAlign: "center" }}><Link href={`/courses/${s.course_id}/sessions`}>Back to sessions</Link></p>}
    </div>
  );
}
