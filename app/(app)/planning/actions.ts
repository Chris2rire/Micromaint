"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { assignSchema, assignWorkOrder, unscheduleWorkOrder, type AssignResult } from "@/lib/data/planning";

const refresh = (id: string) => {
  revalidatePath("/planning");
  revalidatePath("/bons");
  revalidatePath(`/bons/${id}`);
  revalidatePath("/");
};

export async function assignAction(input: unknown): Promise<AssignResult> {
  const user = await requirePermission("planning", "update");
  const parsed = assignSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Données invalides." };
  const r = await assignWorkOrder(user, parsed.data);
  if ("ok" in r) refresh(parsed.data.workOrderId);
  return r;
}

export async function unscheduleAction(workOrderId: string): Promise<{ ok: true } | { error: string }> {
  const user = await requirePermission("planning", "update");
  const r = await unscheduleWorkOrder(user, workOrderId);
  if ("ok" in r) refresh(workOrderId);
  return r;
}
