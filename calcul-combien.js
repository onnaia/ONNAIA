// calcul-combien.js — Les demandes en « combien » : calcul, prix, question de fait ou problème ;
// fautes courantes, nombres écrits en lettres.
import { enleverPrefixeSituationNorm } from "./comprendre.js";
import { extraireCalcul, nfr } from "./outils-locaux.js";
import { normTxt } from "./utilitaires-texte.js";

// ---------- FIX v1.6 COMBIEN : distinguer calcul / prix / factuel / problème ----------
// "Combien font 2x2" = calcul pur (local, 4)
// "Combien coûte 2 poules à 2€" = calcul prix (local, 2x2=4€)
// "Combien coûte une poule" = factuel prix (externe, ne pas inventer)
// "Combien une poule peut pondre d'oeuf" = factuel biologie (externe)
// "Combien pèse une poule" = factuel poids (externe)
// "Si une poule pond 2 oeufs par jour, combien avec 3 poules en une semaine" = problème (local, 2x3x7=42)
// Formulations : un/1, hein/euh/bah, peu/peut, fois/plus, 2x2 / 2 fois 2
const MOTS_NOMBRES = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  vingt: 20,
  trente: 30,
};

export function distanceLevenshteinCombien(a, b) {
  const la = a.length,
    lb = b.length;
  if (Math.abs(la - lb) > 2) return 99;
  const dp = Array.from({ length: la + 1 }, (_, i) => [i]);
  for (let j = 1; j <= lb; j++) dp[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[la][lb];
}

export function corrigerFautesCombien(s) {
  const cles = [
    "combien",
    "coute",
    "coutent",
    "pese",
    "pesent",
    "pondre",
    "pond",
    "avec",
    "semaine",
    "semaines",
    "jours",
    "jour",
    "oeufs",
    "oeuf",
    "poules",
    "poule",
    "euros",
    "euro",
    "quatre",
    "trois",
    "deux",
    "cinq",
    "sept",
    "six",
    "huit",
    "neuf",
    "dix",
    "fois",
    "plus",
    "moins",
  ];
  return String(s || "")
    .split(" ")
    .map((tok) => {
      if (!tok) return tok;
      if (/[0-9*€\/+-]/.test(tok)) return tok;
      if (cles.includes(tok)) return tok;
      let best = null,
        bestD = 99;
      for (const c of cles) {
        const d = distanceLevenshteinCombien(tok, c);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      const seuil = tok.length >= 7 ? 2 : 1;
      if (best && bestD <= seuil) return best;
      return tok;
    })
    .join(" ");
}

export function nettoyerFillersCombien(texte) {
  let s = normTxt(String(texte || ""));
  s = s.replace(/œ/g, "oe").replace(/æ/g, "ae");
  // hein / euh / bah / genre / quoi / tu vois / en fait = bruit oral, on l'enlève pour comprendre, on ne l'enlève pas de la phrase de l'utilisateur
  s = s.replace(/\b(hein|euh|bah|genre|quoi|tu vois|en fait|stp|svp|s il te plait|s il vous plait)\b/g, " ");
  // peu pondre = faute pour peut pondre (l'utilisateur l'a écrit comme ça)
  s = s.replace(/\bpeu pondre\b/g, "peut pondre").replace(/\bpeu pond\b/g, "peut pond");
  s = s.replace(/\s+/g, " ").trim();
  s = corrigerFautesCombien(s);
  return s;
}

export function motsNombresEnChiffres(s) {
  // D'abord les durées : "une semaine" = 7 jours, "un mois" = 30 jours, sinon "une" deviendrait 1 et on perdrait le 7
  let t = String(s || "");
  t = t.replace(/([0-9])x([a-z])/g, "$1 x $2").replace(/([a-z])x([0-9])/g, "$1 x $2");
  t = t.replace(/fois/g, " fois ");
  t = t.replace(/\s+/g, " ").trim();
  t = t.replace(/(\d+)\s*semaines?/g, (m, n) => String(parseInt(n, 10) * 7) + " jours");
  t = t.replace(/(\d+)\s*mois/g, (m, n) => String(parseInt(n, 10) * 30) + " jours");
  t = t
    .replace(/\bune semaine\b/g, "7 jours")
    .replace(/\bun mois\b/g, "30 jours")
    .replace(/\bune journee\b/g, "1 jour")
    .replace(/\bune annee\b/g, "365 jours");
  // Ensuite les nombres en lettres -> chiffres
  for (const [mot, val] of Object.entries(MOTS_NOMBRES)) {
    t = t.replace(new RegExp("\\b" + mot + "\\b", "g"), String(val));
  }
  // Opérations en lettres -> symboles
  t = t
    .replace(/\bplus\b/g, "+")
    .replace(/\bmoins\b/g, "-")
    .replace(/\bfois\b/g, "*")
    .replace(/\bmultiplie par\b/g, "*")
    .replace(/\bdivise par\b/g, "/");
  return t;
}

export function analyserCombien(texte) {
  let s = nettoyerFillersCombien(texte);
  if (!/\bcombien\b/.test(s)) return null;

  // On garde une version avec nombres en chiffres pour calculer
  let calc = motsNombresEnChiffres(s);
  // FIX v1.6 % : "Combien font 91 % de 150 ?" = calcul, pas factuel
  // FIX v2.0 % : "78 % dde 20", "61 % e 20", "90 % e 180" = "de" avec fautes. On tolère "dee/dde/ed/e/d".
  let mPct = calc.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:de|dee|dde|ed|e|d)\s+(\d+(?:[.,]\d+)?)/);
  if (mPct) {
    const a = parseFloat(String(mPct[1]).replace(",", "."));
    const b = parseFloat(String(mPct[2]).replace(",", "."));
    const res = Math.round((a / 100) * b * 10000) / 10000;
    return {
      type: "calcul_pur",
      resultat: res,
      expression: `${a} % de ${b}`,
      explication: `${a} % de ${b} = ${res}.`,
    };
  }
  // --- 1. Problème à plusieurs étapes : poules / oeufs / par jour / semaine ---
  // Ex : "si 1 poule pond 2 oeufs par jour combien j ai d oeufs avec 3 poules en 7 jours" -> 2 * 3 * 7 = 42
  // On cherche : pond X oeufs par jour + avec Y poules + en Z jours
  let mProb = calc.match(
    /pond\s+(\d+(?:[.,]\d+)?)\s*(?:oeufs?|oeuf).*?par jour.*?avec\s+(\d+(?:[.,]\d+)?)\s*poules?.*?en\s+(\d+(?:[.,]\d+)?)\s*jours?/,
  );
  if (!mProb) {
    // Variante : "si j ai 3 poules qui pondent 2 oeufs par jour, combien d oeufs en 7 jours" -> même calcul
    const m2 = calc.match(
      /(\d+)\s*poules?.*?pond(?:ent)?\s+(\d+)\s*(?:oeufs?|oeuf).*?par jour.*?en\s+(\d+)\s*jours?/,
    );
    if (m2) mProb = [null, m2[2], m2[1], m2[3]];
  }
  if (!mProb) {
    // Variante : "pond X par semaine avec Y poules pendant Z semaines" -> X * Y * Z
    const m3 = calc.match(
      /pond\s+(\d+)\s*(?:oeufs?|oeuf).*?par semaine.*?avec\s+(\d+)\s*poules?.*?pendant\s+(\d+)\s*semaines?/,
    );
    if (m3) mProb = [null, m3[1], m3[2], m3[3]];
  }
  if (mProb) {
    const parJour = parseFloat(String(mProb[1]).replace(",", "."));
    const nbPoules = parseFloat(String(mProb[2]).replace(",", "."));
    const nbJours = parseFloat(String(mProb[3]).replace(",", "."));
    const res = Math.round(parJour * nbPoules * nbJours * 100) / 100;
    return {
      type: "calcul_probleme",
      resultat: res,
      expression: `${parJour} x ${nbPoules} x ${nbJours}`,
      explication: `${parJour} oeufs par jour x ${nbPoules} poules x ${nbJours} jours = ${res} oeufs.`,
    };
  }
  // --- 2. Calcul prix : "combien coute 2 poules a 2 euros" -> 2 * 2 = 4 euros ---
  // Il faut les DEUX nombres : quantité + prix unitaire avec "a" + euros/€
  let mPrix = calc.match(
    /combien\s+coute\w*\s+(\d+(?:[.,]\d+)?)\s*\w+\s+a\s+(\d+(?:[.,]\d+)?)\s*(?:euros?|€)/,
  );
  if (!mPrix) {
    // Variante sans "combien" au début : "2 poules a 2 euros, combien ca coute ?"
    mPrix = calc.match(/(\d+(?:[.,]\d+)?)\s*\w+\s+a\s+(\d+(?:[.,]\d+)?)\s*(?:euros?|€).*?combien/);
    if (mPrix) mPrix = [null, mPrix[1], mPrix[2]];
  }
  if (mPrix) {
    const q = parseFloat(String(mPrix[1]).replace(",", "."));
    const pu = parseFloat(String(mPrix[2]).replace(",", "."));
    const res = Math.round(q * pu * 100) / 100;
    return {
      type: "calcul_prix",
      resultat: res,
      expression: `${q} x ${pu}`,
      explication: `${q} x ${pu} € = ${res} €.`,
    };
  }
  // --- 3. Calcul pur : "combien font 2x2", "combien font 1 + 1", "combien ca fait 2 * 3" ---
  // On cherche une expression avec opérateur dans la phrase, après avoir converti un/une/plus/fois
  const exPur = /\b(combien|font|fait|ca fait|c est combien)\b/.test(calc) ? extraireCalcul(calc) : null;
  if (exPur) {
    const res = Math.round(exPur.valeur * 1e6) / 1e6;
    return {
      type: "calcul_pur",
      resultat: res,
      expression: exPur.expression,
      explication: `${exPur.expression} = **${nfr(exPur.valeur, 6)}**`,
    };
  }
  // --- 4. Factuels : pas de calcul possible, il faut aller chercher dehors ---
  // Prix d'une chose seule : "combien coute 1 poule" (sans "a 2€") -> factuel prix, ne pas inventer
  if (/\bcombien\s+coute\b/.test(s) && !/\ba\s+\d+\s*(?:euros?|€)/.test(calc)) {
    return { type: "factuel_prix", resultat: null, expression: "", explication: "" };
  }
  // Poids : "combien pese 1 poule" -> factuel poids
  if (/\bcombien\s+pese\b/.test(s) || /\bcombien\s+pesent\b/.test(s)) {
    return { type: "factuel_poids", resultat: null, expression: "", explication: "" };
  }
  // Biologie : "combien 1 poule peut pondre d oeuf" / "combien peut pondre" sans calcul complet -> factuel biologie
  if (/\bpeut pondre\b/.test(s) || /\bpondre\b/.test(s)) {
    // Si on a déjà traité le problème complet ci-dessus, ce qui reste est une question de biologie, pas un calcul
    return { type: "factuel_biologie", resultat: null, expression: "", explication: "" };
  }
  // Autre "combien" factuel (combien mesure, combien dure, combien coûte sans prix, etc.)
  return { type: "factuel_autre", resultat: null, expression: "", explication: "" };
}

export function estFactuel(texte) {
  const _nBrut = normTxt(texte);
  const n = enleverPrefixeSituationNorm(_nBrut) || _nBrut;
  // FIX v1.6 COMBIEN : analyserCombien tranche. Calcul -> pas factuel. Factuel prix/poids/biologie -> factuel.
  const _ac = analyserCombien(texte);
  if (_ac) {
    if (_ac.type.startsWith("calcul_")) return false;
    if (_ac.type.startsWith("factuel_")) return true;
  }
  // FIX v1.4 MATH : "Combien font 12*8 ?" c'est un calcul, pas une question factuelle à aller chercher dehors.
  if (/\b(combien (font|fait|ca fait)|calcule|calculer|c est combien|fais)\b[^\n]*\d/.test(n)) return false;
  if (/\d+\s*(?:[+\-*/x×÷^]|%\s*de)\s*\d+/.test(n)) return false;
  if (n.length < 6 || n.length > 220) return false;
  if (
    /^(qui|quand|ou|combien|quel|quelle|quels|quelles|qu est ce|c est quoi|en quelle annee|comment s appelle)\b/.test(
      n,
    )
  )
    return true;
  return /\b(gagnant|vainqueur|president|capitale|population|date de|ne le|inventeur|auteur|realisateur|champion|record|superficie|fonde)\b/.test(
    n,
  );
}
