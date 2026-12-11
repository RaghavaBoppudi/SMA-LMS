import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getProfile } from "@/lib/auth";
import { driveClientConfigured, googleAuthUrl } from "@/lib/drive";

export async function GET(request: Request) {
  const profile = await getProfile();
  if (profile.role !== "admin") return NextResponse.redirect(new URL("/", request.url));
  if (!driveClientConfigured()) return NextResponse.redirect(new URL("/admin/settings?error=Google+client+ID+and+secret+are+not+set", request.url));
  const state = crypto.randomBytes(16).toString("hex");
  (await cookies()).set("g_oauth_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" });
  return NextResponse.redirect(googleAuthUrl(state));
}
