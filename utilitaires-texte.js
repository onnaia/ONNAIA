// utilitaires-texte.js — Petits outils de texte du moteur : normalisation, phrases de politesse,
// parle-t-il de lui, normalisation de l'oral.

// ---------- util ----------
export function normTxt(s = "") {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cap(s = "") {
  s = String(s || "").trim();
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// 3.6.3 : PETITE PHRASE = politesse ou réaction courte (« merci », « ok merci », « salut », « ça va ? », « bonne nuit »…) :
// pas d'action, pas de consigne outils ni mémoire, un petit modèle suffit. Tous les mots doivent être des mots de politesse.
const MOTS_POLITESSE = new Set(
  "ok okay oki okk dac d daccord accord merci mercii beaucoup bcp bien infiniment super top cool parfait genial excellent nickel impeccable salut bonjour bonsoir coucou hello hey yo re ca va et toi vous bonne nuit journee soiree soir matin a plus tard bientot demain au revoir bye ciao oui non ouais yes c est bon tres vraiment encore onnaia ah oh bah ben bon alors tout le monde aussi moi".split(
    " ",
  ),
);

export function estPetitePhrase(texte = "") {
  const n = normTxt(texte)
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!n || n.length > 45) return false;
  const mots = n.split(" ");
  return mots.length <= 7 && mots.every((m) => MOTS_POLITESSE.has(m));
}

// 3.6.3 : l'utilisateur parle-t-il de LUI (prénom, ville, goûts…) ? Sinon, pas besoin de la consigne « mémoire ».
export function parleDeLui(texte = "") {
  const n = " " + normTxt(texte).replace(/[^a-z0-9 ]+/g, " ") + " ";
  return / (je|j|mon|ma|mes|moi|m appelle|me|nous|notre|nos) /.test(n) && !estPetitePhrase(texte);
}

// ---------- 9. OREILLES — normalisation orale simple ----------
export function normaliserOral(texte) {
  let s = String(texte || "").trim();
  s = s
    .replace(/^ouais\b/i, "Oui")
    .replace(/^nan\b/i, "Non")
    .replace(/\beuh\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}
