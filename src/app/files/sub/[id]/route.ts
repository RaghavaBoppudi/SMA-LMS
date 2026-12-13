import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/data";
import { signedDownloadUrl } from "@/lib/storage";

// Submission files: the student who sent it, its graders, the instructor and admins.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [f] = await (await getDb()).select("submission_files", { id });
  if (!f || f.deleted_at || f.check_status !== "ok") return new NextResponse("Not found", { status: 404 });
  const inline = req.nextUrl.searchParams.get("inline") === "1";
  return NextResponse.redirect(new URL(await signedDownloadUrl("submissions", f.storage_path, f.file_name, inline), req.url));
}
