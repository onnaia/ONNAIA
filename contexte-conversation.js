// contexte-conversation.js — La « peau » : prépare le minimum utile à envoyer à l'IA (souvenirs
// pertinents, charge de la demande).
import { normTxt } from "./utilitaires-texte.js";

// ---------- 3. PEAU — minimum nécessaire ----------
export function memoirePertinente(question, memoires = []) {
  const mots = new Set(
    normTxt(question)
      .split(" ")
      .filter((w) => w.length >= 4),
  );
  let best = null,
    bestScore = 0;
  for (const m of memoires) {
    const mt = normTxt(m.texte || m.t || "");
    const score = [...mots].filter((w) => mt.includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (bestScore === 0) return [];
  return [best];
}

export function construireCharge({ question, fichier, memoires = [] }) {
  // Jamais toute la mémoire. Jamais le fichier entier sans limite.
  return {
    question: String(question || ""),
    fichierExtrait: fichier?.text ? String(fichier.text).slice(0, 7500) : null, // 7 500 caractères au plus (les longs documents et vidéos sont déjà condensés sur l’appareil)
    fichierNom: fichier?.name || null,
    memoire: memoirePertinente(question, memoires).map((m) => m.texte || m.t),
  };
}
