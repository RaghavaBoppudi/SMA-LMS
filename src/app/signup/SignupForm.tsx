"use client";

import { useActionState } from "react";
import { saveProfile, type SignupState } from "./actions";
import { US_TIME_ZONES } from "@/lib/timezones";
import type { Profile } from "@/lib/types";

export function SignupForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState<SignupState, FormData>(saveProfile, {});
  const v = state.values ?? {
    name: profile.name ?? "",
    phone: profile.phone ?? "",
    time_zone: profile.time_zone ?? "",
    github_profile: profile.github_profile ?? "",
    repo_url: profile.repo_url ?? "",
  };
  const isStudent = profile.role === "student";

  return (
    <form action={action} className="space-y-4">
      {state.error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {state.error}
        </p>
      )}
      {state.saved && (
        <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300">
          Saved.
        </p>
      )}
      <div>
        <label className="label">Email</label>
        <input className="input bg-zinc-100 dark:bg-zinc-900" value={profile.email} readOnly />
      </div>
      <div>
        <label className="label" htmlFor="name">Full name</label>
        <input id="name" name="name" className="input" defaultValue={v.name} required />
      </div>
      <div>
        <label className="label" htmlFor="phone">Phone / WhatsApp</label>
        <input id="phone" name="phone" className="input" defaultValue={v.phone} placeholder="+1 555 123 4567" required />
      </div>
      <div>
        <label className="label" htmlFor="time_zone">Your time zone</label>
        <select id="time_zone" name="time_zone" className="input" defaultValue={v.time_zone} required>
          <option value="" disabled>Choose…</option>
          {US_TIME_ZONES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
      </div>
      {isStudent && (
        <>
          <div>
            <label className="label" htmlFor="github_profile">GitHub profile URL</label>
            <input id="github_profile" name="github_profile" className="input" defaultValue={v.github_profile}
              placeholder="https://github.com/your-username" required />
          </div>
          <div>
            <label className="label" htmlFor="repo_url">Course repo URL</label>
            <input id="repo_url" name="repo_url" className="input" defaultValue={v.repo_url}
              placeholder="https://github.com/your-username/smatech-aiml" required />
            <p className="muted mt-1">Must be a public repo. Your mentor reviews your work here.</p>
          </div>
        </>
      )}
      <button className="btn w-full" disabled={pending}>
        {pending ? "Checking…" : profile.status === "pending" ? "Finish signup" : "Save"}
      </button>
    </form>
  );
}
