// Génère app/tokens.css à partir de replica/design/tokens.json.
// Usage : npm run tokens   (à relancer après chaque changement de jetons, puis contrast.py)
import { readFileSync, writeFileSync } from "node:fs";

const t = JSON.parse(readFileSync(new URL("../replica/design/tokens.json", import.meta.url), "utf8"));
const skip = (k) => k.startsWith("_");
const lines = [];
const v = (name, value) => lines.push(`  --${name}: ${value};`);

for (const [k, val] of Object.entries(t.color)) if (!skip(k)) v(`mm-${k}`, val);
lines.push("");
v("mm-font-sans", t.font.sans);
v("mm-font-mono", t.font.mono);
for (const [k, s] of Object.entries(t.type)) {
  if (skip(k)) continue;
  v(`mm-text-${k}`, `${s.size / 16}rem`);
  v(`mm-text-${k}-lh`, `${s.line / 16}rem`);
  v(`mm-text-${k}-w`, s.weight);
}
lines.push("");
for (const [k, r] of Object.entries(t.radius)) v(`mm-radius-${k}`, `${r}px`);
for (const [k, s] of Object.entries(t.shadow)) v(`mm-shadow-${k}`, s);
for (const [k, m] of Object.entries(t.motion)) if (!skip(k)) v(`mm-motion-${k}`, m);
for (const [k, s] of Object.entries(t.size)) v(`mm-size-${k}`, `${s}px`);
for (const [k, s] of Object.entries(t.layout)) if (typeof s === "number") v(`mm-layout-${k}`, `${s}px`);
for (const [k, z] of Object.entries(t.z)) v(`mm-z-${k}`, z);

const css = `/* Généré par scripts/build-tokens.mjs depuis replica/design/tokens.json — ne pas modifier à la main. */
:root {
${lines.join("\n")}
}

@media (prefers-reduced-motion: reduce) {
  :root { --mm-motion-fast: 0ms; --mm-motion-base: 0ms; --mm-motion-slow: 0ms; }
}
`;
writeFileSync(new URL("../app/tokens.css", import.meta.url), css);

// Statuts → rôles, pour les badges
writeFileSync(
  new URL("../lib/status-tokens.json", import.meta.url),
  JSON.stringify(Object.fromEntries(Object.entries(t.status).filter(([k]) => !skip(k))), null, 2) + "\n",
);
console.log("app/tokens.css et lib/status-tokens.json générés");
