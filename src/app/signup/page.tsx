import Link from "next/link";
import { getProfile, homeFor } from "@/lib/auth";
import { SignupForm } from "./SignupForm";
import { Logo } from "@/components/Shell";

export default async function SignupPage() {
  const profile = await getProfile({ allowPending: true });
  const first = profile.status === "pending";
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md p-7">
        <div className="mb-6"><Logo /></div>
        <h1 className="text-xl font-semibold">{first ? "Welcome to SMATech LMS" : "Your profile"}</h1>
        <p className="muted mb-6">
          {first ? "A few details before you start." : <Link href={homeFor(profile.role)} className="hover:underline">← Back to dashboard</Link>}
        </p>
        <SignupForm profile={profile} />
      </div>
    </main>
  );
}
