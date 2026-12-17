"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  answerRequest, convertRequest, convertSchema, createRequest, requestSchema, reviewRequest, type ReviewAction,
} from "@/lib/data/requests";
import { fromLocalInput } from "@/lib/format";

export type FormState = { errors?: Record<string, string>; values?: Record<string, string>; error?: string };

const flatten = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[String(i.path[0])] ??= i.message;
  return e;
};

export async function createRequestAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("work_requests", "create");
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = requestSchema.safeParse({ ...values, equipmentId: values.equipmentId || undefined });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await createRequest(user, parsed.data);
  revalidatePath("/demandes");
  redirect(`/demandes/${r.id}?cree=1`);
}

export async function reviewAction(id: string, action: ReviewAction, comment: string | null) {
  const user = await requirePermission("work_requests", "update");
  const r = await reviewRequest(user, id, action, comment?.trim() || null);
  revalidatePath(`/demandes/${id}`);
  revalidatePath("/demandes");
  return r;
}

export async function answerAction(id: string, text: string) {
  const user = await requirePermission("work_requests", "create");
  if (text.trim().length < 3) return { error: "Écrivez votre réponse." };
  const r = await answerRequest(user, id, text.trim());
  revalidatePath(`/demandes/${id}`);
  return r;
}

export async function convertAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("work_orders", "create");
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const parsed = convertSchema.safeParse({
    ...values,
    technicianId: values.technicianId || null,
    dueAt: values.dueAt ? fromLocalInput(values.dueAt) : null,
    plannedMinutes: Math.round(Number((values.plannedHours || "0").replace(",", ".")) * 60) || 0,
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await convertRequest(user, id, parsed.data);
  if ("error" in r) return { error: r.error, values };
  revalidatePath("/demandes");
  revalidatePath("/bons");
  redirect(`/bons/${r.workOrderId}?depuis=demande`);
}
