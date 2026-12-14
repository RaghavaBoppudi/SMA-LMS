// Demo mode only: a believable Zoom participant list for a class, so the
// attendance screens can be tried without a Zoom account.
import type { Participant } from "../zoom";

export function demoParticipants(roster: { full_name: string; email: string }[], startsAt: string, minutes: number): { instance: string; participants: Participant[] } {
  const t0 = Date.parse(startsAt);
  const at = (m: number) => new Date(t0 + m * 60_000).toISOString();
  const out: Participant[] = [];
  roster.forEach((r, i) => {
    const n = (i * 5 + 3) % 9;
    if (n === 0) return; // didn't come
    const late = n === 1 ? minutes - 20 : n % 3; // one person only stays 20 minutes
    if (n === 4) { // dropped and rejoined from another device
      out.push({ name: r.full_name, email: r.email, join_time: at(1), leave_time: at(30), seconds: 29 * 60 });
      out.push({ name: r.full_name, email: r.email, join_time: at(28), leave_time: at(minutes), seconds: (minutes - 28) * 60 });
      return;
    }
    out.push({ name: r.full_name, email: n === 6 ? null : r.email, join_time: at(late), leave_time: at(minutes), seconds: (minutes - late) * 60 });
  });
  out.push({ name: "Guest phone", email: null, join_time: at(5), leave_time: at(minutes), seconds: (minutes - 5) * 60 });
  return { instance: "demo-" + startsAt, participants: out };
}
