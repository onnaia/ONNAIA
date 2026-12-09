// outils-locaux.js — Outils locaux exacts et gratuits : conversions d'unités, calculatrice sûre,
// dates en français, chiffres romains, outilsLocauxPlus, petits utilitaires (pgcd, UUID, base64…).
import { normTxt } from "./utilitaires-texte.js";

// ---------- 10. ONNAÏA CORPS — flux complet ----------

// ============================================================
// SACOCHE D'OUTILS — v21
// Accrochée en permanence au corps (this.sacoche), rangée dans son propre compartiment.
// Règles figées respectées :
// - La sacoche NÉ DÉCIDE JAMAIS de l'intention. Le cerveau (comprendre / routeRequest v19) décide.
//   La sacoche n'est appelée QUE après comprendre(), et uniquement si ses critères déterministes matchent.
// - Elle N'INVENTE JAMAIS de faits. Calcul = formule.
//   Recherche = memoires / sac / historique déjà lus. Sinon elle dit "rien trouvé".
// - Elle ne cible JAMAIS un nom d'IA / fournisseur. Elle est 0 crédit, locale.
// - Elle ne touche PAS à OnnaiaMains (ordonnance / transport externe), ni à SacADos (productions/fichiers),
//   ni au routeur v19, ni à OnnaiaNerfs.
// - Si la demande dépasse le périmètre local déterministe, on retourne { traite:false } et le corps
//   suit son circuit normal (local via reponseLocale, ou externe via fonctionnalité).
// ============================================================

// ---------- Helpers purs sacoche (testables seuls, sans instance) ----------

export const TABLES_CONVERSION = {
  longueur: {
    mm: 0.001,
    cm: 0.01,
    m: 1,
    km: 1000,
    pouce: 0.0254,
    in: 0.0254,
    pied: 0.3048,
    ft: 0.3048,
    mile: 1609.34,
    miles: 1609.34,
  },
  masse: {
    mg: 0.000001,
    g: 0.001,
    kg: 1,
    t: 1000,
    lb: 0.453592,
    livre: 0.453592,
    oz: 0.0283495,
    once: 0.0283495,
  },
  duree: {
    s: 1,
    sec: 1,
    seconde: 1,
    secondes: 1,
    min: 60,
    minute: 60,
    minutes: 60,
    h: 3600,
    heure: 3600,
    heures: 3600,
    jour: 86400,
    jours: 86400,
  },
  volume: { ml: 0.001, cl: 0.01, l: 1, litre: 1, litres: 1, m3: 1000, m: 1000 },
  octets: {
    o: 1,
    b: 1,
    ko: 1024,
    kb: 1024,
    mo: 1024 * 1024,
    mb: 1024 * 1024,
    go: 1024 * 1024 * 1024,
    gb: 1024 * 1024 * 1024,
    to: 1024 * 1024 * 1024 * 1024,
    tb: 1024 * 1024 * 1024 * 1024,
  },
};

const ALIAS_UNIT = {
  millimetre: "mm",
  millimetres: "mm",
  centimetre: "cm",
  centimetres: "cm",
  metre: "m",
  metres: "m",
  kilometre: "km",
  kilometres: "km",
  gramme: "g",
  grammes: "g",
  kilogramme: "kg",
  kilogrammes: "kg",
  tonne: "t",
  tonnes: "t",
  seconde: "s",
  secondes: "s",
  minute: "min",
  minutes: "min",
  heure: "h",
  heures: "h",
  jour: "jour",
  jours: "jour",
  millilitre: "ml",
  millilitres: "ml",
  centilitre: "cl",
  centilitres: "cl",
  litre: "l",
  litres: "l",
  octet: "o",
  octets: "o",
  kilooctet: "ko",
  kilooctets: "ko",
  megaoctet: "mo",
  megaoctets: "mo",
  gigaoctet: "go",
  gigaoctets: "go",
  celsius: "c",
  fahrenheit: "f",
  kelvin: "k",
  degre: "c",
  degres: "c",
  pouces: "pouce",
  pieds: "pied",
};

export function normaliserUnite(u = "") {
  let raw = String(u || "")
    .toLowerCase()
    .trim();
  raw = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (ALIAS_UNIT[raw]) return ALIAS_UNIT[raw];
  let s = raw.replace(/s$/, "");
  if (ALIAS_UNIT[s]) return ALIAS_UNIT[s];
  return s;
}

export function convertirUnite(valeur, uniteSource, uniteCible) {
  const v = Number(valeur);
  if (!isFinite(v)) return null;
  const a = normaliserUnite(uniteSource);
  const b = normaliserUnite(uniteCible);
  // Températures : formule, pas ratio
  const tempSet = new Set(["c", "f", "k"]);
  if (tempSet.has(a) && tempSet.has(b)) {
    let enC = a === "c" ? v : a === "f" ? ((v - 32) * 5) / 9 : v - 273.15;
    let out = b === "c" ? enC : b === "f" ? (enC * 9) / 5 + 32 : enC + 273.15;
    return { valeur: v, de: a, vers: b, resultat: Math.round(out * 10000) / 10000, famille: "temperature" };
  }
  for (const [famille, table] of Object.entries(TABLES_CONVERSION)) {
    if (table[a] !== undefined && table[b] !== undefined) {
      const enBase = v * table[a];
      const out = enBase / table[b];
      return { valeur: v, de: a, vers: b, resultat: Math.round(out * 10000) / 10000, famille };
    }
  }
  return null;
}

export function calculerRegleDeTrois(a, b, c) {
  // a -> b, c -> x, x = b*c/a. Ex : "si 4 pommes coûtent 6 €, combien pour 10 pommes ?" -> 15
  const na = Number(a),
    nb = Number(b),
    nc = Number(c);
  if (!isFinite(na) || !isFinite(nb) || !isFinite(nc) || na === 0) return null;
  const x = (nb * nc) / na;
  return Math.round(x * 10000) / 10000;
}

export function nettoyerTexteBrut(texte = "") {
  let s = String(texte || "");
  s = s
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/([.!?])\1{2,}/g, "$1")
    .trim();
  return s;
}

export function statsTexte(texte = "") {
  const brut = String(texte || "");
  const mots = brut.trim() ? brut.trim().split(/\s+/).length : 0;
  const phrases = (brut.match(/[^.!?]+[.!?]+/g) || []).length || (brut.trim() ? 1 : 0);
  const lignes = brut ? brut.split(/\n/).length : 0;
  const caracteres = brut.length;
  const sansEspaces = brut.replace(/\s/g, "").length;
  const minutes = Math.max(1, Math.ceil(mots / 200));
  return { mots, phrases, lignes, caracteres, sansEspaces, tempsLectureMin: minutes };
}

export function extraireEmailsUrlsNombres(texte = "") {
  const s = String(texte || "");
  const emails = [...new Set(s.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])];
  const urls = [...new Set(s.match(/https?:\/\/[^\s]+/g) || [])];
  const nombres = [...new Set(s.match(/\b\d+(?:[.,]\d+)?\s*(?:%|€|euros?|km|m|kg|g)?\b/g) || [])].map((x) =>
    x.trim(),
  );
  return { emails, urls, nombres };
}

export function genererMotDePasse({ longueur = 16, symboles = true } = {}) {
  const len = Math.min(64, Math.max(8, Number(longueur) || 16));
  const lettres = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const syms = "!@#%&*+-=?";
  const pool = lettres + (symboles ? syms : "");
  let out = "";
  // Crypto si dispo, sinon Math.random (utilitaire local, pas secret d'État)
  const rnd =
    typeof crypto !== "undefined" && crypto.getRandomValues
      ? (n) => {
          const a = new Uint32Array(n);
          crypto.getRandomValues(a);
          return [...a].map((v) => v / 4294967296);
        }
      : (n) => Array.from({ length: n }, () => Math.random());
  const vals = rnd(len);
  for (let i = 0; i < len; i++) out += pool[Math.floor(vals[i] * pool.length)];
  return out;
}

export function tirerDe(faces = 6) {
  const n = Math.min(100, Math.max(2, Number(faces) || 6));
  return 1 + Math.floor(Math.random() * n);
}

export function pileOuFace() {
  return Math.random() < 0.5 ? "Pile" : "Face";
}

export function choixAleatoire(liste = []) {
  if (!liste.length) return null;
  return liste[Math.floor(Math.random() * liste.length)];
}

// ============================================================
// OUTILS LOCAUX PLUS — calculs exacts et réponses pratiques, 0 crédit, hors connexion.
// Ils passent AVANT tout le reste : une réponse exacte et gratuite vaut mieux qu'une IA qui peut se tromper.
// Motifs stricts : en cas de doute, rien n'est intercepté (l'IA répond).
// ============================================================
// Calculatrice sûre (aucun code évalué) : + - * / ^ % ( ), décimales à la virgule, moins unaire, priorités respectées.
export function evaluerExpression(src) {
  const s = String(src)
    .replace(/,/g, ".")
    .replace(/[x×]/gi, "*")
    .replace(/÷/g, "/")
    .replace(/\*\*/g, "^")
    .replace(/\s+/g, "");
  if (!/^[\d.+\-*/^%()]+$/.test(s) || !/\d/.test(s)) return null;
  let i = 0;
  const nombre = () => {
    const m = s.slice(i).match(/^(?:\d+(?:\.\d+)?|\.\d+)/);
    if (!m) throw new Error("nombre");
    i += m[0].length;
    let v = parseFloat(m[0]);
    if (s[i] === "%") {
      i++;
      v /= 100;
    }
    return v;
  };
  const puissance = (b) => {
    if (s[i] === "^") {
      i++;
      return Math.pow(b, facteur());
    }
    return b;
  };
  const facteur = () => {
    if (s[i] === "-") {
      i++;
      return -facteur();
    }
    if (s[i] === "+") {
      i++;
      return facteur();
    }
    if (s[i] === "(") {
      i++;
      const v = expr();
      if (s[i++] !== ")") throw new Error("parenthèse");
      return puissance(v);
    }
    return puissance(nombre());
  };
  const terme = () => {
    let v = facteur();
    while (s[i] === "*" || s[i] === "/") {
      const o = s[i++];
      const w = facteur();
      v = o === "*" ? v * w : v / w;
    }
    return v;
  };
  const expr = () => {
    let v = terme();
    while (s[i] === "+" || s[i] === "-") {
      const o = s[i++];
      const w = terme();
      v = o === "+" ? v + w : v - w;
    }
    return v;
  };
  try {
    const v = expr();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

// Trouve l'opération ENTIÈRE dans une phrase (parenthèses comprises) et la calcule exactement. Jamais un morceau seulement.
export function extraireCalcul(texte) {
  let meilleur = null;
  for (const m of String(texte || "").matchAll(/[\d(][\d\s.,+\-*/x×÷^()]*[\d)]/g)) {
    const e = m[0].trim();
    if (!/\d\s*[+\-*/x×÷^]\s*[\d(]|\)\s*[+\-*/x×÷^]/.test(e)) continue;
    let p = 0,
      ok = true;
    for (const c of e) {
      if (c === "(") p++;
      else if (c === ")") {
        p--;
        if (p < 0) {
          ok = false;
          break;
        }
      }
    }
    if (!ok || p !== 0) continue;
    if (!meilleur || e.length > meilleur.length) meilleur = e;
  }
  if (!meilleur) return null;
  const v = evaluerExpression(meilleur);
  return v === null || !isFinite(v) ? null : { expression: meilleur, valeur: v };
}

export const nfr = (v, d = 4) => {
  const r = Math.round(v * 10 ** d) / 10 ** d;
  return (Object.is(r, -0) ? 0 : r).toLocaleString("fr-FR", { maximumFractionDigits: d });
};

const num = (x) => parseFloat(String(x).replace(/\s/g, "").replace(",", "."));

const NB = String.raw`(-?\d+(?:[.,]\d+)?)`;

const MOIS = [
  "janvier",
  "fevrier",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "aout",
  "septembre",
  "octobre",
  "novembre",
  "decembre",
];

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const dateFr = (d) =>
  d.toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const auj = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
};

// Dates écrites en français : « 14 juillet 1789 », « 1er janvier », « 14/07/2026 ». Sans année : prochaine occurrence.
function datesDans(n) {
  const out = [],
    re = new RegExp(
      String.raw`\b(\d{1,2})(?:er)?\s+(${MOIS.join("|")})(?:\s+(\d{1,4}))?\b|\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b`,
      "g",
    );
  let m;
  while ((m = re.exec(n))) {
    let j,
      mo,
      a,
      sansAn = false;
    if (m[2]) {
      j = +m[1];
      mo = MOIS.indexOf(m[2]);
      a = m[3] ? +m[3] : null;
    } else {
      j = +m[4];
      mo = +m[5] - 1;
      a = m[6] ? +m[6] : null;
      if (a !== null && a < 100) a += 2000;
    }
    if (a === null) {
      sansAn = true;
      a = auj().getUTCFullYear();
    }
    const d = new Date(Date.UTC(0, mo, j));
    d.setUTCFullYear(a);
    if (d.getUTCMonth() !== mo || d.getUTCDate() !== j) continue;
    if (sansAn && d < auj()) d.setUTCFullYear(a + 1);
    out.push({ d, sansAn });
  }
  return out;
}

const romain = (v) => {
  const t = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let s = "";
  for (const [k, r] of t)
    while (v >= k) {
      s += r;
      v -= k;
    }
  return s;
};

const deRomain = (r) => {
  const V = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let t = 0;
  for (let i = 0; i < r.length; i++) {
    const a = V[r[i]],
      b = V[r[i + 1]] || 0;
    t += a < b ? -a : a;
  }
  return romain(t) === r ? t : null;
};

// Unités : [catégorie, facteur vers l'unité de base]
const UNITES = {
  mm: ["l", 0.001],
  millimetre: ["l", 0.001],
  millimetres: ["l", 0.001],
  cm: ["l", 0.01],
  centimetre: ["l", 0.01],
  centimetres: ["l", 0.01],
  m: ["l", 1],
  metre: ["l", 1],
  metres: ["l", 1],
  km: ["l", 1000],
  kilometre: ["l", 1000],
  kilometres: ["l", 1000],
  pouce: ["l", 0.0254],
  pouces: ["l", 0.0254],
  inch: ["l", 0.0254],
  inches: ["l", 0.0254],
  pied: ["l", 0.3048],
  pieds: ["l", 0.3048],
  ft: ["l", 0.3048],
  yard: ["l", 0.9144],
  yards: ["l", 0.9144],
  mile: ["l", 1609.344],
  miles: ["l", 1609.344],
  mi: ["l", 1609.344],
  "mille marin": ["l", 1852],
  "milles marins": ["l", 1852],
  m2: ["s", 1],
  "m²": ["s", 1],
  "metre carre": ["s", 1],
  "metres carres": ["s", 1],
  cm2: ["s", 1e-4],
  "cm²": ["s", 1e-4],
  km2: ["s", 1e6],
  "km²": ["s", 1e6],
  ha: ["s", 1e4],
  hectare: ["s", 1e4],
  hectares: ["s", 1e4],
  are: ["s", 100],
  ares: ["s", 100],
  acre: ["s", 4046.8564224],
  acres: ["s", 4046.8564224],
  "km/h": ["v", 1 / 3.6],
  kmh: ["v", 1 / 3.6],
  "m/s": ["v", 1],
  mph: ["v", 0.44704],
  noeud: ["v", 1852 / 3600],
  noeuds: ["v", 1852 / 3600],
  mg: ["m", 1e-6],
  g: ["m", 0.001],
  gramme: ["m", 0.001],
  grammes: ["m", 0.001],
  kg: ["m", 1],
  kilo: ["m", 1],
  kilos: ["m", 1],
  kilogramme: ["m", 1],
  kilogrammes: ["m", 1],
  tonne: ["m", 1000],
  tonnes: ["m", 1000],
  lb: ["m", 0.45359237],
  livre: ["m", 0.45359237],
  livres: ["m", 0.45359237],
  once: ["m", 0.028349523125],
  onces: ["m", 0.028349523125],
  oz: ["m", 0.028349523125],
  ml: ["c", 0.001],
  cl: ["c", 0.01],
  dl: ["c", 0.1],
  l: ["c", 1],
  litre: ["c", 1],
  litres: ["c", 1],
  gallon: ["c", 3.785411784],
  gallons: ["c", 3.785411784],
  "°c": ["t", "c"],
  c: ["t", "c"],
  celsius: ["t", "c"],
  "°f": ["t", "f"],
  f: ["t", "f"],
  fahrenheit: ["t", "f"],
  k: ["t", "k"],
  kelvin: ["t", "k"],
  seconde: ["d", 1],
  secondes: ["d", 1],
  s: ["d", 1],
  minute: ["d", 60],
  minutes: ["d", 60],
  min: ["d", 60],
  heure: ["d", 3600],
  heures: ["d", 3600],
  h: ["d", 3600],
  jour: ["d", 86400],
  jours: ["d", 86400],
  semaine: ["d", 604800],
  semaines: ["d", 604800],
  annee: ["d", 31557600],
  annees: ["d", 31557600],
  an: ["d", 31557600],
  ans: ["d", 31557600],
  siecle: ["d", 3155760000],
  siecles: ["d", 3155760000],
};

const versK = (v, u) => (u === "c" ? v + 273.15 : u === "f" ? ((v - 32) * 5) / 9 + 273.15 : v),
  deK = (v, u) => (u === "c" ? v - 273.15 : u === "f" ? ((v - 273.15) * 9) / 5 + 32 : v);

const NOM_U = { c: "°C", f: "°F", k: "K" };

export function outilsLocauxPlus(texteBrut) {
  const brut = String(texteBrut || "").trim();
  if (!brut || brut.length > 300) return null;
  const n = normTxt(brut)
    .replace(/[?!]+$/, "")
    .replace(/\s+(stp|svp|s il te plait|merci)$/, "")
    .trim();
  let m;
  // 0. « Quel jour serons-nous dans 100 jours ? », « Dans 3 semaines on sera quel jour ? »
  if (
    (m = n.match(/\bdans (\d{1,4}) (jours?|semaines?|mois|ans?)\b/)) &&
    /\b(quel jour|quelle date|on sera|serons[- ]nous|sera[- ]t[- ]on|ce sera|tombera)\b/.test(n) &&
    !/\b(si|pourquoi|comment|anniversaire de)\b/.test(n)
  ) {
    const k = +m[1],
      u = m[2][0],
      d = new Date();
    d.setHours(12, 0, 0, 0);
    if (u === "j") d.setDate(d.getDate() + k);
    else if (u === "s") d.setDate(d.getDate() + 7 * k);
    else if (u === "m") d.setMonth(d.getMonth() + k);
    else d.setFullYear(d.getFullYear() + k);
    if (k <= 36500)
      return {
        outil: "dates",
        texte: `Dans ${k} ${m[2]}, nous serons le **${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}**.`,
      };
  }
  // 0 bis. Températures en toutes lettres : « 15 degrés Celsius en Fahrenheit »
  if (
    (m = n.match(
      /^(?:convertis |convertir |combien font )?(-?\d+(?:[.,]\d+)?)\s*(?:°\s*)?(?:degres?\s*)?(celsius|fahrenheit|°?c|°?f|(?<=degres?\s*))\b\s*(?:en|vers|=)\s*(?:°\s*)?(?:degres?\s*)?(celsius|fahrenheit|°?c|°?f)\b[ ?!.]*$/,
    ))
  ) {
    const v = num(m[1]),
      de = (m[2] || "c").replace("°", "")[0],
      vers = m[3].replace("°", "")[0];
    if (de !== vers) {
      const r = de === "c" ? (v * 9) / 5 + 32 : ((v - 32) * 5) / 9;
      return {
        outil: "conversion",
        texte: `${nfr(v, 4)} °${de.toUpperCase()} = **${nfr(r, 4)} °${vers.toUpperCase()}**`,
      };
    }
  }
  // 1. Calcul : « (12 + 8) * 3 / 4 », « calcule 2^10 », « combien font 15 % de 240 » est traité ailleurs
  m = n.match(
    /^(?:calcule[rz]?|combien (?:font|fait|ca fait|ca donne|vaut|valent)|ca fait combien|ca donne combien|c est combien|combien c est|quel est le resultat de|resultat de|que vaut|que valent|evalue)?\s*:?\s*([\d\s.,+\-*/^%()x×÷]+?)\s*=?\s*$/,
  );
  if (
    m &&
    /\d\s*[+\-*/^x×÷]\s*[\d(]|\)\s*[+\-*/^x×÷]/.test(m[1]) &&
    !/^\s*\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}\s*$/.test(m[1]) &&
    !/^\s*\d{4}\s*[-/]\s*\d{4}\s*$/.test(m[1])
  ) {
    const v = evaluerExpression(m[1]);
    if (v !== null) return { outil: "calcul", texte: `${m[1].trim()} = **${nfr(v, 6)}**` };
  }
  // 2. Équation du premier degré : « résous 2x + 3 = 7 »
  m = n.match(
    /^(?:resous|resoudre|resolution de|trouve x(?: dans)?|calcule x(?: dans)?)?\s*:?\s*([\dx\s.,+\-*/^()]+)=([\dx\s.,+\-*/^()]+)$/,
  );
  if (m && /x/.test(m[1] + m[2]) && !/[a-wyz]/.test(m[1] + m[2])) {
    const f = (x) => {
      const sub = (e) =>
        e
          .replace(/(\d|\))\s*x/g, "$1*x")
          .replace(/x\s*(\d|\()/g, "x*$1")
          .replace(/x/g, "(" + x + ")");
      const a = evaluerExpression(sub(m[1])),
        b = evaluerExpression(sub(m[2]));
      return a === null || b === null ? null : a - b;
    };
    const f0 = f(0),
      f1 = f(1),
      f2 = f(2);
    if (f0 !== null && f1 !== null && f2 !== null && Math.abs(f2 - f1 - (f1 - f0)) < 1e-9) {
      const a = f1 - f0;
      if (a === 0)
        return {
          outil: "equation",
          texte:
            f0 === 0
              ? "Cette équation est vraie pour **tout x**."
              : "Cette équation n'a **aucune solution**.",
        };
      return { outil: "equation", texte: `${m[1].trim()} = ${m[2].trim()}  ⇒  **x = ${nfr(-f0 / a, 6)}**` };
    }
  }
  // 3. Dates
  const ds = datesDans(n);
  if (/\bjours? (?:entre|separent|ecoules entre)|\bentre le .* et le\b/.test(n) && ds.length >= 2) {
    const k = Math.round(Math.abs(ds[1].d - ds[0].d) / 864e5);
    return {
      outil: "dates",
      texte: `Entre le ${dateFr(ds[0].d)} et le ${dateFr(ds[1].d)} : **${nfr(k, 0)} jour${k > 1 ? "s" : ""}** (${nfr(k / 7, 1)} semaines).`,
    };
  }
  if (/\bquel jour\b|\bjour de la semaine\b|\btombe\b/.test(n) && ds.length === 1 && !ds[0].sansAn) {
    return {
      outil: "dates",
      texte: `Le ${ds[0].d.getUTCDate()} ${MOIS[ds[0].d.getUTCMonth()].replace("fevrier", "février").replace("aout", "août").replace("decembre", "décembre")} ${ds[0].d.getUTCFullYear()} ${ds[0].d < auj() ? "était" : "sera"} un **${JOURS[ds[0].d.getUTCDay()]}**.`,
    };
  }
  if (/\b(?:age|ans)\b/.test(n) && /\bne(?:e)?\b|\bnaissance\b/.test(n)) {
    const t = auj();
    if (ds.length === 1 && !ds[0].sansAn) {
      const d = ds[0].d;
      let a = t.getUTCFullYear() - d.getUTCFullYear();
      if (
        t.getUTCMonth() < d.getUTCMonth() ||
        (t.getUTCMonth() === d.getUTCMonth() && t.getUTCDate() < d.getUTCDate())
      )
        a--;
      if (a >= 0 && a < 130)
        return { outil: "dates", texte: `Né le ${dateFr(d)} : **${a} ans** aujourd'hui.` };
    }
    const y = n.match(/\bne(?:e)? en (\d{4})\b/);
    if (y) {
      const a = t.getUTCFullYear() - +y[1];
      if (a >= 0 && a < 130)
        return {
          outil: "dates",
          texte: `Né en ${y[1]} : **${a - 1} ou ${a} ans** cette année (selon que l'anniversaire est passé ou non).`,
        };
    }
  }
  if (
    /^(?:dans )?combien de (?:jours|temps) (?:reste[- ]t[- ]il |il reste )?(?:avant|jusqu a|d ici)\b/.test(
      n,
    ) &&
    ds.length === 1
  ) {
    const k = Math.round((ds[0].d - auj()) / 864e5);
    if (k >= 0)
      return {
        outil: "dates",
        texte:
          k === 0
            ? "C'est **aujourd'hui** !"
            : `Il reste **${k} jour${k > 1 ? "s" : ""}** avant le ${dateFr(ds[0].d)}.`,
      };
  }
  // 4. TVA (taux normal français 20 %, ou taux indiqué)
  if (/\btva\b|\bht\b|\bttc\b/.test(n)) {
    const tx = (n.match(/(?:tva|taux)(?: de| a)? (\d+(?:[.,]\d+)?)\s*%/) ||
        n.match(/a (\d+(?:[.,]\d+)?)\s*%/) ||
        [])[1],
      t = tx ? num(tx) : 20;
    const v = (n.match(/(\d+(?:[.,]\d+)?)\s*(?:€|euros?)?\s*(?:ht|ttc)\b/) ||
      n.match(/(?:tva|montant)(?: de| sur)? (\d+(?:[.,]\d+)?)\s*(?:€|euros?)/) ||
      [])[1];
    if (v) {
      const x = num(v);
      const ttc =
        /\bttc\b.*\b(?:en|vers)\s+ht\b|\bttc\b(?!.*\bht\b)/.test(n) &&
        !/\bht\b.*\b(?:en|vers)\s+ttc\b/.test(n);
      if (ttc && /\bttc\b/.test(n))
        return {
          outil: "tva",
          texte: `${nfr(x, 2)} € TTC (TVA ${nfr(t, 2)} %) = **${nfr(x / (1 + t / 100), 2)} € HT**, dont ${nfr(x - x / (1 + t / 100), 2)} € de TVA.`,
        };
      return {
        outil: "tva",
        texte: `${nfr(x, 2)} € HT + TVA ${nfr(t, 2)} % (${nfr((x * t) / 100, 2)} €) = **${nfr(x * (1 + t / 100), 2)} € TTC**.${/\bht\b/.test(n) ? "" : `\nSi ${nfr(x, 2)} € est un prix TTC : ${nfr(x / (1 + t / 100), 2)} € HT, dont ${nfr(x - x / (1 + t / 100), 2)} € de TVA.`}`,
      };
    }
  }
  // 5. IMC
  if (/\b(?:imc|indice de masse corporelle)\b/.test(n)) {
    const kg = n.match(/(\d+(?:[.,]\d+)?)\s*(?:kg|kilos?)/),
      mt = n.match(/(\d(?:[.,]\d+)?)\s*m(?:etres?)?\b|(\d{3})\s*cm/);
    if (kg && mt) {
      const p = num(kg[1]),
        h = mt[1] ? num(mt[1]) : num(mt[2]) / 100;
      if (h > 0.5 && h < 2.6) {
        const i = p / (h * h);
        const c = i < 18.5 ? "maigreur" : i < 25 ? "corpulence normale" : i < 30 ? "surpoids" : "obésité";
        return {
          outil: "sante",
          texte: `IMC = ${nfr(p, 1)} / ${nfr(h, 2)}² = **${nfr(i, 1)}** (${c} selon l'OMS pour un adulte).\n_Indicateur général, à interpréter avec un professionnel de santé._`,
        };
      }
    }
  }
  // 6. Hasard
  if (
    (m = n.match(
      /^(?:donne(?:[- ]moi)?|choisis(?:[- ]moi)?|genere(?:[- ]moi)?|pioche|tire(?:[- ]moi)?)\s+(?:un |le )?(?:nombre|chiffre)(?: au hasard| aleatoire)? entre (-?\d+) et (-?\d+)$/,
    )) ||
    (m = n.match(/\b(?:nombre|chiffre) (?:au hasard|aleatoire) entre (-?\d+) et (-?\d+)$/)) ||
    (m = n.match(/^tire(?:r)? (?:au hasard )?entre (-?\d+) et (-?\d+)$/))
  ) {
    let a = +m[1],
      b = +m[2];
    if (a > b) [a, b] = [b, a];
    if (b - a <= 1e9)
      return {
        outil: "hasard",
        texte: `🎲 **${a + Math.floor(Math.random() * (b - a + 1))}** (tiré au hasard entre ${a} et ${b}).`,
      };
  }
  if ((m = n.match(/^(?:lance|jette|roule)(?:[- ]moi)? (\d{1,2}) des?(?: a (\d+) faces)?$/))) {
    const k = Math.min(20, Math.max(1, +m[1])),
      f = Math.min(1000, Math.max(2, +(m[2] || 6)));
    const r = Array.from({ length: k }, () => 1 + Math.floor(Math.random() * f));
    return {
      outil: "hasard",
      texte: `🎲 ${r.join(" · ")}${k > 1 ? ` (total **${r.reduce((x, y) => x + y, 0)}**)` : ""}`,
    };
  }
  if (
    (m = brut.match(
      /^(?:choisis|choisir|choisi|décide|decide)(?:[- ]moi)?(?: pour moi)? entre\s*:?\s*(.{3,120})$/i,
    ))
  ) {
    const opts = m[1]
      .split(/\s*(?:,|\bet\b|\bou\b)\s*/i)
      .map((x) => x.replace(/[?.!]+$/, "").trim())
      .filter(Boolean);
    if (opts.length >= 2 && opts.length <= 12 && opts.every((o) => o.split(/\s+/).length <= 5))
      return {
        outil: "hasard",
        texte: `🎯 Je choisis : **${opts[Math.floor(Math.random() * opts.length)]}**`,
      };
  }
  // 7. Chiffres romains
  if ((m = n.match(/^(?:convertis |ecris )?(\d{1,4}) en (?:chiffres? )?romains?$/))) {
    const v = +m[1];
    if (v >= 1 && v <= 3999) return { outil: "romains", texte: `${v} = **${romain(v)}**` };
  }
  if (
    (m = brut.match(
      /^(?:(?:[Qq]ue vaut|[Cc]onvertis|[Cc]ombien vaut|[Qq]ue veut dire|[Cc]ombien fait|[Cc]ombien font|[Tt]raduis)\s+(?:le nombre\s+)?)?([MDCLXVI]{1,15})(?: en chiffres? arabes?| en nombre| en chiffres)?\s*\??$/,
    ))
  ) {
    const v = deRomain(m[1]);
    if (v) return { outil: "romains", texte: `${m[1]} = **${v}**` };
  }
  // 8. Pourcentages d'évolution, hausses et remises
  if (
    (m = n.match(
      new RegExp(
        String.raw`\b(?:evolution|ecart|variation|augmentation|baisse|hausse)(?: en pourcentage| en %)? (?:entre|de) ${NB} (?:et|a) ${NB}`,
      ),
    ))
  ) {
    const a = num(m[1]),
      b = num(m[2]);
    if (a !== 0) {
      const p = ((b - a) / Math.abs(a)) * 100;
      return {
        outil: "pourcentages",
        texte: `De ${nfr(a)} à ${nfr(b)} : **${p >= 0 ? "+" : ""}${nfr(p, 2)} %**.`,
      };
    }
  }
  if (
    (m = n.match(
      new RegExp(
        String.raw`\b(augmentation|hausse|majoration|reduction|remise|baisse|rabais|reduc|promo(?:tion)?)(?: de)? ${NB}\s*% (?:sur|de|a) ${NB}`,
      ),
    ))
  ) {
    const up = /augment|hausse|major/.test(m[1]),
      p = num(m[2]),
      v = num(m[3]);
    const r = v * (1 + ((up ? 1 : -1) * p) / 100);
    return {
      outil: "pourcentages",
      texte: `${nfr(v, 2)} ${up ? "+" : "−"} ${nfr(p, 2)} % = **${nfr(r, 2)}** (${up ? "+" : "−"}${nfr((v * p) / 100, 2)}).`,
    };
  }
  // 9. Intérêts composés
  if (
    /\binterets? composes?\b|\bplacement\b|\bplace\b/.test(n) &&
    (m = n.match(
      new RegExp(
        String.raw`${NB}\s*(?:€|euros?)?\s*(?:a|au taux de|taux) ${NB}\s*%.*?(?:sur|pendant|durant) ${NB}\s*ans?`,
      ),
    ))
  ) {
    const c = num(m[1]),
      p = num(m[2]),
      a = num(m[3]);
    const f = c * Math.pow(1 + p / 100, a);
    return {
      outil: "finances",
      texte: `${nfr(c, 2)} € placés à ${nfr(p, 2)} % par an pendant ${nfr(a)} ans (intérêts composés) = **${nfr(f, 2)} €**, soit ${nfr(f - c, 2)} € d'intérêts.`,
    };
  }
  // 10. Géométrie simple
  if (
    (m = n.match(
      new RegExp(
        String.raw`\b(perimetre|aire|surface) d un rectangle (?:de )?${NB}\s*(?:m|cm)?\s*(?:par|x|sur|et) ${NB}`,
      ),
    ))
  ) {
    const a = num(m[2]),
      b = num(m[3]);
    return {
      outil: "geometrie",
      texte:
        m[1] === "perimetre"
          ? `Périmètre = 2 × (${nfr(a)} + ${nfr(b)}) = **${nfr(2 * (a + b))}**`
          : `Aire = ${nfr(a)} × ${nfr(b)} = **${nfr(a * b)}**`,
    };
  }
  if (
    (m = n.match(new RegExp(String.raw`\b(perimetre|circonference) d un cercle de (rayon|diametre) ${NB}`)))
  ) {
    const r = m[2] === "rayon" ? num(m[3]) : num(m[3]) / 2;
    return { outil: "geometrie", texte: `Périmètre = 2 × π × ${nfr(r)} = **${nfr(2 * Math.PI * r)}**` };
  }
  // 11. Texte
  if (
    (m = brut.match(
      /^inverse(?:r)?(?: le mot| la phrase| le texte| les lettres de|\s*:)\s*:?\s*[«"“]?(.+?)[»"”]?$/i,
    )) &&
    m[1].length <= 200
  )
    return { outil: "texte", texte: `« ${[...m[1]].reverse().join("")} »` };
  if (
    (m = brut.match(
      /^compte(?:r)? (?:les |le nombre de )?(?:caracteres|caractères|lettres)(?: de| dans)?\s*:?\s*([\s\S]+)$/i,
    ))
  ) {
    const t = m[1].trim().replace(/^[«"“]|[»"”]$/g, "");
    return {
      outil: "texte",
      texte: `**${[...t].length} caractères** (${[...t.replace(/\s/g, "")].length} sans les espaces, ${(t.match(/\S+/g) || []).length} mot${(t.match(/\S+/g) || []).length > 1 ? "s" : ""}).`,
    };
  }
  // 12. Conversions d'unités : « 10 pieds en mètres », « 72 °F en °C », « 100 m² en hectares »
  const nu = n
    .replace(/°\s*/g, "°")
    .replace(/\bmetres? carres?\b/g, "m2")
    .replace(/\bkilometres? carres?\b/g, "km2")
    .replace(/\bkm\/h\b/g, "km/h");
  if (
    (m = nu.match(
      new RegExp(
        String.raw`^(?:convertis(?:[- ]moi)?|convertir|combien (?:font|fait|vaut|valent))?\s*${NB}\s*([a-z°²/ ]+?)\s+(?:en|vers|to|=)\s+(?:en )?([a-z°²/ ]+?)$`,
      ),
    ))
  ) {
    const A = UNITES[m[2].trim()],
      B = UNITES[m[3].trim()],
      x = num(m[1]);
    if (A && B && A[0] === B[0]) {
      const r = A[0] === "t" ? deK(versK(x, A[1]), B[1]) : (x * A[1]) / B[1];
      const acc = (u) =>
        u
          .replace(/metre/g, "mètre")
          .replace(/annee/g, "année")
          .replace(/siecle/g, "siècle")
          .replace(/noeud/g, "nœud")
          .replace(/^m2$/, "m²")
          .replace(/^km2$/, "km²")
          .replace(/^cm2$/, "cm²");
      const ua = A[0] === "t" ? NOM_U[A[1]] : acc(m[2].trim()),
        ub = B[0] === "t" ? NOM_U[B[1]] : acc(m[3].trim());
      return { outil: "conversion", texte: `${nfr(x)} ${ua} = **${nfr(r)} ${ub}**` };
    }
  }
  // « combien de secondes dans une journée », « combien de semaines dans une année »
  if (
    (m = n.match(
      /^combien (?:de|d) (secondes?|minutes?|heures?|jours?|semaines?|mois) (?:dans|en|par) (?:une?|1) (minute|heure|jour|journee|semaine|mois|annee|an|siecle)$/,
    ))
  ) {
    const S = {
      seconde: 1,
      minute: 60,
      heure: 3600,
      jour: 86400,
      journee: 86400,
      semaine: 604800,
      mois: 2629800,
      annee: 31557600,
      an: 31557600,
      siecle: 3155760000,
    };
    const u1 = m[1] === "mois" ? "mois" : m[1].replace(/s$/, ""),
      u2 = { journee: "jour", an: "annee" }[m[2]] || m[2];
    const a = S[u1],
      b = S[u2];
    if (a && b && b > a) {
      const exact = {
        "jour/annee": "365 (366 les années bissextiles)",
        "semaine/annee": "52 (52,14 en moyenne)",
        "jour/mois": "28 à 31 (30,44 en moyenne)",
        "semaine/mois": "4,35 en moyenne",
        "mois/annee": "12",
      }[u1 + "/" + u2];
      const fem =
        ["minute", "heure", "jour", "semaine", "annee"].includes(u2) && u2 !== "jour" ? "une" : "un";
      const nom =
        { annee: "année", siecle: "siècle", jour: m[2] === "journee" ? "journée" : "jour" }[u2] || u2;
      return {
        outil: "conversion",
        texte: `Il y a **${exact || nfr(b / a, 2)} ${m[1]}** dans ${m[2] === "journee" ? "une" : fem} ${nom}.`,
      };
    }
  }
  return null;
}

// ---------- Classe sacoche ----------

// ---------- Helpers purs sacoche étendue v22 (testables seuls) ----------
export function factorielle(n) {
  const x = Math.floor(Number(n));
  if (!isFinite(x) || x < 0 || x > 170) return null;
  let r = 1;
  for (let i = 2; i <= x; i++) r *= i;
  return r;
}

export function pgcd(a, b) {
  let x = Math.abs(Math.floor(Number(a))),
    y = Math.abs(Math.floor(Number(b)));
  if (!isFinite(x) || !isFinite(y)) return null;
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

export function ppcm(a, b) {
  const g = pgcd(a, b);
  if (!g) return null;
  return Math.abs(Number(a) * Number(b)) / g;
}

export function moyenneListe(arr) {
  if (!arr.length) return null;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

export function medianeListe(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function parseDateFr(s = "") {
  const t = String(s).trim();
  let m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = t.match(
    /(\d{1,2})\s+(janvier|fevrier|février|mars|avril|mai|juin|juillet|aout|août|septembre|octobre|novembre|decembre|décembre)\s+(\d{4})/i,
  );
  if (m) {
    const mois = {
      janvier: 0,
      fevrier: 1,
      février: 1,
      mars: 2,
      avril: 3,
      mai: 4,
      juin: 5,
      juillet: 6,
      aout: 7,
      août: 7,
      septembre: 8,
      octobre: 9,
      novembre: 10,
      decembre: 11,
      décembre: 11,
    };
    return new Date(Number(m[3]), mois[m[2].toLowerCase()] || 0, Number(m[1]));
  }
  return null;
}

export function formaterDateFr(d) {
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function slugifier(s = "") {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function sansAccents(s = "") {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function estPalindrome(s = "") {
  const t = sansAccents(String(s || "").toLowerCase()).replace(/[^a-z0-9]/g, "");
  return t.length > 1 && t === t.split("").reverse().join("");
}

export function hexVersRgb(hex = "") {
  const h = String(hex || "")
    .trim()
    .replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

export function rgbVersHex(r, g, b) {
  const c = (v) => {
    const x = Math.max(0, Math.min(255, Math.round(Number(v))));
    return x.toString(16).padStart(2, "0");
  };
  if ([r, g, b].some((v) => !isFinite(Number(v)))) return null;
  return "#" + c(r) + c(g) + c(b);
}

export function couleurComplementaire(hex = "") {
  const rgb = hexVersRgb(hex);
  if (!rgb) return null;
  return rgbVersHex(255 - rgb.r, 255 - rgb.g, 255 - rgb.b);
}

export function genererUUID() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function base64Encode(s = "") {
  try {
    if (typeof Buffer !== "undefined") return Buffer.from(String(s), "utf-8").toString("base64");
    return btoa(unescape(encodeURIComponent(String(s))));
  } catch {
    return null;
  }
}

export function base64Decode(s = "") {
  try {
    const t = String(s).trim();
    if (!/^[A-Za-z0-9+/=\\s]+$/.test(t)) return null;
    if (typeof Buffer !== "undefined") return Buffer.from(t, "base64").toString("utf-8");
    return decodeURIComponent(escape(atob(t)));
  } catch {
    return null;
  }
}
