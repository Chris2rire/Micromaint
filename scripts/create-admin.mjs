// Crée le premier compte administrateur si la base n'a encore aucun utilisateur.
// Mot de passe : variable ADMIN_PASSWORD, sinon un mot de passe aléatoire affiché une seule fois.
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { hash } from "@node-rs/argon2";

const sql = postgres(process.env.DATABASE_URL ?? "postgres://micromaint:micromaint@localhost:5432/micromaint", { max: 1, onnotice: () => {} });
try {
  const [{ n }] = await sql`select count(*)::int as n from users`;
  if (n > 0) {
    console.log("Des utilisateurs existent déjà : aucun compte créé.");
  } else {
    const login = process.env.ADMIN_LOGIN || "admin";
    const password = process.env.ADMIN_PASSWORD || randomBytes(9).toString("base64url");
    const [role] = await sql`select id from roles where name = 'admin'`;
    await sql`insert into users (login, full_name, password_hash, role_id, all_sites)
              values (${login}, 'Administrateur', ${await hash(password)}, ${role.id}, true)`;
    const [{ s }] = await sql`select count(*)::int as s from sites`;
    if (s === 0) await sql`insert into sites (code, name) values ('PRINC', 'Site principal')`;
    console.log("──────────────────────────────────────────────");
    console.log(` Compte administrateur créé : ${login}`);
    if (!process.env.ADMIN_PASSWORD) console.log(` Mot de passe provisoire   : ${password}`);
    console.log(" Changez-le après la première connexion : menu du compte → Mon compte.");
    console.log("──────────────────────────────────────────────");
  }
} finally {
  await sql.end();
}
