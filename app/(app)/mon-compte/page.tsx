import { requireUser } from "@/lib/auth";
import { Card, DescriptionList, PageHeader } from "@/components/ui/display";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Mon compte — Micromaint" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div className="flex max-w-[var(--mm-layout-form-max)] flex-col gap-5">
      <PageHeader title="Mon compte" />
      <Card title="Informations">
        <DescriptionList cols={2} items={[{ label: "Nom", value: user.fullName }, { label: "Identifiant", value: <span className="font-mono">{user.login}</span> }]} />
      </Card>
      <Card title="Changer mon mot de passe">
        <PasswordForm />
      </Card>
    </div>
  );
}
