// Applique les migrations SQL de db/migrations dans l'ordre, une seule fois chacune.
// Usage : npm run db:migrate   (ou, dans le conteneur : node scripts/migrate.mjs)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const url = process.env.DATABASE_URL ?? "postgres://micromaint:micromaint@localhost:5432/micromaint";
const dir = process.env.MIGRATIONS_DIR ?? join(process.cwd(), "db", "migrations");

// Le serveur de base de données peut démarrer après l'application : on réessaie pendant 60 s.
async function connect() {
  for (let i = 0; i < 30; i++) {
    const sql = postgres(url, { max: 1, onnotice: () => {} });
    try {
      await sql`select 1`;
      return sql;
    } catch {
      await sql.end({ timeout: 1 }).catch(() => {});
      console.log("Base de données pas encore prête, nouvel essai dans 2 s…");
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error("Impossible de joindre la base de données.");
}

const sql = await connect();
try {
  await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
  await sql`select pg_advisory_lock(724001)`; // un seul processus migre à la fois
  const done = new Set((await sql`select name from schema_migrations`).map((r) => r.name));
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    console.log(`→ migration ${file}`);
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(dir, file), "utf8"));
      await tx`insert into schema_migrations (name) values (${file})`;
    });
  }
  console.log("Base à jour.");
  await sql`select pg_advisory_unlock(724001)`;
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
