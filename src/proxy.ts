import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  // Demo data mode (no Supabase env): pages check the demo cookie themselves.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SMELEARN_DATA === "mock") return NextResponse.next();
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
