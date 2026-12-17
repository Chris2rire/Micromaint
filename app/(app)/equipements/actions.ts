"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import { equipmentSchema, saveEquipment } from "@/lib/data/equipment";

export type EquipmentFormState = { errors?: Record<string, string>; values?: Record<string, string> };

export async function saveEquipmentAction(_: EquipmentFormState, form: FormData): Promise<EquipmentFormState> {
  const id = (form.get("id") as string) || undefined;
  const user = await requirePermission("equipment", id ? "update" : "create");
  const values = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const nul = (k: string) => (values[k] ? values[k] : null);
  const parsed = equipmentSchema.safeParse({
    ...values,
    locationId: nul("locationId"),
    familyId: nul("familyId"),
    parentId: nul("parentId"),
    manufacturer: values.manufacturer ?? "",
    model: values.model ?? "",
    serialNumber: values.serialNumber ?? "",
    commissionedOn: values.commissionedOn ?? "",
    purchaseValue: values.purchaseValue ?? "",
    notes: values.notes ?? "",
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, values };
  }
  const r = await saveEquipment(user, parsed.data, id);
  if ("error" in r) return { errors: r.error, values };
  revalidatePath("/equipements");
  redirect(`/equipements/${r.id}`);
}
