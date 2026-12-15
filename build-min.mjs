// build-min.mjs — Rend le code d'ONNAÏA illisible pour la publication (point 133).
//
// Principe : on NE touche PAS aux sources (elles restent lisibles pour le développement).
// Ce script lit toute l'appli et en écrit une copie minifiée + brouillée dans un dossier
// de sortie (par défaut « dist/ »). C'est cette copie qui part en ligne.
//
// Ce qui est fait, sans jamais rien casser :
//   - chaque fichier .js / .mjs est minifié par esbuild, un par un (les noms de variables
//     internes deviennent illisibles ; les commentaires et les espaces sautent).
//     On traite chaque fichier isolément : les imports, les imports dynamiques et le
//     graphe des modules ne sont jamais touchés → mêmes noms de fichiers, même liste du
//     service worker, rien à réécrire ailleurs.
//   - sw.js est un script classique (pas un module) : minifié sans format de module.
//   - index.html : CSS et scripts « classiques » intégrés minifiés, commentaires HTML
//     retirés ; l'importmap, la balise module et la structure restent intacts.
//   - manifest.json : compacté. Images + dossier routeur/ (modèle, vendor) : copiés tels quels
//     (déjà minifiés / binaires).
//   - AUCUNE fausse clé n'est insérée (demande expresse de l'éditeur).
//
// Pré-requis : esbuild. Lancer :  node build-min.mjs [dossier_de_sortie]
// esbuild est résolu via ESBUILD_PATH (chemin d'un esbuild installé) si défini.

import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const SRC = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(SRC, process.argv[2] || "dist");

// esbuild : soit installé à côté, soit pointé par ESBUILD_PATH.
const esbuildUrl = process.env.ESBUILD_PATH
  ? pathToFileURL(path.resolve(process.env.ESBUILD_PATH)).href
  : "esbuild";
const esbuild = await import(esbuildUrl);

// Fichiers / dossiers du dépôt qui ne font PAS partie du site en ligne.
const HORS_SITE = new Set(["dist", "tests", "node_modules", ".git", "modal", "build-min.mjs"]);
const COPIER_TELQUEL = /\.(webp|png|jpg|jpeg|gif|ico|svg|onnx|wasm|bin|woff2?|ttf|txt|md)$/i;
// Fichiers déjà minifiés / vendor : on copie sans y retoucher.
const DEJA_MIN = /\.min\.(js|mjs)$/i;
const estVendorRouteur = (rel) => rel.split(path.sep)[0] === "routeur";

let nJs = 0, nCopie = 0, octetsAvant = 0, octetsApres = 0;

function viderSortie() {
  if (fs.existsSync(OUT)) fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
}

async function minifierJs(code, estModule) {
  const r = await esbuild.transform(code, {
    minify: true,
    legalComments: "none",
    ...(estModule ? { format: "esm" } : {}), // sw.js et scripts inline : script classique, pas de format module
    target: "es2020",
  });
  return r.code;
}

async function minifierCss(code) {
  const r = await esbuild.transform(code, { loader: "css", minify: true, legalComments: "none" });
  return r.code;
}

// --- index.html : minifier les blocs intégrés sans réécrire la structure ---
async function minifierHtml(html) {
  // retirer les commentaires HTML (jamais à l'intérieur d'un script/style)
  html = html.replace(/<!--(?!\[if)[\s\S]*?-->/g, "");
  // <style> ... </style>
  const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)];
  for (const m of styles) {
    try {
      const mini = (await minifierCss(m[1])).trim();
      html = html.replace(m[0], m[0].replace(m[1], mini));
    } catch {}
  }
  // <script> classiques intégrés (ni src=, ni type=module, ni importmap/json)
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  for (const m of scripts) {
    const attrs = m[1] || "", corps = m[2];
    if (/\bsrc\s*=/.test(attrs)) continue; // script externe : rien à minifier
    if (/type\s*=\s*["'](module|importmap|application\/json)["']/i.test(attrs)) continue;
    if (!corps.trim()) continue;
    try {
      const mini = (await minifierJs(corps, false)).trim().replace(/;?\s*$/, "");
      html = html.replace(m[0], "<script" + attrs + ">" + mini + "</script>");
    } catch {}
  }
  return html;
}

async function traiter(rel) {
  const abs = path.join(SRC, rel);
  const dst = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const ext = path.extname(rel).toLowerCase();

  // vendor routeur + fichiers déjà minifiés + binaires/texte : copie fidèle
  if (estVendorRouteur(rel) || DEJA_MIN.test(rel) || COPIER_TELQUEL.test(rel)) {
    fs.copyFileSync(abs, dst);
    nCopie++;
    return;
  }
  if (ext === ".js" || ext === ".mjs") {
    const code = fs.readFileSync(abs, "utf8");
    octetsAvant += Buffer.byteLength(code);
    const estModule = rel !== "sw.js"; // seul sw.js est un script classique
    const mini = await minifierJs(code, estModule);
    fs.writeFileSync(dst, mini);
    octetsApres += Buffer.byteLength(mini);
    nJs++;
    return;
  }
  if (rel === "index.html") {
    const html = fs.readFileSync(abs, "utf8");
    octetsAvant += Buffer.byteLength(html);
    const mini = await minifierHtml(html);
    fs.writeFileSync(dst, mini);
    octetsApres += Buffer.byteLength(mini);
    nCopie++;
    return;
  }
  if (rel === "manifest.json") {
    fs.writeFileSync(dst, JSON.stringify(JSON.parse(fs.readFileSync(abs, "utf8"))));
    nCopie++;
    return;
  }
  // tout autre fichier du site : copie fidèle
  fs.copyFileSync(abs, dst);
  nCopie++;
}

function lister(dir, base = "") {
  const out = [];
  for (const nom of fs.readdirSync(path.join(SRC, dir || "."))) {
    const rel = base ? path.join(base, nom) : nom;
    if (!base && HORS_SITE.has(nom)) continue;
    if (nom.startsWith(".")) continue; // .git, .gitignore, fichiers cachés
    const st = fs.statSync(path.join(SRC, rel));
    if (st.isDirectory()) out.push(...lister(rel, rel));
    else out.push(rel);
  }
  return out;
}

viderSortie();
const fichiers = lister("");
// on ne publie pas les notes de travail ni la licence du dépôt dans le site
const garder = fichiers.filter((f) => !/\.md$/i.test(f) && f !== "LICENSE");
for (const f of garder) await traiter(f);

const ko = (o) => (o / 1024).toFixed(0) + " Ko";
console.log("Sortie : " + OUT);
console.log("JS/MJS minifiés : " + nJs + " · autres fichiers copiés : " + nCopie);
console.log("Poids du code minifié : " + ko(octetsAvant) + " → " + ko(octetsApres) + " (" + Math.round((1 - octetsApres / octetsAvant) * 100) + " % de moins)");
