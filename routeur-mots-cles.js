// routeur-mots-cles.js — Premier routeur (v19) : lit la demande, corrige les fautes, repère les
// mots-clés, les négations et les contraintes, puis décide du type de demande (routeRequest).

// ---------- PARTIE 1 : ROUTEUR v19 ----------
export const INTENTS = ["code", "creative", "translation", "long_context", "math", "general"];

export const CORPUS = {
  creative: [
    "raconte moi une histoire",
    "invente une histoire drole ou triste",
    "ecris un poeme ou une chanson ou un scenario",
    "imagine un conte ou une fiction ou un personnage",
    "fais moi un petit recit creatif",
  ],
  code: [
    "ecris du code ou un script ou une fonction",
    "corrige un bug ou une erreur ou une route sur mon site ou mon appli",
    "aide moi a programmer en python javascript html css sql",
    "fais marcher ce truc sur mon site ou mon serveur",
    "configure ou deploye mon projet ou mon depot github",
  ],
  translation: [
    "traduis ce texte en anglais espagnol allemand italien arabe japonais",
    "traduit ca dans une autre langue",
    "comment on dit ca en anglais ou en francais",
    "fais pareil dans une autre langue",
    "version anglaise ou espagnole de ce texte",
  ],
  long_context: [
    "fais moi un resume de ce texte ou de cet article",
    "resume ce long pave ou ce document",
    "synthese des points cles ou tldr",
    "fais court et va a l essentiel sur ce texte",
    "tire les idees principales de ce passage",
  ],
  math: [
    "calcule ca ou fais ce calcul",
    "combien font ou quel est le resultat de ce calcul",
    "pourcentage ou fraction ou equation ou probabilite",
    "convertis ces unites ou ces montants",
    "resous ce probleme mathematique",
  ],
  general: [
    "explique moi comment ca marche simplement",
    "c est quoi et pourquoi ca fonctionne comme ca",
    "donne moi ton avis ou une reponse generale",
    "discute simplement avec moi",
    "reponds a ma question",
  ],
};

export const SERVICE_PROFILES = {
  code: "code_engineering_and_debugging",
  creative: "creative_writing_and_ideation",
  translation: "multilingual_translation",
  long_context: "long_context_synthesis",
  math: "quantitative_and_math",
  general: "general_assistant",
};

const ACCENT_MAP = {
  à: "a",
  â: "a",
  ä: "a",
  á: "a",
  ã: "a",
  å: "a",
  ç: "c",
  è: "e",
  é: "e",
  ê: "e",
  ë: "e",
  ì: "i",
  í: "i",
  î: "i",
  ï: "i",
  ñ: "n",
  ò: "o",
  ó: "o",
  ô: "o",
  ö: "o",
  õ: "o",
  ù: "u",
  ú: "u",
  û: "u",
  ü: "u",
  ý: "y",
  ÿ: "y",
  œ: "oe",
  æ: "ae",
};

const CREATIVE_T = [
  "histoire",
  "conte",
  "fable",
  "poeme",
  "fiction",
  "recit",
  "blague",
  "chanson",
  "scenario",
  "personnage",
  "haiku",
  "slogan",
];

const CODE_T = [
  "code",
  "coder",
  "script",
  "scripter",
  "bug",
  "debug",
  "fonction",
  "variable",
  "python",
  "javascript",
  "html",
  "css",
  "sql",
  "react",
  "json",
  "regex",
  "github",
  "bash",
  "serveur",
  "appli",
  "site",
  "depot",
  "branches",
  "git",
  "requete",
  "fetch",
  "trie",
  "shell",
  "route",
  "endpoint", // v2.6 : « corrige » retiré (un texte se corrige aussi) ; « corrige … script/code » reste reconnu plus bas
];

const LC_T = [
  "resume",
  "resumer",
  "synthese",
  "synthetise",
  "tldr",
  "pave",
  "essentiel",
  "points cles",
  "idees principales",
  "quelques mots",
  "lignes",
  "liges",
  "phrases",
  "fais court",
  "court",
  "en + court",
  "maintenant",
];

const MATH_T = [
  "calcule",
  "calcul",
  "calculer",
  "pourcentage",
  "pourcent",
  "equation",
  "moyenne",
  "fraction",
  "carre",
  "racine",
  "combien font",
  "estimation",
  "convertis",
];

const GEN_T = [
  "explique",
  "comment ca marche",
  "c est quoi",
  "pourquoi",
  "difference",
  "exemple",
  "principe",
  "avis",
  "conseil",
  "dis juste",
  "tableau",
  "liste",
];

const IDIOM_GENERAL_PATTERNS = [
  /\btoute une histoire\b/,
  /\bhistoire de fou\b/,
  /\bcode de la route\b/,
  /\bcode postal\b/,
  /\bcode barre\b/,
  /\bbug dans la tete\b/,
  /\btraduction literale\b/,
  /\ben resume\b/,
  /\bfait le calcul\b/,
];

const WORD_FIX_MAP = {
  frase: "phrase",
  frases: "phrases",
  paragrafe: "paragraphe",
  pargarfe: "paragraphe",
  artikle: "article",
  dokumant: "document",
  ligns: "lignes",
  liges: "lignes",
  fonktion: "fonction",
  fnction: "fonction",
  onction: "fonction",
  foction: "fonction",
  fnoction: "fonction",
  fuction: "fonction",
  focntion: "fonction",
  foncion: "fonction",
  fonciton: "fonction",
  fontion: "fonction",
  fonctoin: "fonction",
  ofnction: "fonction",
  cod: "code",
  cde: "code",
  coed: "code",
  scripy: "script",
  scrpt: "script",
  scpt: "script",
  sript: "script",
  scriipt: "script",
  scrit: "script",
  ereur: "erreur",
  boutton: "bouton",
  bouotn: "bouton",
  acceuil: "accueil",
  acciul: "accueil",
  pyton: "Python",
  python: "Python",
  javascript: "JavaScript",
  js: "JavaScript",
  histore: "histoire",
  histtoire: "histoire",
  histiore: "histoire",
  hist: "histoire",
  drl: "drôle",
  drole: "drôle",
  poee: "poème",
  poeme: "poème",
  pourkoi: "pourquoi",
  pq: "pourquoi",
  explik: "explique",
  explique: "explique",
  expllique: "explique",
  resum: "résume",
  resume: "résume",
  resumer: "résumer",
  tradui: "traduis",
  traduis: "traduis",
  traduit: "traduis",
  traduire: "traduire",
  calc: "calcule",
  calcule: "calcule",
  calculer: "calculer",
  converti: "convertis",
  convertis: "convertis",
  convetri: "convertis",
  combien: "combien",
  fon: "font",
  grs: "gros",
  gro: "gros",
  gross: "gros",
  grros: "gros",
  pave: "pavé",
  pava: "pavé",
  essantiel: "essentiel",
  mettres: "mètres",
  kilometres: "kilomètres",
  ang: "anglais",
  ngls: "anglais",
  angglias: "anglais",
  anggllais: "anglais",
  angllais: "anglais",
  angluaise: "anglaise",
  angulise: "anglaise",
  anglai: "anglais",
  esp: "espagnol",
  jp: "japonais",
  japonis: "japonais",
  japonai: "japonais",
  stp: "s'il te plaît",
  plz: "s'il te plaît",
  svp: "s'il vous plaît",
  cmt: "comment",
  cmment: "comment",
  pr: "pour",
  avc: "avec",
  txt: "texte",
  appli: "application",
  dev: "développeur",
  quoi: "quoi",
  koi: "quoi",
  pareille: "pareil",
  preil: "pareil",
  filtr: "filtrer",
  trier: "trier",
  liste: "liste",
  mer: "mer",
};

const INTENT_PREFIX = {
  code: "Écris ou corrige le code demandé : ",
  creative: "Rédige une création originale : ",
  translation: "Traduis fidèlement la demande suivante : ",
  long_context: "Résume et synthétise clairement : ",
  math: "Calcule et donne le résultat : ",
  general: "Explique clairement et simplement : ",
};

const BLOCKED_FUZZY_PAIRS = [
  new Set(["fonction", "fraction"]),
  new Set(["fonction", "fiction"]),
  new Set(["fraction", "fiction"]),
  // FIX v1.9 CODE TYPO : "fnction / onction / foction..." sont des fautes de "fonction", pas de "fiction". Sinon "ÉCRIS UNE FNCTION EN PYTHON" part en créatif.
  new Set(["fnction", "fiction"]),
  new Set(["onction", "fiction"]),
  new Set(["foction", "fiction"]),
  new Set(["fnoction", "fiction"]),
  new Set(["fuction", "fiction"]),
  new Set(["focntion", "fiction"]),
  new Set(["foncion", "fiction"]),
  new Set(["fonktion", "fiction"]),
  // FIX v1.5 RÉEL : "page" (web) n'est pas "pavé" (long texte), "phrase" (à inverser) n'est pas "phrases" (longueur)
  new Set(["page", "pave"]),
  new Set(["phrase", "phrases"]),
  new Set(["phrase", "phrase"]), // placeholder, ne bloque rien
  // FIX v2.0 COLLISIONS : "carte" (carte d'un pirate) n'est pas "carré" (maths), "raconet" (faute de raconte) n'est pas "racine" (maths), "ofnction" (faute de fonction) n'est pas "fiction" (créatif).
  new Set(["carte", "carre"]),
  new Set(["caarte", "carre"]),
  new Set(["raconet", "racine"]),
  new Set(["raconte", "racine"]),
  new Set(["ofnction", "fiction"]),
  new Set(["tradction", "fraction"]),
];

export const ROUTER_VERSION = "19.0";

export function stripAccentsStrict(str = "") {
  const lower = String(str ?? "").toLowerCase();
  const mapped = lower.replace(/[àâäáãåçèéêëìíîïñòóôöõùúûüýÿœæ]/g, (ch) => ACCENT_MAP[ch] || ch);
  return mapped.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function collapseDupLetters(str = "") {
  return str.replace(/([a-z0-9])\1+/g, "$1");
}

export function sanitizeHygiene(raw = "") {
  let s = raw === null || raw === undefined ? "" : String(raw);
  s = s.replace(/\u00a0/g, " ").replace(/\u200b/g, "");
  s = s.replace(/\b([\wÀ-ÿ]+)(?:\s+\1){3,}\b/gi, "$1 $1");
  s = s.replace(/([!?.,;~]){4,}/g, "$1$1$1");
  return s.replace(/[ \t]+/g, " ").trim();
}

export function separateInstructionAndPayload(raw = "") {
  const s = raw || "";
  if (s.includes("```")) {
    const parts = s.split("```");
    const beforeFence = (parts[0] || "").trim();
    const afterFence = (parts[parts.length - 1] || "").trim();
    const inst = [beforeFence, afterFence].filter(Boolean).join(" ").trim();
    return { instructionPart: inst, contextPayload: s, hasSeparatedPayload: true };
  }

  const words = s.match(/[\wÀ-ÿ]+/g) || [];
  if (words.length >= 65 || s.length >= 420) {
    const lines = s
      .split(/\r?\n/)
      .map((ln) => ln.trim())
      .filter(Boolean);
    if (lines.length >= 2 && lines[lines.length - 1].split(/\s+/).length <= 12) {
      return {
        instructionPart: lines[lines.length - 1],
        contextPayload: lines.slice(0, -1).join("\n"),
        hasSeparatedPayload: true,
      };
    }
    return { instructionPart: "", contextPayload: s, hasSeparatedPayload: true };
  }

  return { instructionPart: s, contextPayload: "", hasSeparatedPayload: false };
}

export function analyzeMessageShape(raw = "") {
  const s = raw || "";
  const hasCodeBlock =
    s.includes("```") ||
    /\b(?:def |function |const |let |var |class |import |console\.log|SELECT |INSERT |UPDATE |DELETE |<div|<html|<script)\b/.test(
      s,
    );
  const hasErrorTrace =
    /\b(?:Traceback|TypeError|ReferenceError|SyntaxError|ValueError|Exception|Error:|404|500|npm ERR!|segfault)\b/i.test(
      s,
    );
  const hasUrl = /https?:\/\/\S+|www\.\S+/i.test(s);
  const wordCount = (s.match(/[\wÀ-ÿ]+/g) || []).length;

  return {
    hasCodeBlock: Boolean(hasCodeBlock),
    hasErrorTrace: Boolean(hasErrorTrace),
    hasUrl: Boolean(hasUrl),
    isLongPaste: wordCount >= 65 || s.length >= 420,
    wordCount,
  };
}

export function detectInputKind(rawClean = "", shape = {}) {
  const stripped = rawClean.trim();
  if (!stripped) return "empty_or_noise";
  if (shape.hasCodeBlock || shape.hasErrorTrace) return "code_or_log";
  if (/^(?:https?:\/\/\S+|www\.\S+)$/i.test(stripped)) return "url_or_data";
  if (!/[A-Za-zÀ-ÿ]{2,}/.test(stripped)) return "empty_or_noise";
  return "text";
}

export function extractEntities(rawClean = "", normText = "") {
  const stackMatches =
    normText.match(
      /\b(?:python|javascript|js|typescript|ts|html|css|sql|react|bash|shell|json|regex|git|github|node|rust|go|c\+\+|java)\b/g,
    ) || [];
  const stacks = [...new Set(stackMatches)].sort();

  const langMap = {
    english: "anglais",
    spanish: "espagnol",
    french: "francais",
    german: "allemand",
    italian: "italien",
    japanese: "japonais",
    arabic: "arabe",
  };
  const langMatches =
    normText.match(
      /\b(?:anglais|espagnol|allemand|italien|arabe|japonais|portugais|russe|chinois|coreen|suedois|neerlandais|francais|english|spanish|french|german|italian|japanese|arabic)\b/g,
    ) || [];
  const languages = [...new Set(langMatches.map((l) => langMap[l] || l))].sort();

  const values = rawClean.match(/\b\d+(?:[.,]\d+)?\s*(?:%|euros?|€|km|m|cm|mm|kg|g|ms|s|px)\b/gi) || [];
  const files = rawClean.match(/\b[A-Za-z0-9_]+\.(?:json|js|py|html|css|sql|md|txt)\b/g) || [];
  const urls = rawClean.match(/https?:\/\/\S+|www\.\S+/gi) || [];

  return { stacks, languages, values, files, urls };
}

// FIX v2.0 NEGATIONS : nettoyer les fillers et les fautes courantes avant de détecter les négations.
// "Pas euh de résumé", "pass de résumé", "Ps d'histoire", "Pas ed code", "Pas dd'histoire" doivent être vus comme "pas de résumé / pas d'histoire / pas de code".
export function nettoyerPourNegation(n = "") {
  let s = String(n || "").toLowerCase();
  // Enlever les fillers qui cassent les patterns : "pas euh de", "ne euh me resume pas", "pas genre d'histoire"
  s = s.replace(/\b(euh|ehu|bah|genre|wsh|alors|en fait)\b/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  // "pass" / "ps" / "pa" / "ppas" + "de/du/d'" -> "pas" (fautes de "pas" dans "pas d'histoire / pas de code")
  s = s
    .replace(/\bpass\b/g, "pas")
    .replace(/\bps\b/g, "pas")
    .replace(/\bppas\b/g, "pas")
    .replace(/\bpa\b(?=\s+(de|du|d\s|d\'))/g, "pas");
  // "racontee" (double e) -> "raconte" pour "ne me raconte pas d'histoire"
  s = s.replace(/\bracontee\b/g, "raconte");
  // "dd'histoire" / "d'histoire" avec double d : "pas dd'histoire" -> "pas d'histoire"
  s = s.replace(/\bdd\s*['’]?\s*/g, "d'").replace(/\bd\s+['’]\s*/g, "d'");
  // "ed" -> "de" dans "pas ed code / pas ed resume" (faute de frappe)
  s = s.replace(/\bpas\s+ed\s+/g, "pas de ");
  // "n" seul pour "ne" : "n me resume pas" -> "ne me resume pas"
  s = s.replace(/(^|\s)n\s+me\s+resume/g, "$1ne me resume");
  return s;
}

export function extractNegativeConstraints(normText = "") {
  const forbidden = [];
  const normNettoye = nettoyerPourNegation(normText);
  // FIX v1.4 PIEGES : "pas DU code", "pas UNE traduction", "traduis PAS", "ne me résume PAS", "ne traduis PAS"
  const noCode =
    /\b(?:pas (de|du|des|une|un|la|le|les)|veux pas (de|du|une)|ne veux pas (de|du)|sans|evite|oublie|no|surtout pas)\s+(?:le\s+|la\s+|les\s+|du\s+|de\s+)?(?:code|coder|script|fonction|python|javascript|html|css|sql)\b/.test(
      normNettoye,
    ) ||
    /\b(?:code|coder|script)\b\s+pas\b/.test(normNettoye) ||
    /\bne\b[^\n]{0,30}\b(?:code|coder)\b[^\n]{0,20}\bpas\b/.test(normNettoye) ||
    /\bfais pas\b[^\n]*\bcode\b/.test(normNettoye);
  if (noCode) forbidden.push("no_code");
  const noSummary =
    /\b(?:pas (de|du|une|un)|veux pas (de|du)|sans|ne)\s+(?:le\s+|la\s+)?(?:resume|resumer|synthese)\b/.test(
      normNettoye,
    ) ||
    /\b(?:resume|resumer)\b\s+pas\b/.test(normNettoye) ||
    /\bne\b[^\n]{0,30}\b(?:resume|resumer)\b[^\n]{0,20}\bpas\b/.test(normNettoye);
  if (noSummary) forbidden.push("no_summary");
  const noTrans =
    /\b(?:pas (de|du|une|un)|veux pas (de|du)|sans)\s+(?:la\s+)?(?:traduction|traduis|traduire)\b/.test(
      normNettoye,
    ) ||
    /\b(?:traduis|traduit|traduire)\b\s+pas\b/.test(normNettoye) ||
    /\bne\b[^\n]{0,30}\b(?:traduis|traduit|traduire)\b[^\n]{0,20}\bpas\b/.test(normNettoye);
  if (noTrans) forbidden.push("no_translation");
  if (/\b(?:pas de calcul|sans calcul|pas de maths|pas de math)\b/.test(normNettoye))
    forbidden.push("no_math");
  if (
    /\b(?:calcule|calculer)\b\s+pas\b/.test(normNettoye) ||
    /\bne\b[^\n]{0,30}\b(?:calcule|calculer)\b[^\n]{0,20}\bpas\b/.test(normNettoye)
  )
    forbidden.push("no_math");
  // FIX v2.0 : "pas d'histoire / ne me raconte pas d'histoire / sans histoire" = no_creative. C'est la négation qui manquait.
  const noCreative =
    /\bp+as\s+(?:d['’]?\s*|de\s+|du\s+)?histoire\b/.test(normNettoye) ||
    /\bne\b[^\n]{0,40}\b(?:raconte|raconter)\b[^\n]{0,30}\bpas\b[^\n]{0,30}\bhistoire\b/.test(normNettoye) ||
    /\bsans\s+histoire\b/.test(normNettoye) ||
    /\bpas\s+(?:de\s+|d['’]?)\s*(?:conte|blague|poeme|fiction|recit)\b/.test(normNettoye);
  if (noCreative) forbidden.push("no_creative");
  return forbidden;
}

export function extractConstraints(normText = "") {
  let fmt = null;
  if (/\bjson\b/.test(normText)) fmt = "json";
  else if (/\b(?:tableau|table)\b/.test(normText)) fmt = "table";
  else if (/\b(?:liste|puces|bullets)\b/.test(normText)) fmt = "bullet_list";

  let lengthHint = null;
  const mLines = normText.match(/\b(\d+)\s*(?:lignes|liges|phrases|mots|points|lines|words)\b/);
  if (mLines) lengthHint = `${mLines[1]}_units`;
  else if (/\b(?:court|bref|tldr|essentiel|quelques mots|short|brief)\b/.test(normText)) lengthHint = "short";
  else if (/\b(?:detail+e?s?|complet|tout|detailed|step by step)\b/.test(normText)) lengthHint = "detailed";

  if (normText.includes("histoire") && /\bhistoire courte\b/.test(normText) && lengthHint === "short") {
    lengthHint = null;
  }

  let tone = null;
  if (/\b(?:debutant|facile|simplement|simple)\b/.test(normText)) tone = "simple";
  else if (/\b(?:sans blabla|direct)\b/.test(normText)) tone = "direct";

  const langMap = {
    english: "anglais",
    spanish: "espagnol",
    french: "francais",
    german: "allemand",
    italian: "italien",
    japanese: "japonais",
    arabic: "arabe",
  };
  const mLang = normText.match(
    /\b(?:anglais|espagnol|allemand|italien|arabe|japonais|portugais|russe|chinois|coreen|suedois|neerlandais|francais|english|spanish|french|german|italian|japanese|arabic)\b/,
  );
  const targetLanguage = mLang ? langMap[mLang[0]] || mLang[0] : null;

  return { format: fmt, length: lengthHint, tone, targetLanguage };
}

export function expandAbbr(str = "") {
  const abbrMap = [
    [/\b(?:trad|trd|trauction|tradui|translate)\b/g, "traduis"],
    [/\b(?:res|rsm|resue|reume|resme|reusm|resum|summarize|summary)\b/g, "resume"],
    [/\b(?:calc|clc|clcl|calculate)\b/g, "calcule"],
    [/\b(?:scrpt|scpt|sript|scriipt|scrit|scriptt|scripy)\b/g, "script"],
    [/\b(?:pyton|pythonn)\b/g, "python"],
    [/\b(?:fct|fonktion)\b/g, "fonction"],
    [/\bbjr\b|\bbonjuor\b/g, "bonjour"],
    [/\btxt\b|\bst\b|\bfrase\b|\bparagrafe\b/g, "texte"],
    [/\b(?:hist|hst|histore|histtoire|story)\b/g, "histoire"],
    [/\bshort\b/g, "court"],
    [/\bdrl\b|\bdrole\b/g, "drole"],
    [/\b(?:poee|poeme|poem)\b/g, "poeme"],
    [/\b(?:explik|exp|explique|expllique|pourkoi|explain)\b/g, "explique"],
    [/\b(?:ang|ngls|english)\b/g, "anglais"],
    [/\b(?:esp|spanish)\b/g, "espagnol"],
    [/\bstp\b|\bplz\b|\bsvp\b/g, "s il te plait"],
    [/\bcmt\b|\bcmment\b/g, "comment"],
    [/\bpq\b/g, "pourquoi"],
    [/\bappli\b/g, "application"],
  ];
  let s = str;
  for (const [pat, rep] of abbrMap) {
    s = s.replace(pat, rep);
  }
  return s.replace(/\s+/g, " ").trim();
}

export function normalizeText(raw = "") {
  let s = stripAccentsStrict(sanitizeHygiene(raw));
  s = s.replace(/[’'`´;:,!?()[\]]+/g, " ");
  s = s.replace(/[-_]+/g, " ");
  s = collapseDupLetters(s);
  s = s.replace(/\b(?:euh|bah|ben|hein|quoi|genre|du coup|en fait|en gros)\b/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return expandAbbr(s);
}

const NORM_CORPUS = Object.fromEntries(
  Object.entries(CORPUS).map(([k, arr]) => [k, arr.map((p) => normalizeText(p))]),
);

function levenshteinWithin(a, b, maxAllowed) {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxAllowed) return false;

  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const curr = [i];
    let minRow = curr[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr.push(val);
      if (val < minRow) minRow = val;
    }
    if (minRow > maxAllowed) return false;
    prev = curr;
  }
  return prev[lb] <= maxAllowed;
}

function isPairBlocked(tok, target) {
  return BLOCKED_FUZZY_PAIRS.some((pair) => pair.has(tok) && pair.has(target));
}

export function fuzzyMatch(normText = "", targets = []) {
  const tokens = normText.split(" ").filter(Boolean);
  for (const t of targets) {
    if (t.length <= 3) {
      if (new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(normText)) {
        return true;
      }
    } else {
      if (normText.includes(t)) return true;
      const maxD = t.length >= 6 ? 2 : 1;
      for (const tok of tokens) {
        if (isPairBlocked(tok, t)) continue;
        if (tok.length >= 4 && Math.abs(tok.length - t.length) <= maxD && levenshteinWithin(tok, t, maxD)) {
          return true;
        }
      }
    }
  }
  return false;
}

function getTokensAndBigrams(s) {
  const words = new Set(s.split(" ").filter((w) => w.length > 1));
  const compact = s.replace(/ /g, "");
  const bigrams = new Set();
  for (let i = 0; i < compact.length - 1; i++) {
    bigrams.add(compact.slice(i, i + 2));
  }
  return { words, bigrams };
}

function setJaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 0;
  let inter = 0;
  for (const item of a) {
    if (b.has(item)) inter++;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function lexicalSimilarity(normText = "", anchorNorm = "") {
  const g1 = getTokensAndBigrams(normText);
  const g2 = getTokensAndBigrams(anchorNorm);
  return setJaccard(g1.words, g2.words) * 0.65 + setJaccard(g1.bigrams, g2.bigrams) * 0.35;
}

function capitalizeFirstAlpha(str = "") {
  const chars = [...str];
  for (let i = 0; i < chars.length; i++) {
    if (/[A-Za-zÀ-ÿ]/.test(chars[i])) {
      chars[i] = chars[i].toUpperCase();
      break;
    }
  }
  return chars.join("");
}

// v19: "fonctionne / fonctionne comme ca / c est quoi la fonction de X" = question generale, pas du code.
// On detecte l'usage explicatif AVANT le fuzzy, sinon "fonction" declenche code a tort.
function isFonctionExplicative(norm) {
  // FIX v1.8 : norm est déjà "collapseDupLetters" -> "fonctionne" devient "fonctione", "comment" devient "coment". Il faut matcher les deux.
  return (
    /\bfonction(e|ent|ait|ement|ne|nent)\b/.test(norm) ||
    /\bcom+ent\b.*\bfonction/.test(norm) ||
    /\bc est quoi\b.*\bfonction/.test(norm) ||
    /\bquoi\b.*\bfonction/.test(norm) ||
    /\bpourquoi\b.*\bfonction/.test(norm) ||
    /\bfonction\b.*\b(c est quoi|comment|pourquoi|marche|fonctionne)\b/.test(norm) ||
    /\b(la|le|sa|ce|cette)\s+fonction\s+de\b/.test(norm) ||
    /\brole\b.*\bfonction\b|\bfonction\b.*\brole\b/.test(norm)
  );
}

// v19: intention explicite en tete (apres bruit de politesse) doit gagner contre un parasite colle APRES.
const LEAD_NOISE = String.raw`(?:s il te plait|s il vous plait|euh|bah|hello|salut|merci|du coup|en fait|genre|wsh|mdr|frero|please|vite|stp|svp)\b\s*`;

function leadingIntent(norm) {
  const m = norm.match(
    new RegExp(
      `^\\s*(?:${LEAD_NOISE})*(traduis|traduit|traduire|traduction|comment on dit|resume|resumer|synthese|tldr|calcule|calculer|convertis|resous|combien|raconte|invente|imagine|ecris|corrige|aide|programme|explique|fais une chanson|fais un poeme|fais une histoire)\\b`,
    ),
  );
  if (!m) return null;
  const w = m[1];
  if (/traduis|traduit|traduire|traduction|comment on dit/.test(w)) return "translation";
  if (/resume|resumer|synthese|tldr/.test(w)) return "long_context";
  if (/calcule|calculer|convertis|resous|combien/.test(w)) return "math";
  if (/raconte|invente|imagine|chanson|poeme|histoire/.test(w)) return "creative";
  // v2.6 : « écris », « corrige », « aide » valent pour un mail, un poème ou un texte autant que pour du code :
  // ils ne décident plus seuls (les vrais signaux de code — python, fonction, script… — le font). « programme » reste du code.
  if (/programme/.test(w)) return "code";
  if (/ecris|corrige|aide/.test(w)) return null;
  if (/explique/.test(w)) return "general";
  return null;
}

export function routeRequest(rawText = "", sessionState = null) {
  const state = sessionState || {
    last_text: "",
    last_norm: "",
    active_stack: null,
    active_language: null,
    cache: {},
    cache_version: ROUTER_VERSION,
  };
  if (state.cache_version !== ROUTER_VERSION) {
    state.cache = {};
    state.cache_version = ROUTER_VERSION;
  }
  if (!state.cache) state.cache = {};

  const hygienicRaw = sanitizeHygiene(rawText);
  const shape = analyzeMessageShape(hygienicRaw);
  const inputKind = detectInputKind(hygienicRaw, shape);

  const routingSource =
    inputKind === "url_or_data"
      ? ""
      : separateInstructionAndPayload(hygienicRaw).instructionPart || hygienicRaw;
  const normCurr = normalizeText(routingSource);

  const isRepeat = Boolean(state.last_norm && state.last_norm === normCurr);
  const cacheKey = `${ROUTER_VERSION}|${normCurr}|${state.active_stack || ""}|${state.active_language || ""}`;
  if (Object.prototype.hasOwnProperty.call(state.cache, cacheKey) && !isRepeat) {
    return { ...state.cache[cacheKey], fromCache: true };
  }

  const entities = extractEntities(routingSource, normCurr);
  const constraints = extractConstraints(normCurr);
  const negativeConstraints = extractNegativeConstraints(normCurr);

  const scores = Object.fromEntries(INTENTS.map((k) => [k, 0.0]));
  const excluded = new Set();

  const lead = leadingIntent(normCurr);
  // v19: un bloc de code / pavé collé APRES l'instruction ne doit pas écraser l'intention de tête.
  // On ne le compte comme signal que s'il est en tête (vrai paste à classer) ou si l'intention de tête est elle-même code / long_context.
  const codeBlockIsParasite =
    (shape.hasCodeBlock || shape.hasErrorTrace) && lead && lead !== "code" && hygienicRaw.indexOf("```") > 30;
  const longPasteIsParasite = shape.isLongPaste && lead && lead !== "long_context";
  const fonctionExplicativeEarly = isFonctionExplicative(normCurr);
  if (fonctionExplicativeEarly) scores.general += 3.0;
  if (inputKind === "url_or_data") {
    scores.general += 5.0;
  } else if ((shape.hasCodeBlock || shape.hasErrorTrace) && !codeBlockIsParasite) {
    scores.code += 6.5;
    scores.general -= 2.0;
  } else if (codeBlockIsParasite) {
    scores.code -= 4.0; // annule le bonus parasite, ne punit pas l'intention de tête
  } else if (
    shape.isLongPaste &&
    !longPasteIsParasite &&
    !/\b(?:code|script|fonction|bug|erreur|route)\b/.test(normCurr)
  ) {
    scores.long_context += 4.5;
  } else if (longPasteIsParasite) {
    scores.long_context -= 4.5; // le pavé collé après ne doit pas tirer vers résumé
  }
  if (lead) scores[lead] += 2.5; // petit bonus de tête, l'intention explicite gagne les égalités

  const actionProbe = normCurr.replace(/\ben resume\b|\bfait le calcul\b/g, " ");
  const hasExplicitAction =
    /\b(?:raconte|invente|ecris|imagine|corrige|aide|programme|traduis|traduire|resume|resumer|synthetise|calcule|calculer|convertis|resous|explique)\b/.test(
      actionProbe,
    );
  const isIdiomGeneral = !hasExplicitAction && IDIOM_GENERAL_PATTERNS.some((p) => p.test(normCurr));
  if (isIdiomGeneral) {
    scores.general += 12.0;
    for (const it of ["code", "creative", "translation", "long_context", "math"]) {
      scores[it] -= 9.0;
    }
  }

  if (negativeConstraints.includes("no_code")) {
    excluded.add("code");
    scores.code -= 10.5;
  }
  if (negativeConstraints.includes("no_translation")) {
    excluded.add("translation");
    scores.translation -= 10.5;
  }
  if (negativeConstraints.includes("no_math")) {
    excluded.add("math");
    scores.math -= 10.5;
  }

  const fonctionExplicative = fonctionExplicativeEarly;
  // v19: on retire "fonction/fonctionne/..." du probe code quand c'est une question d'explication
  const fuzzyProbeText = normCurr
    .replace(/\b(?:truc|peut|etre|ou|pas)\b/g, " ")
    .replace(/\b(?:fonction\w*|fonctionnement)\b/g, (m) => (fonctionExplicative ? " " : m))
    .replace(/\bfonction\b/g, (m) => (fonctionExplicative ? " " : m));
  const hasCre = fuzzyMatch(fuzzyProbeText, CREATIVE_T);
  const hasCode =
    inputKind !== "url_or_data" &&
    // v2.6 : fautes tolérées seulement pour les mots longs (« pyton », « fonctoin ») ; un mot court doit être exact,
    // sinon « vite » devenait « site », « mode » → « code », « patron » → « python » (un mail à son patron classé en code).
    (fuzzyMatch(
      fuzzyProbeText,
      CODE_T.filter((t) => t.length >= 7),
    ) ||
      new RegExp("\\b(?:" + CODE_T.filter((t) => t.length < 7).join("|") + ")s?\\b").test(fuzzyProbeText) ||
      /\bcorrige\b.*\b(?:route|endpoint|script|code|fonction)\b/.test(normCurr));
  const hasTrans =
    !negativeConstraints.includes("no_translation") &&
    fuzzyMatch(fuzzyProbeText, ["traduis", "traduit", "traduire", "traduction", "comment on dit"]);

  const leadsWithLc = /^\s*(?:resume|resumer|synthese|tldr)\b/.test(normCurr);
  const hasLc =
    (!negativeConstraints.includes("no_summary") || leadsWithLc) &&
    (fuzzyMatch(fuzzyProbeText, LC_T) ||
      /\b(?:\d+\s*(?:lignes|liges|phrases|points|lines)|quelques\s+mots)\b/.test(normCurr));

  const hasExplicitMath = /\bcalcule\b.*\b\d+\s*%|\bcalcule\b.*\b\d+\b|\b\d+\s*%/.test(normCurr);
  const hasMath =
    !negativeConstraints.includes("no_math") &&
    (fuzzyMatch(fuzzyProbeText, MATH_T) ||
      /\b\d+\s*%|\d+\s*(?:[\+\-\*\/x×÷]|pourcent)\s*\d+|combien|convertis\b/.test(normCurr));

  const hasGen =
    fuzzyMatch(fuzzyProbeText, GEN_T) ||
    /\b(?:explique|exemple|principe|difference|dis juste|quoi|gros|tableau|liste)\b/.test(normCurr);

  if (hasLc && !isIdiomGeneral) {
    scores.long_context += leadsWithLc ? 10.5 : 6.2;
    if (leadsWithLc && constraints.targetLanguage) {
      scores.translation = Math.min(scores.translation, 3.5);
    }
    scores.creative -= 3.5;
    scores.code -= 3.5;
  }

  if (
    hasTrans &&
    !excluded.has("translation") &&
    !isIdiomGeneral &&
    !(leadsWithLc && constraints.targetLanguage)
  ) {
    const leadsWithTrans = /^\s*(?:traduis|traduit|traduire|traduction)\b/.test(normCurr);
    scores.translation += leadsWithTrans ? 6.2 : 4.5;
    scores.creative -= 2.8;
    scores.code -= 2.8;
  }

  if (
    hasCre &&
    !excluded.has("creative") &&
    !isIdiomGeneral &&
    !(leadsWithLc && !/\b(?:histoire|conte|poeme|fiction)\b/.test(normCurr))
  ) {
    scores.creative += 6.5;
    scores.math -= 3.0;
    if (hasCode) scores.code -= 2.8;
  }

  if (hasCode && !excluded.has("code") && !isIdiomGeneral) {
    const hasFuncKw = /\bfonction\b|\bscript\b|\bcode\b/.test(normCurr);
    scores.code += hasFuncKw ? 8.5 : 5.5;
    if (hasFuncKw) scores.math -= 4.5;
    scores.general -= 1.8;
  }

  if (hasMath && !excluded.has("math") && !isIdiomGeneral) {
    scores.math += hasExplicitMath ? 7.0 : 5.2;
  }

  if (hasGen && !isIdiomGeneral && !hasCode && !hasExplicitMath && !leadsWithLc) {
    scores.general += 4.8;
  }
  // v2.6 : rédiger ou corriger un TEXTE (mail, lettre, message, orthographe…) n'est pas du code, même si la phrase
  // ressemble un peu aux exemples « corrige … sur mon site » : la conversation générale (IA les plus fortes) s'en charge.
  const hasRedac =
    /\b(?:redige|rediger|redigez|ecris|ecrire|mail|mails|e mail|courriel|lettre|message|sms|texte|article|discours|post|cv|biographie|orthographe|fautes?|grammaire|reformule|paraphrase|invitation|remerciement|excuses?)\b/.test(
      normCurr,
    );
  if (hasRedac && !hasCode && !hasCre && !hasTrans) scores.general += 4.6;

  for (const intent of INTENTS) {
    let bestSim = 0;
    for (const anc of NORM_CORPUS[intent]) {
      const sim = lexicalSimilarity(normCurr, anc);
      if (sim > bestSim) bestSim = sim;
    }
    scores[intent] += bestSim * 1.6;
  }

  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  let chosen = ranked[0][0];
  // FIX v1.5 RÉEL : si aucun signal fort (tous les scores < 1), c'est du bruit lexical. "Merci beaucoup" ne doit pas devenir maths.
  if (ranked[0][1] < 0.15) chosen = "general";
  if (inputKind === "empty_or_noise") {
    chosen = "general";
  }

  const protectedTokens = [];
  const workRaw = hygienicRaw.replace(
    /(?:https?:\/\/\S+|\b\d+(?:[.,]\d+)?\s*(?:%|euros?|€|km|m|cm|mm|kg|g|ms|s|px)\b|\b[A-Za-z0-9_]+\.(?:json|js|py|html|css|sql|md|txt)\b|\/[A-Za-z0-9_./-]+|--[A-Za-z0-9_-]+|\b[a-z]+[A-Z][A-Za-z0-9]*\b)/g,
    (match) => {
      const idx = protectedTokens.length;
      protectedTokens.push(match);
      return `__PROT${idx}__`;
    },
  );

  let s = workRaw.replace(/\s+/g, " ").trim();
  const fixedTokens = s.split(" ").map((tok) => {
    if (tok.startsWith("__PROT")) return tok;
    const m = tok.match(/^([^\wÀ-ÿ]*)(.*?)([^\wÀ-ÿ]*)$/);
    const lead = m ? m[1] : "";
    let core = m ? m[2] : tok;
    const trail = m ? m[3] : "";
    const low = collapseDupLetters(stripAccentsStrict(core));
    if (Object.prototype.hasOwnProperty.call(WORD_FIX_MAP, low)) {
      core = WORD_FIX_MAP[low];
    }
    return `${lead}${core}${trail}`;
  });
  s = fixedTokens.join(" ").replace(/\s+/g, " ").trim();

  const wordsOnly = s.match(/[\wÀ-ÿ]+/g) || [];
  if (wordsOnly.length === 0 || inputKind === "empty_or_noise") {
    s = "Précise ta demande.";
  } else if (wordsOnly.length > 22) {
    const wCond = s.split(" ");
    s = `${INTENT_PREFIX[chosen]}${wCond.slice(0, 24).join(" ")}…`;
  }

  if (s) {
    s = capitalizeFirstAlpha(s);
    if (!/[.!?…]$/.test(s)) {
      s += ".";
    }
  }

  protectedTokens.forEach((origTok, idx) => {
    s = s.replace(`__PROT${idx}__`, origTok);
  });

  s = s.replace(/([.!?…])[.!?]+$/, "$1");
  const protPreserved = protectedTokens.every((pt) => s.includes(pt));
  const ok = Boolean(s) && /[A-Za-zÀ-ÿ]/.test(s) && /[.!?…]$/.test(s) && protPreserved;

  state.last_text = hygienicRaw;
  state.last_norm = normCurr;

  const result = {
    intent: chosen,
    serviceProfile: SERVICE_PROFILES[chosen],
    reconstructedPrompt: s,
    fromCache: false,
    ok,
  };
  state.cache[cacheKey] = { ...result };
  return result;
}
