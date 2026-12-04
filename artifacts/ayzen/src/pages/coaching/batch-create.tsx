import { useLocation } from "wouter";
import type { BatchInput } from "@ayzen/coaching-core";
import { BatchForm } from "@/components/coaching/batch-form";
import { PageHead } from "@/components/coaching/okas/ui";
import { useCreateBatch } from "@/lib/coaching-api";

export default function BatchCreate() {
  const [, navigate] = useLocation();
  const create = useCreateBatch();
  async function onSubmit(value: BatchInput) {
    await create.mutateAsync(value);
    navigate("/coaching/batches");
  }
  return (
    <>
      <PageHead
        eyebrow="Batches"
        title="New batch"
        sub="One batch is one recurring class: days, time window, monthly fee and capacity."
      />
      <BatchForm submitLabel="Create batch" onSubmit={onSubmit} />
    </>
  );
}
