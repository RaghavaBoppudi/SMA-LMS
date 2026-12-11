import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Email links of the form /auth/confirm?token_hash=...&type=email
// Works even if the link is opened in a different browser than the one that asked for it.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = (searchParams.get("type") ?? "email") as EmailOtpType;
  if (token_hash) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) return NextResponse.redirect(`${origin}/`);
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("That sign-in link has expired or was already used. Enter the 6-digit code from the email, or ask for a new one.")}`,
    );
  }
  return NextResponse.redirect(`${origin}/login?error=Missing+sign-in+link`);
}
