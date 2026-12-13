import { NextResponse, type NextRequest } from "next/server";
import { isMock } from "@/lib/data";
import { mockTakeUpload } from "@/lib/storage";

// Demo data mode only: stands in for Supabase Storage signed links.
const TYPES: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", csv: "text/csv; charset=utf-8", txt: "text/plain; charset=utf-8" };

export async function GET(req: NextRequest) {
  if (!isMock()) return new NextResponse("Not found", { status: 404 });
  const p = req.nextUrl.searchParams;
  const { mockBlobs } = await import("@/lib/data/mock");
  const v = mockBlobs()[p.get("path") ?? ""];
  if (v == null) return new NextResponse("Not found", { status: 404 });
  const name = p.get("name") ?? "file";
  const ext = name.split(".").pop()!.toLowerCase();
  const body = typeof v === "string" ? Buffer.from(v, "utf8") : v;
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "content-type": p.get("inline") ? TYPES[ext] ?? "text/plain; charset=utf-8" : "application/octet-stream",
      "content-disposition": `${p.get("inline") ? "inline" : "attachment"}; filename="${name.replace(/"/g, "")}"`,
      "x-content-type-options": "nosniff",
    },
  });
}

export async function PUT(req: NextRequest) {
  if (!isMock()) return new NextResponse("Not found", { status: 404 });
  const p = req.nextUrl.searchParams;
  const bucket = p.get("bucket") ?? "", path = p.get("path") ?? "";
  if (!mockTakeUpload(bucket, path)) return new NextResponse("This upload link was already used or never issued", { status: 403 });
  const { mockBlobs } = await import("@/lib/data/mock");
  mockBlobs()[path] = Buffer.from(await req.arrayBuffer());
  return NextResponse.json({ ok: true });
}
