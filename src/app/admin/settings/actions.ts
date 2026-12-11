"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { disconnectDrive } from "@/lib/drive";

export async function disconnectDriveAction() {
  await requireRole("admin");
  await disconnectDrive();
  redirect("/admin/settings?notice=Google+Drive+disconnected");
}
