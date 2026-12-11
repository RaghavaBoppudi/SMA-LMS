import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { SignupForm } from "./SignupForm";
import { Logo } from "@/components/Shell";

export default async function SignupPage() {
  const profile = await getProfile({ allowPending: true });
  if (profile.status !== "pending") redirect("/profile");
  const first = true;
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md p-7">
        <div className="mb-6"><Logo /></div>
        <h1 className="text-xl font-semibold">{first ? "Welcome to SMATech LMS" : "Your profile"}</h1>
        <p className="muted mb-6">
          A few details before you start.
        </p>
        <SignupForm profile={profile} />
      </div>
    </main>
  );
}
