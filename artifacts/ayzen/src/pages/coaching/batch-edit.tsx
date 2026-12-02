import { Link, useLocation } from "wouter";
import type { BatchInput } from "@ayzen/coaching-core";
import { BatchForm } from "@/components/coaching/batch-form";
import { useBatch, useUpdateBatch } from "@/lib/coaching-api";

export default function BatchEdit({ id }: { id: number }) {
  const [, navigate] = useLocation();
  const { data, isLoading, isError } = useBatch(id);
  const update = useUpdateBatch(id);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading batch...</p>;
  if (isError || !data) return <p className="text-sm text-red-500">Batch not found. <Link href="/coaching/batches" className="underline">Back to batches</Link></p>;
  if (data.status === "archived") return <p className="text-sm">This batch is archived. Unarchive it from the batch list to edit. <Link href="/coaching/batches" className="underline">Back</Link></p>;

  async function onSubmit(value: BatchInput) {
    await update.mutateAsync(value);
    navigate("/coaching/batches");
  }
  return <BatchForm initial={data} submitLabel="Save changes" onSubmit={onSubmit} />;
}
