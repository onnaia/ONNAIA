// decision-locale.js — L'« estomac » : décide si la demande peut être traitée sans IA (0 crédit),
// garde-fou de sens, petit cache de réponses.
import { analyserCombien, distanceLevenshteinCombien } from "./calcul-combien.js";
import { enleverPrefixeSituationNorm } from "./comprendre.js";
import { normTxt } from "./utilitaires-texte.js";

// ---------- 7. ESTOMAC — 0 crédit d'abord ----------
export function nettoyerPourLocal(n) {
  // FIX v1.8 GENERAL : "Merci beaucopu ??", "Bonjour Onnaïa, comment ça va ? please", "Qui es-tu ?" avec espace avant "?" doivent rester locaux.
  let s = String(n || "").trim();
  // Enlever les fillers de fin en boucle : please, stp, svp, merci, euh, bah, genre, alors, hein
  for (let k = 0; k < 4; k++) {
    const avant = s;
    s = s.replace(/\s+(please|stp|svp|merci|euh|bah|genre|alors|hein|quoi)\s*[!.?]*$/, "").trim();
    if (s === avant) break;
  }
  // Enlever la ponctuation finale en bloc : "??", "!!", "?!", "..."
  s = s.replace(/[!.?\s]+$/, "").trim();
  // Corriger "beaucoup" avec fautes : beaucopu, beaucuop, beaucou, beacoup -> beaucoup (Levenshtein <=2)
  s = s
    .split(" ")
    .map((w) => {
      if (w.length >= 6 && w.startsWith("beau")) {
        const d = distanceLevenshteinCombien(w, "beaucoup");
        if (d <= 2) return "beaucoup";
      }
      if (w === "beaucopu" || w === "beaucuop" || w === "beaucoup") return "beaucoup";
      return w;
    })
    .join(" ");
  return s;
}

// GARDE-FOU DE SENS (v1.9) : une phrase qui demande plus qu'un résultat brut (pourquoi, explique, une 2e question,
// une situation, une consigne…) n'est jamais traitée par une réponse toute faite. Le calcul exact éventuel est
// transmis à l'IA comme donnée fiable, et l'IA répond à la vraie question.
export function demandeComplexe(texte) {
  const n = normTxt(texte || "");
  if (!n) return false;
  // Les salutations restent de simples salutations (« bonjour, comment ça va ? »)
  if (
    /^(?:(?:bonjour|salut|coucou|bonsoir|hello|hey)\s*(?:onnaia)?\s*,?\s*)?(?:comment (?:ca va|vas tu|tu vas|allez vous)|ca va)(?: onnaia)?(?: et toi)?[ ?!.]*$/.test(
      n,
    )
  )
    return false;
  if (n.split(/\s+/).length > 16) return true;
  if (
    /\b(pourquoi|comment|explique|expliquer|explication|detaille|detailler|justifie|demontre|prouve|montre[- ]moi comment|dis[- ]moi si|vraiment|en fraction|en lettres|compare|comparer|difference|avantage|inconvenient|conseil|conseille|aide[- ]moi|que faire|quoi faire|retrouver|oublie|perdu|si je|si j |si on|j arrive|arrive a quelle|atterri|ferme|ouvre|se leve|se couche|depart|trajet|vol|rendez[- ]vous|reunion|quoi|a quoi|sert|servir|signifie|veut dire|utile)\b/.test(
      n,
    )
  )
    return true;
  if (/[,;]\s*(et|puis|mais|ensuite|donc|alors)\b/.test(n) || /\?\s*\S.*\?/.test(String(texte || "")))
    return true;
  // Une virgule suivie d'une vraie phrase (« 18 % de 553, c'est une bonne remise pour une télé ? ») : il y a une autre question.
  if (/,\s+[a-z]+(?:\s+\S+){2,}/.test(n)) return true;
  // « Le pile ou face est-il… ? », « est-ce que c'est… » : une question d'avis, pas un calcul (sauf « quelle heure est-il »).
  if (
    /\b(est|sont)[- ](il|elle|ils|elles|ce)\b/.test(n) &&
    !/^(quelle heure est[- ]il|il est quelle heure)\b/.test(n) &&
    !/^(quel jour|quelle date)\b/.test(n)
  )
    return true;
  return false;
}

export function estSimpleLocal(texte) {
  const _nBrut2 = normTxt(texte);
  const _nSans2 = enleverPrefixeSituationNorm(_nBrut2) || _nBrut2;
  const n = _nSans2;
  const nl = nettoyerPourLocal(_nSans2);
  if (/^(bonjour|salut|hello|coucou|bonsoir|hey|cc)( onnaia)?[!.?]*$/.test(n)) return true;
  if (/^(bonjour|salut|hello|coucou|bonsoir|hey|cc)( onnaia)?$/.test(nl)) return true;
  // FIX v2.0 : "Bonjour Onnaïa, cmoment ca va ?" (faute sur comment, 5 mots) = local. On vérifie "bonjour/salut" + "ca va" sans limite de mots.
  if (
    /^(bonjour|salut|coucou|hello|bonsoir)\b/.test(n) &&
    /\bca\s+va\b/.test(n) &&
    !/\b(code|traduis|resume|calcule|raconte|histoire|en\s+(anglais|espagnol))\b/.test(n)
  )
    return true;
  // FIX v2.0 SALUTATIONS MULTI-FILLERS : "EN euh FAIT COUCOU", "alrs Bonjour Onnaïa", "EN FAT MERCI", "genrre salut", "wshh Salut", "EU MERCI" = local.
  // On enlève TOUS les fillers (même avec fautes : alrs->alors, enn->en, fat->fait, genrre->genre, wshh->wsh, eu->euh) puis on vérifie s'il ne reste qu'une salutation.
  {
    const fillersBase = [
      "euh",
      "bah",
      "genre",
      "alors",
      "en",
      "fait",
      "wsh",
      "stp",
      "svp",
      "please",
      "hein",
      "quoi",
    ];
    let toks = String(n || "")
      .replace(/[!.?,]/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    // Enlever les fillers en tête, même avec faute (Levenshtein <=2) ou "en fait" coupé en deux ("en euh fait")
    let idx = 0;
    while (idx < toks.length) {
      const w = toks[idx];
      const estFiller =
        fillersBase.some((f) => distanceLevenshteinCombien(w, f) <= 1 && w.length >= 2) ||
        [
          "alrs",
          "enn",
          "fat",
          "genrre",
          "wshh",
          "gnre",
          "genree",
          "gennre",
          "eu",
          "en",
          "fait",
          "aolrs",
        ].includes(w);
      if (estFiller) {
        idx++;
        continue;
      }
      break;
    }
    const rest = toks.slice(idx);
    if (rest.length >= 1 && rest.length <= 3) {
      const saluts2 = ["bonjour", "salut", "coucou", "merci", "bonsoir", "hello", "hey", "cc"];
      const d0 = saluts2.map((w) => distanceLevenshteinCombien(rest[0], w));
      if (Math.min(...d0) <= 2 && rest[0].length >= 3) {
        if (rest.length === 1) return true;
        if (
          rest.length === 2 &&
          (distanceLevenshteinCombien(rest[1], "onnaia") <= 2 ||
            distanceLevenshteinCombien(rest[1], "beaucoup") <= 2 ||
            distanceLevenshteinCombien(rest[1], "merci") <= 1)
        )
          return true;
        if (rest.length === 2 && rest[0] === "bonjour" && distanceLevenshteinCombien(rest[1], "onnaia") <= 2)
          return true;
        // "Bonjour stp mrci" : "bonjour" + filler "stp" déjà enlevé + "mrci" (merci avec faute) -> local
        if (rest[0] === "bonjour" && rest.some((w) => distanceLevenshteinCombien(w, "merci") <= 1))
          return true;
        if (rest.includes("ca") && rest.some((w) => distanceLevenshteinCombien(w, "va") <= 1)) return true;
      }
      // "Qui es-tu" avec fautes : "qui e-tu", "qui es-tuu", "qui se-tu", "quui es-tu", "uQi es-tu" -> local
      if (
        rest.length >= 2 &&
        distanceLevenshteinCombien(rest[0], "qui") <= 1 &&
        /e-?tu|es-?tu|se-?tu/.test(rest.slice(1).join(" "))
      )
        return true;
      if (
        rest.length >= 1 &&
        distanceLevenshteinCombien(rest[0], "qui") <= 1 &&
        rest.join(" ").includes("tu")
      )
        return true;
    }
    // "Bonjour Onnaïa, comment ca vva" : "vva" faute pour "va" -> local si "ca" + "vva" présent
    if (
      /^(bonjour|salut|coucou)\b/.test(n) &&
      /\bca\s+v+\w*\b/.test(n) &&
      !/\b(code|traduis|resume|calcule|raconte|histoire)\b/.test(n)
    )
      return true;
  }
  if (/^(bonjour|salut|coucou|hello|bonsoir)\b/.test(nl) && /\bca\s+va\b/.test(nl)) return true;
  // FIX v2.0 SALUTATIONS FLOUES : "Saluut / Bonjur / Meri / Bonjoour / Sault / Salt / Slut / Cucou" = local, pas externe. Distance <=2 du mot attendu.
  // On nettoie d'abord les fillers de tête/queue ("en fait", "wsh", "stp", "svp", "please") pour "en fait Merci beaucoup / wsh Salut stp".
  {
    let sF = String(n || "").trim();
    for (let k = 0; k < 4; k++) {
      const av = sF;
      sF = sF.replace(/^(en fait|wsh|bah|genre|alors|euh)\s+/, "").trim();
      sF = sF.replace(/\s+(stp|svp|please|stp merci|svp merci|please merci)\s*[!.?]*$/, "").trim();
      if (sF === av) break;
    }
    sF = sF.replace(/[!.?\s]+$/, "").trim();
    const motsF = sF.split(/\s+/).filter(Boolean);
    if (motsF.length >= 1 && motsF.length <= 3) {
      const saluts = ["bonjour", "salut", "coucou", "merci", "bonsoir", "hello", "hey", "cc"];
      const d0 = saluts.map((w) => distanceLevenshteinCombien(motsF[0], w));
      const estSalut = Math.min(...d0) <= 2 && motsF[0].length >= 3;
      if (estSalut) {
        if (motsF.length === 1) return true;
        // "Salut Onnaïa" avec faute sur Onnaïa : "Salut eNxus / Salut Nexuus / Salut Nexu" -> local
        if (motsF.length === 2 && distanceLevenshteinCombien(motsF[1], "onnaia") <= 2) return true;
        if (
          motsF.length === 2 &&
          (motsF[1] === "beaucoup" || distanceLevenshteinCombien(motsF[1], "beaucoup") <= 2)
        )
          return true;
        // "Bonjour Onnaïa, comment ca va" avec faute sur "comment" : on vérifie "ca va" présent, pas "comment" exact
        if (motsF.includes("ca") && motsF.includes("va")) return true;
        if (motsF.length === 2 && motsF[0] === "merci" && motsF[1] === "beaucoup") return true;
      }
      // "Qui es-tu ?" avec fautes : "Quui es-tu / Qui es-tuu / Qui ees-tu / Qui es-ut" -> local
      if (sF.startsWith("qui") && /qui\s+es/.test(sF)) return true;
      if (distanceLevenshteinCombien(motsF[0], "qui") <= 1 && motsF.length >= 2 && /es/.test(motsF[1] || ""))
        return true;
    }
    // "Merci beaucoup" avec "euh" au milieu et faute sur "beaucoup" : "Merci euh beeaucoup" -> local
    if (/^merci\b/.test(sF)) {
      const sansEuh = sF
        .replace(/\beuh\b/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (
        /^merci$/.test(sansEuh) ||
        /^merci\s+beaucoup$/.test(sansEuh) ||
        (sansEuh.split(" ").length === 2 &&
          distanceLevenshteinCombien(sansEuh.split(" ")[1], "beaucoup") <= 2)
      )
        return true;
    }
  }
  // FIX v1.5 : "Bonjour Onnaïa, comment ça va ?" = local, pas externe
  if (
    /^(bonjour|salut|coucou|hello|bonsoir)( onnaia)?,?\s+(comment ca va|ca va|comment vas tu|tu vas bien|quoi de neuf)\s*[!.?]*$/.test(
      n,
    )
  )
    return true;
  // FIX v1.8 : "Bonjour Onnaïa, comment ça va ? please" -> nettoyé, donc local
  if (
    /^(bonjour|salut|coucou|hello|bonsoir)( onnaia)?,?\s+(comment ca va|ca va|comment vas tu|tu vas bien|quoi de neuf)$/.test(
      nl,
    )
  )
    return true;
  if (/^(merci|merci beaucoup|thanks)( onnaia)?[!.]*$/.test(n)) return true;
  // FIX v1.8 : merci avec faute / ponctuation / filler, nettoyé
  if (/^(merci|merci beaucoup|thanks)( onnaia)?$/.test(nl)) return true;
  if (/^merci beaucoup$/.test(nl)) return true;
  if (/^merci$/.test(nl)) return true;
  if (/^(merci beaucoup)\b/.test(n) && !/\b(code|traduis|resume|calcule|raconte)\b/.test(n)) return true;
  if (/^(qui es[- ]tu|tu es[- ]qui|presente[- ]toi)\??$/.test(n)) return true;
  // FIX v1.8 : "Qui es-tu ?" avec espace avant "?" -> nettoyé, donc local
  if (/^(qui es[- ]tu|tu es[- ]qui|presente[- ]toi)$/.test(nl)) return true;
  if (/^[\d\s+\-*/().,^%x×÷]+$/.test(n) && /\d/.test(n) && /[+\-*/^x×÷]/.test(n)) return true;
  if (/^(\d+(?:[.,]\d+)?)\s*%\s*de\s+(\d+(?:[.,]\d+)?)\??$/.test(n)) return true;
  // FIX v1.6 COMBIEN : calcul -> local, factuel -> pas local
  const _ac2 = analyserCombien(texte);
  if (_ac2 && _ac2.type.startsWith("calcul_")) return true;
  if (_ac2 && _ac2.type.startsWith("factuel_")) return false;
  // FIX v1.4 MATH : "Calcule 12*8", "Combien font 12*8 ?", "C'est combien 45+55 ?" = local, pas externe
  if (/\b(calcule|calculer|combien (font|fait|ca fait)|c est combien|fais|fait)\b[^\n]*\d/.test(n))
    return true;
  if (/\d+\s*(?:[+\-*/x×÷^]|%\s*de)\s*\d+/.test(n) && /\b(calcule|combien|fais|fait|c est combien)\b/.test(n))
    return true;
  if (
    /^(quelle heure est il|il est quelle heure|quel jour sommes nous|on est quel jour|quelle est la date)(?: aujourd hui| maintenant)?[ ?!.]*$/.test(
      n,
    )
  )
    return true;
  if (/^(pile ou face|lance une piece|lance un de)[ ?!.]*$/.test(n)) return true;
  return false;
}

export function deciderChemin({ intent, texte, fichier, estFactuel: fact }) {
  if (fichier) return "outils_fichier";
  // FIX v1.4 MATH : un calcul passe AVANT le factuel, sinon "Combien font 12*8 ?" part chercher dehors et tombe en panne.
  if (intent === "math") return "local";
  if (estSimpleLocal(texte)) return "local";
  if (fact) return "outils_recherche_puis_externe";
  return "externe_fonctionnalite";
}

export class CacheSimple {
  constructor(max = 100) {
    this.map = new Map();
    this.max = max;
  }
  key(texte) {
    return normTxt(texte);
  }
  get(texte) {
    return this.map.get(this.key(texte)) || null;
  }
  set(texte, val) {
    const k = this.key(texte);
    if (this.map.size >= this.max) {
      const first = this.map.keys().next().value;
      this.map.delete(first);
    }
    this.map.set(k, val);
  }
}
