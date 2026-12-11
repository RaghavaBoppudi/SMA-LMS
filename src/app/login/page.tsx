import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Flash, Logo } from "@/components/Shell";
import { signInWithEmail, signInWithGoogle, verifyCode } from "./actions";
import { HashError } from "./HashError";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; sent?: string; email?: string; reason?: string }>;
}) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/");

  const sent = sp.sent && sp.email;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_30rem_at_50%_-10%,rgba(99,102,241,0.18),transparent)] dark:bg-[radial-gradient(60rem_30rem_at_50%_-10%,rgba(99,102,241,0.25),transparent)]" />
      <div className="card relative w-full max-w-sm p-7 shadow-xl shadow-brand-500/5">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold tracking-tight">Welcome back</h1>
        <p className="muted mb-6">Sign in to your learning portal</p>

        <HashError />
        <Flash
          error={
            sp.error === "Missing sign-in code"
              ? undefined
              : (sp.error ?? (sp.reason === "inactive" ? "Your account has been deactivated. Contact the admin." : undefined))
          }
        />

        {sent ? (
          <>
            <p className="mb-4 text-sm">
              We sent an email to <strong>{sp.email}</strong>. Type the code from it below, or click the link in the email.
            </p>
            <form action={verifyCode} className="space-y-3">
              <input type="hidden" name="email" value={sp.email} />
              <label className="label" htmlFor="token">Code</label>
              <input id="token" name="token" inputMode="numeric" autoComplete="one-time-code" required
                className="input text-center text-lg tracking-[0.4em]" placeholder="123456" autoFocus />
              <button className="btn w-full">Sign in</button>
            </form>
            <form action={signInWithEmail} className="mt-4 text-center">
              <input type="hidden" name="email" value={sp.email} />
              <button className="text-sm text-zinc-500 hover:underline">Send a new code</button>
            </form>
            <p className="mt-2 text-center"><a href="/login" className="text-sm text-zinc-500 hover:underline">Use a different email</a></p>
          </>
        ) : (
          <>
            <form action={signInWithGoogle}>
              <button className="btn-secondary w-full">Continue with Google</button>
            </form>
            <div className="my-5 flex items-center gap-3 text-xs text-zinc-400">
              <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" /> or <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            </div>
            <form action={signInWithEmail} className="space-y-3">
              <label className="label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email" required className="input" placeholder="you@example.com" />
              <button className="btn w-full">Email me a sign-in code</button>
            </form>
          </>
        )}
        <p className="muted mt-6 text-center text-xs">No password needed. New students are asked for a few details after signing in.</p>
      </div>
    </main>
  );
}
