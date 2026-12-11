"use client";

import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-4xl">😵</p>
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="muted max-w-md">Please try again. If it keeps happening, tell the SMATech team{error.digest ? ` and mention code ${error.digest}` : ""}.</p>
      <div className="mt-2 flex gap-2">
        <button onClick={reset} className="btn" type="button">Try again</button>
        <Link href="/" className="btn-secondary">Back to dashboard</Link>
      </div>
    </main>
  );
}
