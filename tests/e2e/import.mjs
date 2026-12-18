// Test de bout en bout de l'import (équipements puis historique). Données de démo requises : npm run db:seed.
// Usage : BASE_URL=http://localhost:3000 node tests/e2e/import.mjs
import { chromium } from "playwright";
import ExcelJS from "exceljs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = new URL("../../replica/clone-screens", import.meta.url).pathname;
const step = (s) => console.log("✓", s);
const errors = [];
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: "fr-FR", timezoneId: "Europe/Paris", acceptDownloads: true });
const p = await c.newPage();
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const go = async (url) => { await p.goto(BASE + url); await p.waitForLoadState("networkidle"); await p.waitForTimeout(300); };

await go("/login");
await p.getByLabel("Identifiant").fill("cmartin");
await p.getByLabel("Mot de passe").fill("octopus");
await p.getByRole("button", { name: "Se connecter" }).click();
await p.waitForURL((u) => !u.pathname.startsWith("/login"));

// 1. Le bouton « Importer » mène à l'écran ; le modèle se télécharge et contient les bonnes feuilles.
await go("/equipements");
await p.getByRole("link", { name: "Importer" }).click();
await p.waitForURL(/\/import\?type=equipements/);
const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Télécharger le modèle" }).click()]);
const tplPath = "/tmp/modele-equipements.xlsx";
await dl.saveAs(tplPath);
const tpl = new ExcelJS.Workbook();
await tpl.xlsx.readFile(tplPath);
const names = tpl.worksheets.map((w) => w.name);
if (names.join("|") !== "Équipements|Exemple|Mode d'emploi") throw new Error("feuilles inattendues : " + names);
step(`modèle téléchargé (${dl.suggestedFilename()}) : ${names.join(", ")}`);

// 2. On remplit le modèle comme le ferait un utilisateur.
const ws = tpl.getWorksheet("Équipements");
// Saisie à partir de la ligne 2, colonne par colonne d'après les en-têtes, comme dans Excel.
const heads = ws.getRow(1).values.map((v) => String(v ?? "").replace("*", ""));
const put = (rowNo, rec) => { for (const [h, v] of Object.entries(rec)) { const col = heads.indexOf(h); if (col < 1) throw new Error("colonne " + h); ws.getRow(rowNo).getCell(col).value = v; } };
put(2, { "Code": "CMP-500", "Nom": "Compresseur de l'atelier de maintenance", "Site": "PRINC", "Emplacement": "Bâtiment C > Atelier mécanique", "Famille": "Compresseurs", "Criticité": 1, "État": "En service", "Mise en service": new Date(Date.UTC(2020, 5, 1)), "Valeur d'achat (€)": 21500.5 });
put(3, { "Code": "MOT-CMP-500", "Nom": "Moteur du compresseur", "Site": "PRINC", "Emplacement": "Bâtiment C > Atelier mécanique", "Famille": "Moteurs électriques", "Équipement parent": "CMP-500", "Criticité": "2" });
put(4, { "Code": "SANS NOM", "Site": "PRINC" });
const eqFile = "/tmp/import-equipements.xlsx";
await tpl.xlsx.writeFile(eqFile);

await p.setInputFiles('input[type="file"]', eqFile);
await p.getByRole("button", { name: "Vérifier le fichier" }).click();
await p.getByText("2 à créer").waitFor({ timeout: 15000 }).catch(async (e) => { console.log((await p.locator("main").innerText()).slice(0, 2500)); throw e; });
await p.getByText("1 en erreur").waitFor();
await p.getByText(/emplacement\(s\) créé\(s\)/).waitFor();
step("vérification : 2 à créer, 1 erreur, emplacements à créer signalés");
await p.screenshot({ path: `${OUT}/IMPORT-verification.png`, fullPage: true });
await p.getByRole("button", { name: "Importer 2 lignes" }).click();
await p.getByText(/Import terminé : 2 équipement\(s\) créé\(s\)/).waitFor();
step("import des équipements terminé");
await go("/equipements?vue=liste&q=CMP-500");
await p.getByRole("link", { name: "MOT-CMP-500" }).click();
await p.waitForURL(/\/equipements\/[0-9a-f-]+$/);
await p.getByText("Moteur du compresseur").first().waitFor();
await p.getByRole("link", { name: /CMP-500.*Compresseur/ }).waitFor();
step("fiche créée avec son équipement parent");

// 3. Historique des bons de travail
const hw = new ExcelJS.Workbook();
const h = hw.addWorksheet("Historique");
h.addRow(["Ancien n°", "Code équipement*", "Type*", "Intitulé*", "Date de début*", "Intervenant", "Temps passé (h)", "Coût pièces (€)", "Compte rendu"]);
h.addRow(["OT-9001", "CMP-500", "Correctif", "Courroie cassée remplacée", new Date(Date.UTC(2025, 9, 14, 10, 30)), "Karim Benali", 1.5, 42, "Courroie SPZ remplacée, tension réglée."]);
h.addRow(["OT-9002", "CMP-500", "Préventif", "Vidange annuelle", "03/02/2025", "Gérard Ancien", "2", "", ""]);
h.addRow(["OT-9003", "XXX-404", "Correctif", "Équipement inconnu", "03/02/2025", "", "", "", ""]);
const hFile = "/tmp/import-historique.xlsx";
await hw.xlsx.writeFile(hFile);

await go("/import?type=historique");
await p.setInputFiles('input[type="file"]', hFile);
await p.getByRole("button", { name: "Vérifier le fichier" }).click();
await p.getByText("2 à créer").waitFor();
await p.getByText(/XXX-404.*introuvable/).waitFor();
await p.getByRole("button", { name: "Importer 2 lignes" }).click();
await p.getByText(/Import terminé : 2 bon de travail\(s\) créé\(s\)/).waitFor();
await p.screenshot({ path: `${OUT}/IMPORT-historique.png`, fullPage: true });
step("import de l'historique terminé (ancien intervenant créé)");

// Réimport du même fichier : rien en double.
await p.setInputFiles('input[type="file"]', hFile);
await p.getByRole("button", { name: "Vérifier le fichier" }).click();
await p.getByText("2 ignorée(s)").waitFor();
step("réimport : les 2 bons déjà présents sont ignorés (pas de doublon)");

// L'historique apparaît sur la fiche de l'équipement, avec le temps passé.
await go("/equipements?vue=liste&q=CMP-500");
await p.getByRole("link", { name: "CMP-500", exact: true }).click();
await p.waitForURL(/\/equipements\/[0-9a-f-]+$/);
await p.getByRole("tab", { name: /Historique/ }).click();
await p.getByText("Courroie cassée remplacée").waitFor();
await p.getByText("Temps passé : 1 h 30").waitFor();
await p.getByRole("link", { name: "Courroie cassée remplacée" }).click();
await p.getByText("OT-9001").waitFor();
step("bon importé visible dans l'historique de l'équipement, ancien n° affiché");
await p.screenshot({ path: `${OUT}/IMPORT-bon-importe.png`, fullPage: true });

console.log("ERREURS:", errors.length ? errors : "aucune");
await b.close();
if (errors.length) process.exit(1);
