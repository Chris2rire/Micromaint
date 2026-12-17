import postgres from "postgres";

// Une seule connexion partagée (réutilisée en développement malgré le rechargement à chaud).
const g = globalThis as unknown as { __mmSql?: postgres.Sql };

export const sql =
  g.__mmSql ??
  postgres(process.env.DATABASE_URL ?? "postgres://micromaint:micromaint@localhost:5432/micromaint", {
    max: 10,
    idle_timeout: 30,
    transform: postgres.camel, // colonnes snake_case → propriétés camelCase
    types: {
      // numeric → number (quantités, relevés). Les montants sont en centimes (bigint) : voir toNumber.
      numeric: { to: 1700, from: [1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
      bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
  });

if (process.env.NODE_ENV !== "production") g.__mmSql = sql;

export type Tx = postgres.TransactionSql;
