import { createHash } from "node:crypto";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { getDb, isMock } from "@/lib/data";
import { fmtLongDate } from "@/lib/format";

export default async function Invite({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const { error } = await searchParams;
  const db = await getDb();
  const inv = await db.rpc("invite_lookup", { token_hash: createHash("sha256").update(token).digest("hex") });
  const ok = inv?.state === "ok";
  return (
    <div className="signin">
      <div className="box">
        <div className="wm">SMELearn</div>
        {error && <div className="banner" style={{ textAlign: "left" }}>{error}</div>}
        {ok ? (
          <>
            <h1 className="hd1">You’re invited</h1>
            <p>{inv!.inviter} invited you to teach on SMELearn as {inv!.role === "instructor" ? "an instructor" : "a grader"}. Sign in with the Google account for <b style={{ color: "var(--ink)" }}>{inv!.email}</b> to accept.</p>
            <GoogleButton mock={isMock()} invite={token} />
            <p className="note" style={{ marginTop: 20 }}>This link works once, until {fmtLongDate(inv!.expires_at)}. Signing in with a different Google account won’t accept it.</p>
          </>
        ) : (
          <>
            <h1 className="hd1">This invite no longer works</h1>
            <p>It was already used, cancelled or has expired. Ask your SMELearn admin to send a new one.</p>
          </>
        )}
        <Link className="btn t mt2" href="/login">Back to sign in</Link>
      </div>
    </div>
  );
}
