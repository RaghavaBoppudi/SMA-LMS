import { canJoin, describeSession, sessionEnd, todayIST } from "@/lib/schedule";
import type { BatchWithTrack } from "@/lib/batch";

export type SessionRow = {
  id: string; date: string; start_time_ist: string; duration_min: number | null;
  zoom_link: string | null; topic: string | null; status: string;
};

/** The next not-yet-finished session, with a Join button from 15 minutes before start. */
export function NextSession({ batch, sessions, timeZone }: { batch: BatchWithTrack; sessions: SessionRow[]; timeZone?: string | null }) {
  const now = new Date();
  const next = sessions
    .filter((s) => s.status !== "cancelled" && s.date >= todayIST(now))
    .find((s) => sessionEnd(s, batch.duration_min) > now);
  const link = next?.zoom_link ?? batch.zoom_link;
  const live = next && canJoin(next, batch.duration_min, now);

  return (
    <div className="card">
      <h2 className="font-medium">{next?.date === todayIST(now) ? "Tonight's session" : "Next session"}</h2>
      {!next ? (
        <p className="muted mt-2">No upcoming sessions scheduled.</p>
      ) : (
        <>
          <p className="mt-2 text-sm">{describeSession(next, timeZone)}</p>
          {next.topic && <p className="muted mt-1">{next.topic}</p>}
          {next.start_time_ist.slice(0, 5) !== batch.start_time_ist.slice(0, 5) && (
            <p className="mt-1 text-sm font-medium text-amber-700 dark:text-amber-400">Changed start time for this day</p>
          )}
          <div className="mt-3">
            {!link ? (
              <p className="muted">Zoom link not posted yet.</p>
            ) : live ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="btn">Join on Zoom</a>
            ) : (
              <p className="muted">The Join button appears 15 minutes before the start.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
