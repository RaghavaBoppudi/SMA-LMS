import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/types";

/** Current user's profile, or redirect to /login. Handles pending and deactivated accounts. */
export async function getProfile(opts: { allowPending?: boolean } = {}): Promise<Profile> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).single<Profile>();
  if (!profile) redirect("/login?error=no-profile");
  if (profile.status === "inactive") redirect("/auth/signout?reason=inactive");
  if (profile.status === "pending" && !opts.allowPending) redirect("/signup");
  return profile;
}

/** Require one of the given roles; otherwise send the user to their own home. */
export async function requireRole(...roles: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!roles.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}

export function homeFor(role: Role) {
  return role === "admin" ? "/admin" : role === "mentor" ? "/mentor" : "/student";
}
