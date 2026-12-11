import { redirect } from "next/navigation";
import Link from "next/link";
import { Flash, Shell } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { AssignmentForm } from "@/components/AssignmentForm";
import { loadBatch } from "@/lib/batch";

export default async function NewAssignmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { profile, batch, manages } = await loadBatch(id);
  if (!manages) redirect(`/batches/${id}/assignments`);
  return (
    <Shell profile={profile}>
      <Flash error={sp.error} />
      <BatchHeader batch={batch} active="assignments" />
      <Link href={`/batches/${id}/assignments`} className="muted mb-4 inline-block hover:underline">← Assignments</Link>
      <AssignmentForm batchId={id} />
    </Shell>
  );
}
