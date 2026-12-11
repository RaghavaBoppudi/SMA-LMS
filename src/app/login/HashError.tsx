"use client";

import { useEffect, useState } from "react";

// Supabase puts link errors after "#" (e.g. #error_code=otp_expired), which the server never sees.
export function HashError() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.hash.slice(1));
    const code = p.get("error_code");
    if (!code && !p.get("error")) return;
    setMsg(
      code === "otp_expired"
        ? "That sign-in link has expired or was already used (some email apps open links to scan them). Ask for a new one below, then type the 6-digit code from the email."
        : (p.get("error_description") ?? "Sign-in failed. Please try again."),
    );
    history.replaceState(null, "", "/login");
  }, []);
  if (!msg) return null;
  return (
    <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
      {msg}
    </div>
  );
}
