import { useLocation } from "wouter";
import type { BatchInput } from "@ayzen/coaching-core";
import { BatchForm } from "@/components/coaching/batch-form";
import { useCreateBatch } from "@/lib/coaching-api";

export default function BatchCreate() {
  const [, navigate] = useLocation();
  const create = useCreateBatch();
  async function onSubmit(value: BatchInput) {
    await create.mutateAsync(value);
    navigate("/coaching/batches");
  }
  return <BatchForm submitLabel="Create batch" onSubmit={onSubmit} />;
}
