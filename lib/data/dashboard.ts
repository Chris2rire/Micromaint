import "server-only";
import { sql } from "../db";
import { visibleSites, type CurrentUser } from "../auth";

export async function dashboardKpis(user: CurrentUser) {
  const sites = visibleSites(user);
  const [k] = await sql<{ requestsTodo: number; openWo: number; lateWo: number; closed30: number; hours7: number; stopped: number }[]>`
    select
      (select count(*)::int from work_requests where status = 'new' and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))) as requests_todo,
      (select count(*)::int from work_orders where status not in ('closed','cancelled') and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))) as open_wo,
      (select count(*)::int from work_orders where due_at < now() and status not in ('done','closed','cancelled') and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))) as late_wo,
      (select count(*)::int from work_orders where status = 'closed' and closed_at > now() - interval '30 days' and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))) as closed30,
      (select coalesce(sum(l.minutes), 0)::int from work_order_labor l join work_orders w on w.id = l.work_order_id
        where l.started_at > now() - interval '7 days' and (${sites}::uuid[] is null or w.site_id = any(${sites}::uuid[]))) as hours7,
      (select count(*)::int from equipment where status = 'stopped' and (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))) as stopped`;
  return k;
}

export async function searchAll(user: CurrentUser, q: string) {
  const sites = visibleSites(user);
  const like = `%${q.trim()}%`;
  const [equipment, workOrders, requests] = await Promise.all([
    sql<{ id: string; code: string; name: string }[]>`
      select id, code, name from equipment where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))
        and (code ilike ${like} or name ilike ${like} or serial_number ilike ${like}) order by code limit 20`,
    sql<{ id: string; number: string; title: string; status: string }[]>`
      select id, number, title, status from work_orders where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))
        and (number ilike ${like} or title ilike ${like}) order by created_at desc limit 20`,
    sql<{ id: string; number: string; description: string; status: string }[]>`
      select id, number, description, status from work_requests where (${sites}::uuid[] is null or site_id = any(${sites}::uuid[]))
        and (number ilike ${like} or description ilike ${like}) order by created_at desc limit 20`,
  ]);
  return { equipment, workOrders, requests };
}
