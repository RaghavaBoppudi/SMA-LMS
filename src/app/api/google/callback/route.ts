import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getProfile } from "@/lib/auth";
import { completeGoogleConnect } from "@/lib/drive";

export async function GET(request: NextRequest) {
  const profile = await getProfile();
  const back = (q: string) => NextResponse.redirect(new URL(`/admin/settings?${q}`, request.url));
  if (profile.role !== "admin") return NextResponse.redirect(new URL("/", request.url));
  const jar = await cookies();
  const state = jar.get("g_oauth_state")?.value;
  jar.delete("g_oauth_state");
  const sp = request.nextUrl.searchParams;
  if (sp.get("error")) return back(`error=${encodeURIComponent(`Google: ${sp.get("error")}`)}`);
  if (!state || state !== sp.get("state") || !sp.get("code")) return back("error=Sign-in+check+failed.+Try+again.");
  try {
    const s = await completeGoogleConnect(sp.get("code")!);
    return back(`notice=${encodeURIComponent(`Google Drive connected (${s.email ?? "account"})`)}`);
  } catch (e) {
    return back(`error=${encodeURIComponent((e as Error).message)}`);
  }
}
