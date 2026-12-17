import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { verify } from "@node-rs/argon2";
import { sql } from "./db";

export const SESSION_COOKIE = "mm_session";
const SESSION_DAYS = 14;

export type Module =
  | "equipment" | "work_requests" | "work_orders" | "preventive" | "planning" | "meters"
  | "stock" | "purchasing" | "analytics" | "technicians" | "admin";
export type Action = "read" | "create" | "update" | "delete" | "read_own";

export type CurrentUser = {
  id: string;
  login: string;
  fullName: string;
  role: string;
  permissions: Record<string, Action[]>;
  allSites: boolean;
  siteIds: string[];
  technicianId: string | null;
};

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/* ---------- Limitation des tentatives : 5 échecs → 15 min de blocage (par identifiant) ---------- */
const failures = new Map<string, { count: number; until: number }>();
export function isLocked(login: string) {
  const f = failures.get(login.toLowerCase());
  return !!f && f.until > Date.now();
}
function registerFailure(login: string) {
  const k = login.toLowerCase();
  const f = failures.get(k) ?? { count: 0, until: 0 };
  f.count += 1;
  if (f.count >= 5) {
    f.until = Date.now() + 15 * 60_000;
    f.count = 0;
  }
  failures.set(k, f);
}

export async function login(loginName: string, password: string): Promise<"ok" | "invalid" | "locked" | "disabled"> {
  if (isLocked(loginName)) return "locked";
  const [u] = await sql<{ id: string; passwordHash: string | null; active: boolean }[]>`
    select id, password_hash, active from users where lower(login) = lower(${loginName})`;
  // On vérifie un hash même si l'utilisateur n'existe pas, pour ne pas révéler les identifiants valides par le temps de réponse.
  const ok = await verify(u?.passwordHash ?? "$argon2id$v=19$m=19456,t=2,p=1$WRxJpLlUKyo+h0pDyNJSqA$DvXDnjROEVvdjz0wjZCuoxUAIm5gdl0HXuvXa2C/jIY", password).catch(() => false);
  if (!u || !ok) {
    registerFailure(loginName);
    return "invalid";
  }
  if (!u.active) return "disabled";
  failures.delete(loginName.toLowerCase());

  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await sql`insert into sessions (id, user_id, expires_at) values (${sha(token)}, ${u.id}, ${expires})`;
  await sql`update users set last_login_at = now() where id = ${u.id}`;
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.SESSION_SECURE !== "false" && process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
  return "ok";
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await sql`delete from sessions where id = ${sha(token)}`;
  jar.delete(SESSION_COOKIE);
}

/** Utilisateur de la requête en cours (mis en cache pour la durée de la requête). */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // permissions lues en texte : la transformation camelCase du client renommerait les clés (work_requests → workRequests).
  const [row] = await sql<(Omit<CurrentUser, "siteIds" | "permissions"> & { siteIds: string[] | null; permissionsJson: string })[]>`
    select u.id, u.login, u.full_name, r.name as role, r.permissions::text as permissions_json, u.all_sites,
           (select array_agg(site_id) from user_sites us where us.user_id = u.id) as site_ids,
           (select t.id from technicians t where t.user_id = u.id and t.active limit 1) as technician_id
    from sessions s
    join users u on u.id = s.user_id and u.active
    join roles r on r.id = u.role_id
    where s.id = ${sha(token)} and s.expires_at > now()`;
  if (!row) return null;
  const { permissionsJson, ...rest } = row;
  return { ...rest, permissions: JSON.parse(permissionsJson), siteIds: row.siteIds ?? [] };
});

export async function requireUser(): Promise<CurrentUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export function can(user: CurrentUser, module: Module, action: Action): boolean {
  const all = user.permissions["*"];
  if (all?.includes(action) || (action === "read_own" && all?.includes("read"))) return true;
  const p = user.permissions[module] ?? [];
  if (p.includes(action)) return true;
  return action === "read_own" && p.includes("read");
}

/** Bloque la page ou l'action si le droit manque. */
export async function requirePermission(module: Module, action: Action): Promise<CurrentUser> {
  const u = await requireUser();
  if (!can(u, module, action)) redirect("/acces-refuse");
  return u;
}

/** Liste des sites visibles, ou null si l'utilisateur voit tous les sites. */
export const visibleSites = (u: CurrentUser): string[] | null => (u.allSites ? null : u.siteIds);
