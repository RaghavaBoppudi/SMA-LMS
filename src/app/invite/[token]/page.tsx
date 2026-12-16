import { createHash } from "node:crypto";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { AuthShell } from "@/components/AuthShell";
import { getDb, isMock } from "@/lib/data";
import { fmtLongDate } from "@/lib/format";

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { error } = await searchParams;
  const db = await getDb();
  const inv = await db.rpc("invite_lookup", { token_hash: createHash("sha256").update(token).digest("hex") });
  const ok = inv?.state === "ok";
  return (
    <AuthShell>
      {error && <div className="banner">{error}</div>}
      {ok ? (
        <>
          <h1>You’re invited</h1>
          <p className="lede">{inv!.inviter} invited you as {inv!.role === "instructor" ? "an instructor" : "a grader"}. Sign in as <b style={{ color: "var(--ink)" }}>{inv!.email}</b>.</p>
          <GoogleButton mock={isMock()} invite={token} />
          <p className="note" style={{ marginTop: 20 }}>Works once, until {fmtLongDate(inv!.expires_at)}, and only with that Google account.</p>
        </>
      ) : (
        <>
          <h1>Invite expired</h1>
          <p className="lede">This link no longer works. Ask your admin for a new one.</p>
        </>
      )}
      <Link className="btn s mt" href="/login">Back to sign in</Link>
    </AuthShell>
  );
}
