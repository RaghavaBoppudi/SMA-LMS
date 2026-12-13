import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/data";
import { signedDownloadUrl } from "@/lib/storage";

// Read the row first (RLS decides if this user may see it), then hand out a 60-second link.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [f] = await (await getDb()).select("course_files", { id });
  if (!f) return new NextResponse("Not found", { status: 404 });
  if (f.kind === "recording" || !f.storage_path) return NextResponse.redirect(f.url ?? new URL("/", req.url));
  const name = f.title.includes(".") ? f.title : f.title + "." + f.storage_path.split(".").pop();
  return NextResponse.redirect(new URL(await signedDownloadUrl("course-files", f.storage_path, name, name.endsWith(".pdf")), req.url));
}
