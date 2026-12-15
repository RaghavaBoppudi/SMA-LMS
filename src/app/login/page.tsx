import { redirect } from "next/navigation";
import { GoogleButton } from "@/components/GoogleButton";
import { isMock } from "@/lib/data";
import { getViewer } from "@/lib/queries";

export default async function Login({ searchParams }: { searchParams: Promise<{ reason?: string; error?: string }> }) {
  const sp = await searchParams;
  const v = await getViewer();
  if (v && v.status === "active") redirect("/");
  const msg = sp.reason === "deactivated" ? "Your account is deactivated. Ask your SMELearn admin if this is a mistake." : sp.error;
  return (
    <div className="signin">
      <div className="box">
        <h1>SMELearn</h1>
        {msg && <div className="banner" style={{ textAlign: "left" }}>{msg}</div>}
        <GoogleButton mock={isMock()} />
        <p className="note" style={{ marginTop: 20 }}>New students: sign in with Google to create your account, then request a seat.</p>
        <p className="note">Instructors and graders: use your invite link.</p>
        {isMock() && <p className="demo-hint">Demo data. Switch roles with the bar below.</p>}
      </div>
    </div>
  );
}
