import Link from "next/link";
import { CalendarDays, CalendarOff, ChevronLeft, ChevronRight } from "lucide-react";
import { can, requirePermission } from "@/lib/auth";
import { addDays, getPlanning, todayParis, mondayOf } from "@/lib/data/planning";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/display";
import { FilterLink } from "@/components/filter-link";
import { PlanningBoard } from "./planning-board";

export const metadata = { title: "Planning — Octopus" };

const longDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
const longDayYear = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const at = (d: string) => new Date(`${d}T12:00:00Z`);

/** Numéro de semaine ISO 8601. */
function isoWeek(monday: string) {
  const d = at(addDays(monday, 3)); // le jeudi décide de l'année
  const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}

export default async function PlanningPage({
  searchParams,
}: {
  searchParams: Promise<{ semaine?: string; site?: string; weekend?: string }>;
}) {
  const user = await requirePermission("planning", "read");
  const sp = await searchParams;
  const data = await getPlanning(user, { site: sp.site, week: sp.semaine, weekend: sp.weekend === "1" });
  const canEdit = can(user, "planning", "update");
  const thisWeek = mondayOf(todayParis());
  const last = data.days[data.days.length - 1] ?? addDays(data.from, 4);
  const keep = { site: data.siteId && data.sites.length > 1 ? data.siteId : undefined, weekend: sp.weekend };
  const href = (semaine?: string, extra: Record<string, string | undefined> = keep) => {
    const qs = new URLSearchParams();
    if (semaine && semaine !== thisWeek) qs.set("semaine", semaine);
    for (const [k, v] of Object.entries(extra)) if (v) qs.set(k, v);
    const s = qs.toString();
    return s ? `/planning?${s}` : "/planning";
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Planning"
        description="Répartissez les bons de travail entre les intervenants, jour par jour."
        actions={
          can(user, "technicians", "read") && (
            <Button asChild variant="secondary">
              <Link href="/intervenants"><CalendarOff /> Absences</Link>
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Changer de semaine" className="flex items-center gap-1">
          <Button asChild variant="secondary" size="sm">
            <Link href={href(addDays(data.from, -7))} aria-label="Semaine précédente"><ChevronLeft /></Link>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <Link href={href(addDays(data.from, 7))} aria-label="Semaine suivante"><ChevronRight /></Link>
          </Button>
          {data.from !== thisWeek && (
            <Button asChild variant="ghost" size="sm">
              <Link href={href(undefined)}>Cette semaine</Link>
            </Button>
          )}
        </nav>
        <h2 className="text-md font-semibold" aria-live="polite">
          Semaine {isoWeek(data.from)}
          <span className="ml-2 font-normal text-muted">
            du {longDay.format(at(data.from))} au {longDayYear.format(at(last))}
          </span>
        </h2>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {data.sites.length > 1 &&
            data.sites.map((s) => (
              <FilterLink
                key={s.id}
                param="site"
                value={s.id}
                label={s.name}
                current={data.siteId ?? undefined}
                extra={{ semaine: sp.semaine, weekend: sp.weekend, site: s.id === data.siteId ? s.id : undefined }}
              />
            ))}
          <FilterLink param="weekend" value="1" label="Week-end" current={sp.weekend} extra={{ semaine: sp.semaine, site: keep.site }} />
        </div>
      </div>

      {!data.siteId ? (
        <EmptyState icon={<CalendarDays />} title="Aucun site accessible">
          Votre compte n&apos;est rattaché à aucun site. Demandez à l&apos;administrateur de vous en attribuer un.
        </EmptyState>
      ) : data.technicians.length === 0 ? (
        <EmptyState icon={<CalendarDays />} title="Aucun intervenant sur ce site">
          Ajoutez des intervenants actifs dans le paramétrage pour pouvoir leur répartir des bons de travail.
        </EmptyState>
      ) : (
        <PlanningBoard
          key={`${data.siteId}-${data.from}`}
          days={data.days}
          today={todayParis()}
          technicians={data.technicians}
          absences={data.absences}
          scheduled={data.scheduled}
          backlog={data.backlog}
          canEdit={canEdit}
          linkTechnicians={can(user, "technicians", "read")}
        />
      )}
    </div>
  );
}
