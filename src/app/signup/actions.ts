"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyWelcome } from "@/lib/notify";
import { createClient } from "@/lib/supabase/server";
import { getProfile, homeFor } from "@/lib/auth";
import { checkGithub } from "@/lib/github";
import { US_TIME_ZONES } from "@/lib/timezones";

export type SignupState = { error?: string; saved?: boolean; values?: Record<string, string> };

export async function saveProfile(_prev: SignupState, formData: FormData): Promise<SignupState> {
  const profile = await getProfile({ allowPending: true });
  const v = {
    name: String(formData.get("name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
    time_zone: String(formData.get("time_zone") ?? ""),
    github_profile: String(formData.get("github_profile") ?? "").trim(),
    repo_url: String(formData.get("repo_url") ?? "").trim(),
  };

  if (v.name.length < 2) return { error: "Please enter your full name.", values: v };
  if (!/^\+?[0-9 ()-]{7,20}$/.test(v.phone)) return { error: "Please enter a valid phone / WhatsApp number.", values: v };
  if (!US_TIME_ZONES.some((t) => t.value === v.time_zone)) return { error: "Please choose your time zone.", values: v };

  if (profile.role === "student") {
    const ghError = await checkGithub(v.github_profile, v.repo_url);
    if (ghError) return { error: ghError, values: v };
  }

  const supabase = await createClient();
  const wasPending = profile.status === "pending";
  const { error } = await supabase
    .from("profiles")
    .update({
      name: v.name,
      phone: v.phone,
      time_zone: v.time_zone,
      github_profile: v.github_profile || null,
      repo_url: v.repo_url || null,
      ...(wasPending ? { status: "active" } : {}),
    })
    .eq("id", profile.id);
  if (error) return { error: error.message, values: v };

  if (wasPending) {
    after(() => notifyWelcome(profile.id));
    redirect(homeFor(profile.role));
  }
  return { saved: true, values: v };
}
