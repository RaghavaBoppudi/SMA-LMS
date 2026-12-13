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
        <p>Sign in with the Google account you use for your course.</p>
        {msg && <div className="banner" style={{ textAlign: "left" }}>{msg}</div>}
        <GoogleButton mock={isMock()} />
        <p className="note" style={{ marginTop: 20 }}>New students: signing in creates your account, then you request a seat in a batch. No Google account? Make one free at accounts.google.com with any email.</p>
        <p className="note">Instructors and graders: open the invite link your admin emailed you.</p>
        {isMock() && <p className="demo-hint">Demo data: no Supabase is connected, so this signs you in as Emily, a new student. Use the bar below to switch roles.</p>}
      </div>
    </div>
  );
}
