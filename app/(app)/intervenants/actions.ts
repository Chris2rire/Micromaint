"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { absenceSchema, addAbsence, deleteAbsence, saveTechnician, technicianSchema } from "@/lib/data/technicians";

export type FormState = { errors?: Record<string, string>; values?: Record<string, string>; error?: string; ok?: boolean; info?: string };

const vals = (form: FormData) => Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
const flatten = (issues: { path: PropertyKey[]; message: string }[]) => {
  const e: Record<string, string> = {};
  for (const i of issues) e[String(i.path[0])] ??= i.message;
  return e;
};
const num = (v?: string) => (v?.trim() ? Number(v.replace(",", ".").replace(/\s/g, "")) : NaN);
const refresh = (id?: string) => {
  revalidatePath("/intervenants");
  revalidatePath("/planning");
  if (id) revalidatePath(`/intervenants/${id}`);
};

export async function addAbsenceAction(technicianId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("technicians", "update");
  const values = vals(form);
  const parsed = absenceSchema.safeParse({ ...values, detail: values.detail || undefined });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await addAbsence(user, technicianId, parsed.data);
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error }, values } : { error: r.error, values };
  refresh(technicianId);
  return {
    ok: true,
    info: r.plannedCount
      ? `${r.plannedCount} bon${r.plannedCount > 1 ? "s" : ""} de travail ${r.plannedCount > 1 ? "sont prévus" : "est prévu"} pendant cette absence : pensez à ${r.plannedCount > 1 ? "les" : "le"} replanifier.`
      : undefined,
  };
}

export async function deleteAbsenceAction(technicianId: string, absenceId: string) {
  const user = await requirePermission("technicians", "update");
  const r = await deleteAbsence(user, technicianId, absenceId);
  if ("ok" in r) refresh(technicianId);
  return r;
}

export async function saveTechnicianAction(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  const user = await requirePermission("technicians", id ? "update" : "create");
  const values = vals(form);
  const parsed = technicianSchema.safeParse({
    fullName: values.fullName,
    team: values.team,
    siteId: values.siteId,
    capacityHours: num(values.capacityHours),
    hourlyCost: values.hourlyCost?.trim() ? num(values.hourlyCost) : 0,
  });
  if (!parsed.success) return { errors: flatten(parsed.error.issues), values };
  const r = await saveTechnician(user, id, { ...parsed.data, active: id ? values.active === "on" : true });
  if ("error" in r) return r.field ? { errors: { [r.field]: r.error }, values } : { error: r.error, values };
  refresh(r.id);
  redirect(`/intervenants/${r.id}`);
}
