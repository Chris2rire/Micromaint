// Test de bout en bout des intervenants et des absences (S26), avec leur effet sur le planning.
// Données de démo requises (npm run db:seed). Usage : BASE_URL=http://localhost:3000 node tests/e2e/intervenants.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = new URL("../../replica/clone-screens", import.meta.url).pathname;
const b = await chromium.launch();
const errors = [];
const step = (s) => console.log("✓", s);
const ctx = (w = 1440, h = 900) => b.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", timezoneId: "Europe/Paris" });
const watch = (p, tag) => {
  p.on("console", (m) => m.type() === "error" && errors.push(`${tag}: ${m.text()}`));
  p.on("pageerror", (e) => errors.push(`${tag}: ${e.message}`));
};
const go = async (p, url) => { await p.goto(url); await p.waitForLoadState("networkidle"); await p.waitForTimeout(300); };
async function login(p, user) {
  await go(p, BASE + "/login");
  await p.getByLabel("Identifiant").fill(user);
  await p.getByLabel("Mot de passe").fill("octopus");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const assert = (c, msg) => { if (!c) throw new Error("Échec : " + msg); };
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
const weekday = new Date(`${today}T12:00:00Z`).getUTCDay() % 6 !== 0;

const c = await ctx(); const p = await c.newPage(); watch(p, "S26");
await login(p, "cmartin");

// 1. Liste
await go(p, BASE + "/intervenants");
for (const n of ["Julie Roux", "Karim Benali", "Marc Lefèvre"]) await p.getByRole("link", { name: n }).first().waitFor();
await p.getByText(/^Absent du /).first().waitFor();
await p.screenshot({ path: `${OUT}/S26.png`, fullPage: true });
step("liste des intervenants avec disponibilité et prochaine absence");

// 2. Absence sur un jour où des BT sont prévus : enregistrée, avec un avertissement
await p.getByRole("link", { name: "Karim Benali" }).first().click();
await p.waitForURL(/\/intervenants\/[0-9a-f-]{36}$/);
const form = p.locator("form").filter({ hasText: "Ajouter une absence" });
await form.getByLabel(/^Du/).fill(today);
await form.getByLabel(/^Au/).fill(today);
await form.getByLabel(/^Motif/).selectOption("Congés");
await form.getByRole("button", { name: "Ajouter l'absence" }).click();
await p.getByText("Absence enregistrée").first().waitFor();
await p.getByText(/pendant cette absence : pensez à/).first().waitFor();
await p.getByText(/BT prévus? pendant l'absence/).waitFor();
await p.getByRole("link", { name: "Replanifier" }).waitFor();
step("absence ajoutée, BT prévus signalés avec un lien pour replanifier");

// 3. Chevauchement refusé
await form.getByLabel(/^Du/).fill(today);
await form.getByLabel(/^Au/).fill(today);
await form.getByLabel(/^Motif/).selectOption("RTT");
await form.getByRole("button", { name: "Ajouter l'absence" }).click();
await p.getByText(/Une absence est déjà saisie sur cette période/).waitFor();
step("absence qui chevauche une autre : refusée");

// 4. Erreurs de saisie
const later = new Date(`${today}T12:00:00Z`); later.setUTCDate(later.getUTCDate() + 30);
const before = new Date(later); before.setUTCDate(before.getUTCDate() - 2);
await form.getByLabel(/^Du/).fill(later.toISOString().slice(0, 10));
await form.getByLabel(/^Au/).fill(before.toISOString().slice(0, 10));
await form.getByLabel(/^Motif/).selectOption("Autre");
await form.getByRole("button", { name: "Ajouter l'absence" }).click();
await p.getByText("La date de fin doit suivre la date de début.").waitFor();
await p.getByText("Précisez le motif.").waitFor();
assert((await form.getByLabel(/^Motif/).inputValue()) === "Autre", "le motif saisi est conservé après l'erreur");
step("dates inversées et motif « Autre » sans précision : erreurs sur les champs, saisie conservée");
await p.screenshot({ path: `${OUT}/S26-fiche.png`, fullPage: true });

// 5. Le planning affiche l'absence
await go(p, BASE + "/planning");
if (weekday) {
  await p.getByRole("cell", { name: new RegExp(`^Karim Benali, `) }).filter({ hasText: "Absent · Congés" }).waitFor();
  step("le planning affiche la nouvelle absence");
}
await p.getByRole("link", { name: "Absences" }).waitFor();

// 6. Suppression
await p.getByRole("link", { name: "Karim Benali" }).click();
await p.waitForURL(/\/intervenants\//);
await p.getByRole("button", { name: /Supprimer l'absence/ }).first().click();
const dlg = p.getByRole("dialog");
await dlg.getByRole("button", { name: "Supprimer" }).click();
await p.getByText("Absence supprimée").first().waitFor();
await p.getByText("Aucune absence prévue.").waitFor();
step("suppression avec confirmation");

// 7. Nouvel intervenant sans compte
await go(p, BASE + "/intervenants/nouveau");
await p.getByRole("button", { name: "Créer l'intervenant" }).click();
await p.getByText("Indiquez le nom.").waitFor();
await p.getByLabel(/Nom et prénom/).fill("Sophie Martel");
await p.getByLabel(/^Site/).selectOption({ label: "Usine principale" });
await p.getByLabel(/^Équipe/).fill("Intérim");
await p.getByLabel(/Capacité par jour/).fill("7,5");
await p.getByLabel(/Coût horaire/).fill("38,50");
await p.getByRole("button", { name: "Créer l'intervenant" }).click();
await p.waitForURL(/\/intervenants\/[0-9a-f-]{36}$/);
await p.getByText("7 h 30").waitFor();
await p.getByText(/38,50/).waitFor();
await go(p, BASE + "/planning");
await p.getByRole("rowheader", { name: /Sophie Martel/ }).waitFor();
step("intervenant sans compte créé, visible dans le planning");

// 8. Désactivation : il disparaît du planning
await p.getByRole("link", { name: "Sophie Martel" }).click();
await p.getByRole("link", { name: "Modifier" }).click();
await p.getByRole("checkbox", { name: /Intervenant actif/ }).click();
await p.getByRole("button", { name: "Enregistrer" }).click();
await p.waitForURL(/\/intervenants\/[0-9a-f-]{36}$/);
await p.getByText("Inactif").first().waitFor();
await go(p, BASE + "/planning");
assert((await p.getByRole("rowheader", { name: /Sophie Martel/ }).count()) === 0, "intervenant inactif absent du planning");
step("intervenant désactivé : retiré du planning");
await c.close();

// 9. Mobile
{
  const c2 = await ctx(390, 844); const m = await c2.newPage(); watch(m, "S26-390");
  await login(m, "cmartin");
  for (const url of ["/intervenants", "/intervenants/nouveau"]) {
    await go(m, BASE + url);
    const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(over <= 1, `${url} : pas de débordement horizontal (${over}px)`);
  }
  await go(m, BASE + "/intervenants");
  await m.getByRole("link", { name: "Julie Roux" }).last().click();
  await m.waitForURL(/\/intervenants\//);
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(over <= 1, `fiche : pas de débordement horizontal (${over}px)`);
  await m.screenshot({ path: `${OUT}/S26-fiche-390.png`, fullPage: true });
  step("390 px : liste, fiche et formulaire sans débordement");
  await c2.close();
}

// 10. Droits
{
  const c3 = await ctx(); const t = await c3.newPage(); watch(t, "S26-tech");
  await login(t, "kbenali"); await t.goto(BASE + "/intervenants");
  await t.waitForURL(/acces-refuse/);
  step("droits : technicien redirigé");
  await c3.close();
}

await b.close();
const real = errors.filter((e) => !e.includes("acces-refuse") && !e.includes("403"));
console.log(real.length ? "ERREURS:\n" + real.join("\n") : "ERREURS: aucune");
process.exit(real.length ? 1 : 0);
