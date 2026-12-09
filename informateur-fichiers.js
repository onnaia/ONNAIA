// informateur-fichiers.js — Les « yeux » : décrit un fichier joint (type, taille, aperçu) pour que
// le moteur sache quoi en faire. Informe, ne décide jamais.

// ---------- 1. YEUX — onnaia-tools = informateur, jamais décideur ----------
export function informerFichier(fichier) {
  // fichier: {name, text, kind: 'text'|'image'}
  // FIX v1.3 (bug signalé) : on garde le nom ET le texte, sinon le fichier est perdu après.
  if (!fichier) return null;
  // COLONNE v1.9 : tolérant aux types invalides (name/text non-string) — la colonne signalera l'erreur, on ne crash pas ici.
  const _nom = typeof fichier.name === "string" ? fichier.name : String(fichier.name ?? "");
  const _texte =
    typeof (fichier.text ?? fichier.contenu) === "string"
      ? String(fichier.text ?? fichier.contenu ?? "")
      : String(fichier.text ?? fichier.contenu ?? "");
  if (fichier.kind === "image")
    return {
      type: "image",
      label: "une image",
      hintIntent: "general",
      actions: ["decrire", "lire_texte"],
      nom: _nom,
      name: _nom,
      texte: _texte,
      text: _texte,
    };
  const name = _nom;
  const ext = (String(name).split(".").pop() || "").toLowerCase();
  const t = typeof fichier.text === "string" ? fichier.text : String(fichier.text ?? "");
  const CODE_EXT = [
    "js",
    "mjs",
    "ts",
    "jsx",
    "tsx",
    "py",
    "java",
    "c",
    "cpp",
    "cs",
    "go",
    "rs",
    "php",
    "rb",
    "sh",
    "sql",
    "html",
    "css",
  ];
  const DATA_EXT = ["csv", "tsv", "json", "jsonl", "xlsx", "xls", "ods", "yml", "yaml", "xml"];
  if (
    CODE_EXT.includes(ext) ||
    (/\b(function|const|let|def|class|import|return)\b/.test(t) && /[{};]/.test(t))
  )
    return {
      type: "code",
      label: "du code " + ext,
      hintIntent: "code",
      actions: ["expliquer", "corriger"],
      nom: name,
      name: name,
      texte: t,
      text: t,
    };
  if (
    DATA_EXT.includes(ext) ||
    t
      .split("\n")
      .slice(0, 5)
      .filter((l) => (l.match(/[,;\t]/g) || []).length >= 2).length >= 3
  )
    return {
      type: "data",
      label: "un tableau de données",
      hintIntent: "long_context",
      actions: ["analyser", "resumer"],
      nom: name,
      name: name,
      texte: t,
      text: t,
    };
  const nEn = (t.match(/\b(the|and|of|to|is|are|with|for|that|this)\b/gi) || []).length;
  const nFr = (t.match(/\b(le|la|les|des|et|est|une|un|pour|que|dans|avec)\b/gi) || []).length;
  if (nEn > 12 && nEn > nFr * 1.5)
    return {
      type: "foreign",
      label: "un texte en anglais",
      hintIntent: "translation",
      actions: ["traduire", "resumer"],
      nom: name,
      name: name,
      texte: t,
      text: t,
    };
  if (t.length > 6000)
    return {
      type: "long",
      label: "un long texte",
      hintIntent: "long_context",
      actions: ["resumer", "extraire"],
      nom: name,
      name: name,
      texte: t,
      text: t,
    };
  return {
    type: "text",
    label: "un texte",
    hintIntent: "general",
    actions: ["resumer", "corriger", "reformuler"],
    nom: name,
    name: name,
    texte: t,
    text: t,
  };
}
