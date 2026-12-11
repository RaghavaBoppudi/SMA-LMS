import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Flash, Shell } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { AssignmentForm, type AssignmentRow } from "@/components/AssignmentForm";
import { loadBatch } from "@/lib/batch";

export default async function EditAssignmentPage({ params, searchParams }: { params: Promise<{ id: string; aid: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id, aid } = await params;
  const sp = await searchParams;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  if (!manages) redirect(`/batches/${id}/assignments/${aid}`);
  const { data: a } = await supabase.from("assignments").select("*").eq("id", aid).eq("batch_id", id).maybeSingle<AssignmentRow>();
  if (!a) notFound();
  return (
    <Shell profile={profile}>
      <Flash error={sp.error} />
      <BatchHeader batch={batch} active="assignments" />
      <Link href={`/batches/${id}/assignments/${aid}`} className="muted mb-4 inline-block hover:underline">← Back</Link>
      <AssignmentForm batchId={id} a={a} />
    </Shell>
  );
}
