// Test de bout en bout du parcours principal (données de démo requises : npm run db:seed).
// Usage : npm run build && npm start, puis BASE_URL=http://localhost:3000 node tests/e2e/parcours.mjs
import { chromium } from "playwright";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = new URL("../../replica/clone-screens", import.meta.url).pathname;
const b = await chromium.launch();
const errors = [];
const ctxFor = async (w = 1440, h = 900) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, locale: "fr-FR", timezoneId: "Europe/Paris" });
  return c;
};
const watch = (p, tag) => {
  p.on("console", (m) => m.type() === "error" && errors.push(`${tag}: ${m.text()}`));
  p.on("pageerror", (e) => errors.push(`${tag}: ${e.message}`));
};
async function login(p, user) {
  await go(p, BASE + "/login");
  await p.getByLabel("Identifiant").fill(user);
  await p.getByLabel("Mot de passe").fill("octopus");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const go = async (p, url) => { await p.goto(url); await p.waitForLoadState("networkidle"); await p.waitForTimeout(300); };
const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
const step = (s) => console.log("✓", s);
const expectUrl = (p, re) => p.waitForURL(re, { timeout: 15000 }).catch(async (e) => { console.log("URL:", p.url()); console.log((await p.locator("main").innerText()).slice(0, 1500)); await p.screenshot({ path: "/tmp/shots/fail.png", fullPage: true }); throw e; });

// 0. Écran de connexion + mauvais mot de passe
{
  const c = await ctxFor(); const p = await c.newPage(); watch(p, "S01");
  await go(p, BASE + "/login"); await shot(p, "S01");
  await p.getByLabel("Identifiant").fill("cmartin"); await p.getByLabel("Mot de passe").fill("faux");
  await p.getByRole("button", { name: "Se connecter" }).click();
  await p.getByText("Identifiant ou mot de passe incorrect.").waitFor(); step("S01 refuse un mauvais mot de passe");
  await c.close();
}

// 1. Le demandeur signale un problème (clavier uniquement pour choisir l'équipement)
let requestUrl;
{
  const c = await ctxFor(390, 844); const p = await c.newPage(); watch(p, "demandeur");
  await login(p, "pdurand"); await shot(p, "S02-demandeur-390");
  await go(p, BASE + "/demandes/nouvelle");
  await p.getByRole("button", { name: "Envoyer la demande" }).click();
  await p.getByText("Choisissez l'équipement concerné.").waitFor(); await p.waitForTimeout(600); step("S07 valide les champs obligatoires");
  await p.getByRole("combobox").fill("malax");
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("ArrowUp"); await p.keyboard.press("Enter");
  await p.getByLabel(/Que constatez-vous/).fill("Le malaxeur vibre fortement au démarrage et fait un bruit de claquement.");
  await p.getByText("Rapide", { exact: true }).click();
  await shot(p, "S07-390");
  await p.getByRole("button", { name: "Envoyer la demande" }).click();
  await p.waitForURL(/\/demandes\/[0-9a-f-]+\?cree=1/, { timeout: 8000 }).catch(async (e) => { await p.screenshot({ path: "/tmp/shots/fail.png", fullPage: true }); console.log(await p.locator("main").innerText()); throw e; }); requestUrl = p.url().split("?")[0];
  await p.getByText(/Demande DI-\d+ envoyée/).waitFor(); step("F01 demande créée : " + requestUrl);
  await shot(p, "S09-demandeur-390");
  // Le demandeur ne peut pas ouvrir les bons de travail
  await go(p, BASE + "/bons"); await p.getByText("Accès réservé").waitFor(); step("droits : demandeur bloqué sur /bons");
  await c.close();
}

// 2. Le responsable transforme la demande en BT
let woUrl;
{
  const c = await ctxFor(); const p = await c.newPage(); watch(p, "responsable");
  await login(p, "cmartin"); await shot(p, "S02");
  await go(p, BASE + "/demandes"); await shot(p, "S06");
  await go(p, requestUrl); await shot(p, "S09");
  await p.getByRole("button", { name: "Créer le bon de travail" }).click();
  const dlg = p.getByRole("dialog");
  await dlg.getByLabel("Intervenant").selectOption({ label: "Karim Benali" });
  await dlg.getByLabel("Durée prévue").fill("1,5");
  await dlg.getByRole("button", { name: "Créer le bon de travail" }).click();
  await expectUrl(p, /\/bons\/[0-9a-f-]+\?depuis=demande/); woUrl = p.url().split("?")[0];
  await p.getByText(/créé à partir de la demande/).waitFor(); step("F02 BT créé : " + woUrl);
  await go(p, BASE + "/bons"); await shot(p, "S10");
  await go(p, BASE + "/equipements"); await shot(p, "S03");
  await go(p, BASE + "/equipements?vue=liste"); await shot(p, "S03-liste");
  await go(p, BASE + "/equipements/nouveau"); await shot(p, "S05");
  // Création d'un équipement avec un code en double → erreur
  await p.getByLabel(/^Site/).selectOption({ label: "Usine principale" }); await p.getByLabel("Code").fill("PMP-012"); await p.getByLabel(/^Nom/).fill("Doublon");
  await p.getByRole("button", { name: "Créer l'équipement" }).click();
  await p.getByText("Ce code existe déjà sur ce site.").waitFor(); await p.waitForTimeout(600); step("S05 refuse un code en double");
  await p.getByLabel("Code").fill("PMP-099"); await p.getByLabel(/^Nom/).fill("Pompe de transfert avec un nom très long pour tester l'affichage sur deux lignes");
  await p.getByRole("button", { name: "Créer l'équipement" }).click();
  await expectUrl(p, /\/equipements\/[0-9a-f-]+$/); step("S05 équipement créé");
  await go(p, BASE + "/recherche?q=pompe"); await shot(p, "S29"); step("S29 recherche");
  await c.close();
}

// 3. Le technicien réalise et clôture (tablette)
{
  const c = await ctxFor(820, 1180); const p = await c.newPage(); watch(p, "technicien");
  await login(p, "kbenali"); await shot(p, "S02-technicien-820");
  await go(p, woUrl);
  // Attendre l'hydratation : le bouton n'agit qu'une fois le JavaScript chargé.
  await p.waitForFunction(() => document.readyState === "complete");
  await p.waitForTimeout(800);
  await p.getByRole("button", { name: "Démarrer le chrono" }).click();
  await p.getByRole("button", { name: "Arrêter" }).waitFor({ timeout: 10000 }).catch(async (e) => { console.log((await p.locator("main").innerText()).slice(0, 600)); throw e; }); step("F03 chrono démarré (BT passe en cours)");
  await p.waitForTimeout(1500);
  await p.getByRole("button", { name: "Arrêter" }).click();
  await p.getByRole("button", { name: "Démarrer le chrono" }).waitFor(); step("F03 chrono arrêté");
  await p.getByRole("button", { name: "Saisir un temps" }).click();
  const d = p.getByRole("dialog"); await d.getByLabel("Durée").fill("0,75"); await d.getByLabel("Type").selectOption("travel");
  await d.getByRole("button", { name: "Ajouter" }).click(); await d.waitFor({ state: "detached" }); step("F03 temps manuel ajouté");
  await p.getByLabel("Ce qui a été fait").fill("Silentbloc du moteur cassé, remplacé. Serrage des fixations. Essai à vide puis en charge : vibrations normales.");
  await p.getByLabel("Arrêt de production causé").fill("45");
  await p.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await p.getByText("Compte rendu enregistré").first().waitFor(); step("F03 compte rendu enregistré");
  await shot(p, "S11-820");
  await p.getByRole("button", { name: "Clôturer" }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Clôturer le BT" }).click();
  await p.getByText(/Bon de travail clôturé le/).waitFor(); step("F03 BT clôturé");
  await shot(p, "S11-cloture-820");
  await c.close();
}

// 4. Le responsable voit le résultat dans l'historique de l'équipement + coûts
{
  const c = await ctxFor(); const p = await c.newPage(); watch(p, "responsable2");
  await login(p, "cmartin");
  await go(p, woUrl); await p.getByText("Coûts").waitFor(); await shot(p, "S11");
  await p.getByRole("link", { name: /MLX-002/ }).first().click();
  await p.getByRole("tab", { name: /Historique/ }).click();
  await p.getByText("Le malaxeur vibre", { exact: false }).first().waitFor(); step("F08 historique de l'équipement à jour");
  await shot(p, "S04");
  // Clavier : le menu, puis la navigation
  await c.close();
}

// 5. Largeur mobile 390 px pour les écrans principaux
{
  const c = await ctxFor(390, 844); const p = await c.newPage(); watch(p, "mobile");
  await login(p, "cmartin");
  for (const [path, name] of [["/", "S02-390"], ["/bons", "S10-390"], ["/demandes?statut=toutes", "S06-390"], ["/equipements", "S03-390"], [woUrl.replace(BASE, ""), "S11-390"]]) {
    await go(p, BASE + path); await shot(p, name);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (overflow) errors.push(`débordement horizontal à 390 px : ${path}`);
  }
  step("captures 390 px");
  await c.close();
}

// 6. Paramétrage : emplacement, famille, nouvel utilisateur intervenant, changement de mot de passe
{
  const c = await ctxFor(); const p = await c.newPage(); watch(p, "admin");
  await login(p, "admin");
  await go(p, BASE + "/parametres"); await shot(p, "S28");
  await p.getByRole("button", { name: "Nouvel utilisateur" }).click();
  let d = p.getByRole("dialog");
  await d.getByLabel(/^Nom complet/).fill("Sophie Garnier");
  await d.getByLabel(/^Identifiant de connexion/).fill("sgarnier");
  await d.getByLabel(/^Profil/).selectOption({ label: "Technicien" });
  await d.getByLabel(/^Mot de passe/).fill("court");
  await d.getByRole("button", { name: "Créer l'utilisateur" }).click();
  await d.getByText("8 caractères au minimum.").waitFor(); await p.waitForTimeout(600); step("S28 mot de passe trop court refusé");
  await d.getByLabel(/^Mot de passe/).fill("Atelier-2027");
  await d.getByText("Usine principale").click();
  await d.getByText(/intervient sur les équipements/).click();
  await d.getByLabel(/Coût horaire/).fill("46,50");
  await d.getByRole("button", { name: "Créer l'utilisateur" }).click();
  await d.waitFor({ state: "detached" }); await p.getByRole("cell", { name: "Sophie Garnier Intervenant" }).waitFor(); step("S28 utilisateur intervenant créé");
  await p.getByRole("tab", { name: /Sites et emplacements/ }).click();
  await p.getByRole("button", { name: "Nouvel emplacement" }).click();
  d = p.getByRole("dialog");
  await d.getByLabel(/^Site/).selectOption({ label: "Usine principale" });
  await d.getByLabel(/^Dans/).selectOption({ label: "Bâtiment A — Production" });
  await d.getByLabel(/^Code/).fill("L3"); await d.getByLabel(/^Nom/).fill("Ligne 3 — Ensachage");
  await d.getByLabel(/^Type/).selectOption("line");
  await d.getByRole("button", { name: "Enregistrer" }).click();
  await d.waitFor({ state: "detached" }); await p.getByText("Ligne 3 — Ensachage").waitFor(); step("S28 emplacement créé");
  await shot(p, "S28-emplacements");
  await c.close();
  const c2 = await ctxFor(); const p2 = await c2.newPage(); watch(p2, "nouveau-tech");
  await p2.goto(BASE + "/login"); await p2.getByLabel("Identifiant").fill("sgarnier"); await p2.getByLabel("Mot de passe").fill("Atelier-2027");
  await p2.getByRole("button", { name: "Se connecter" }).click(); await p2.waitForURL((u) => !u.pathname.startsWith("/login"));
  await p2.getByText("Mes interventions").waitFor(); step("nouveau technicien connecté (voit « Mes interventions »)");
  await go(p2, BASE + "/mon-compte");
  await p2.getByLabel(/^Mot de passe actuel/).fill("Atelier-2027"); await p2.getByLabel(/^Nouveau mot de passe/).fill("Atelier-2028"); await p2.getByLabel(/^Confirmer/).fill("Atelier-2028");
  await p2.getByRole("button", { name: "Changer le mot de passe" }).click();
  await p2.getByText("Mot de passe changé").waitFor(); step("changement de mot de passe");
  await go(p2, BASE + "/parametres"); await p2.getByText("Accès réservé").waitFor(); step("droits : technicien bloqué sur le paramétrage");
  await c2.close();
}

console.log("ERREURS:", errors.length ? errors : "aucune");
await b.close();
