import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { can, requireUser } from "@/lib/auth";
import { getRequest } from "@/lib/data/requests";
import { techniciansFor } from "@/lib/data/workorders";
import { Alert, Breadcrumb, Card, DescriptionList } from "@/components/ui/display";
import { PriorityIndicator, StatusBadge } from "@/components/ui/badge";
import { fmtDateTime } from "@/lib/format";
import { ReviewPanel, AnswerPanel } from "./review-panel";

export const metadata = { title: "Demande d'intervention — Micromaint" };

const actionLabels: Record<string, string> = {
  create: "Demande créée",
  "status:accepted": "Demande acceptée",
  "status:rejected": "Demande refusée",
  "status:info_requested": "Complément demandé",
  "status:converted": "Transformée en bon de travail",
  answer: "Complément apporté par le demandeur",
};

export default async function RequestDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ cree?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { cree } = await searchParams;
  const r = await getRequest(user, id);
  if (!r) notFound();
  const reviewer = can(user, "work_requests", "update");
  const canConvert = can(user, "work_orders", "create");
  const open = ["new", "info_requested", "accepted"].includes(r.status);
  const technicians = reviewer && open ? await techniciansFor(user, r.siteId) : [];

  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb items={[{ label: "Demandes", href: "/demandes" }, { label: r.number }]} />
      {cree && (
        <Alert tone="success" title={`Demande ${r.number} envoyée`}>
          Le service maintenance l&apos;a reçue. Vous pouvez suivre son avancement sur cette page ou dans « Demandes ».
        </Alert>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-muted">{r.number}</p>
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-[650]">
            Demande d&apos;intervention <StatusBadge kind="work_request" status={r.status} />
          </h1>
          <p className="text-sm text-muted">Signalée par {r.requester} le {fmtDateTime(r.createdAt)}</p>
        </div>
      </div>

      {r.status === "converted" && r.workOrderId && (
        <Alert tone="success" title={`Transformée en bon de travail ${r.workOrderNumber}`}>
          <Link href={`/bons/${r.workOrderId}`} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
            Voir le bon de travail <ArrowRight className="size-4" />
          </Link>
        </Alert>
      )}
      {r.status === "rejected" && <Alert tone="danger" title="Demande refusée">{r.reviewComment}</Alert>}
      {r.status === "info_requested" && (
        <Alert tone="warning" title="Le service maintenance a besoin d'une précision">{r.reviewComment}</Alert>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-5">
          <Card title="Description">
            <p className="whitespace-pre-line break-words text-md">{r.description}</p>
          </Card>
          <Card title="Détails">
            <DescriptionList
              cols={2}
              items={[
                {
                  label: "Équipement",
                  value: r.equipmentId ? (
                    <Link href={`/equipements/${r.equipmentId}`} className="text-accent hover:underline">
                      <span className="font-mono">{r.equipmentCode}</span> {r.equipmentName}
                    </Link>
                  ) : null,
                },
                { label: "Emplacement", value: r.locationName ? `${r.siteName} › ${r.locationName}` : r.siteName },
                { label: "Urgence", value: <PriorityIndicator level={r.urgency} /> },
                { label: "Traitée par", value: r.reviewer ? `${r.reviewer}, le ${fmtDateTime(r.reviewedAt)}` : null },
              ]}
            />
          </Card>
          <Card title="Suivi">
            <ol className="flex flex-col gap-3">
              {r.history.map((h, i) => (
                <li key={i} className="flex flex-col">
                  <span className="text-sm text-muted">{fmtDateTime(h.at)} · {h.user ?? "—"}</span>
                  <span className="font-medium">{actionLabels[h.action] ?? h.action}</span>
                  {h.comment && <span className="whitespace-pre-line text-muted">{h.comment}</span>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
        <div className="flex flex-col gap-5">
          {reviewer && open && (
            <ReviewPanel
              id={r.id}
              status={r.status}
              canConvert={canConvert}
              defaults={{ title: r.description.split("\n")[0].slice(0, 120), priority: String(r.urgency) }}
              technicians={technicians.map((t) => ({ value: t.id, label: t.fullName }))}
            />
          )}
          {r.status === "info_requested" && r.requestedBy === user.id && <AnswerPanel id={r.id} />}
        </div>
      </div>
    </div>
  );
}
