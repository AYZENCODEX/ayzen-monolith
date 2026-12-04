import { Link, useLocation } from "wouter";
import type { BatchInput } from "@ayzen/coaching-core";
import { BatchForm } from "@/components/coaching/batch-form";
import { ErrorNote, Loading, PageHead } from "@/components/coaching/okas/ui";
import { useBatch, useUpdateBatch } from "@/lib/coaching-api";

export default function BatchEdit({ id }: { id: number }) {
  const [, navigate] = useLocation();
  const { data, isLoading, isError } = useBatch(id);
  const update = useUpdateBatch(id);

  if (isLoading) {
    return (
      <>
        <PageHead eyebrow="Batches" title="Edit batch" />
        <Loading rows={4} />
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        <PageHead eyebrow="Batches" title="Edit batch" />
        <ErrorNote>Batch not found. <Link href="/coaching/batches" className="okas-link">Back to batches</Link></ErrorNote>
      </>
    );
  }
  if (data.status === "archived") {
    return (
      <>
        <PageHead eyebrow="Batches" title="Edit batch" sub={data.name} />
        <div className="okas-note" data-tone="warn">
          This batch is archived. Unarchive it from the batch list before editing.{" "}
          <Link href="/coaching/batches" className="okas-link">Back to batches</Link>
        </div>
      </>
    );
  }

  async function onSubmit(value: BatchInput) {
    await update.mutateAsync(value);
    navigate("/coaching/batches");
  }
  return (
    <>
      <PageHead eyebrow="Batches" title="Edit batch" sub={data.name} />
      <BatchForm initial={data} submitLabel="Save changes" onSubmit={onSubmit} />
    </>
  );
}
