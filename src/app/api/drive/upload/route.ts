import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { startResumableUpload } from "@/lib/drive";

// POST { batch_id, name, mime, size, sub } → { url } for a direct browser→Drive resumable upload.
export async function POST(request: NextRequest) {
  const profile = await getProfile();
  if (profile.role === "student") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const body = (await request.json()) as { batch_id: string; name: string; mime: string; size: number; sub: string };
  const supabase = await createClient();
  const { data: ok } = await supabase.rpc("can_manage_batch", { b: body.batch_id });
  if (!ok) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const sub = (["notes", "recordings", "assignments"].includes(body.sub) ? body.sub : "notes") as "notes" | "recordings" | "assignments";
  try {
    const url = await startResumableUpload(body.batch_id, sub, body.name, body.mime, body.size);
    return NextResponse.json({ url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
