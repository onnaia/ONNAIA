// comprendre.js — Le « cerveau » : comprend la demande (routeur par mots-clés d'abord, sens en
// aide, contexte de la conversation) et choisit la fonction à utiliser.
import { analyserCombien, distanceLevenshteinCombien } from "./calcul-combien.js";
import { ROUTER_VERSION, extractNegativeConstraints, routeRequest } from "./routeur-mots-cles.js";
import { normTxt } from "./utilitaires-texte.js";

// ---------- 2. CERVEAU — v19 d'abord, sémantique en aide, contexte ----------
export function indiceSemantique(texte) {
  // Aide seulement. Ne décide jamais seul.
  const t = normTxt(texte);
  const h = { code: 0, creative: 0, translation: 0, long_context: 0, math: 0, general: 0 };
  if (/\b(raconte|histoire|conte|poeme|fiction|invente|imagine)\b/.test(t)) h.creative += 0.6;
  if (/\b(traduis|comment on dit|en anglais|en espagnol)\b/.test(t)) h.translation += 0.6;
  if (/\b(resume|synthese|points cles|tldr)\b/.test(t)) h.long_context += 0.6;
  if (/\b(calcule|combien|pourcent|equation|convertis)\b/.test(t)) h.math += 0.6;
  if (/\b(histoire|conte|fiction)\b/.test(t) && /\b(codeur|programmeur|developpeur)\b/.test(t)) {
    h.creative += 0.4;
    h.code -= 0.5;
  }
  if (/\b(pas de code|veux pas de code|sans code)\b/.test(t)) h.code -= 0.8;
  return h;
}

// Session routeur persistante — FIX v1.3 : avant on recréait session à chaque appel, le cache ne servait à rien.
const SESSION_ROUTER_PERSISTANTE = {
  last_text: "",
  last_norm: "",
  active_stack: null,
  active_language: null,
  cache: {},
  cache_version: ROUTER_VERSION,
};

// ---------- FIX v1.7 JE SUIS EN COURS : couper le préfixe, compter le document, pas la phrase ----------
// "je suis en cours, imagine..." -> le préfixe c'est du contexte, pas du contenu. On l'enlève avant de router.
// Compter les caractères : on compte le DOCUMENT (collé ou fichier), jamais la phrase entière.
// - Collé : "Résume : [texte]" -> on compte ce qui est après ":"
// - Fichier : "Résume ce fichier" + fichier -> on ne compte pas la phrase (35 car), on regarde le fichier + le verbe
export function enleverPrefixeSituationNorm(n) {
  let s = String(n || "").trim();
  // Enlever les fillers de tête : "euh je suis en cours, ..." -> "je suis en cours, ..."
  for (let k = 0; k < 6; k++) {
    const avant = s;
    // FIX v2.0 : virgule autorisée après le préfixe ("pour mon dm, Merci" / "j ai besoin vite, Bonjour"), et "en fait" / "wsh" en tête.
    s = s
      .replace(
        /^(euh|bah|genre|alors|bon|voila|en fait|wsh|pour euh le taf|pour le taf|pour mon dm|pour mon devoir|j ai besoin vite|j ai besoin|euh euh)\s*[, ]\s*/,
        "",
      )
      .trim();
    if (s === avant) break;
  }
  // Situation : "je suis en cours / au taf / au travail / en reunion / en classe / en cour"
  const prefixes = [
    "je suis en cours",
    "je suis au taf",
    "je suis au travail",
    "je suis en reunion",
    "je suis en classe",
    "je suis en cour",
    "pour mon dm",
    "pour mon devoir",
    "pour le taf",
    "j ai besoin vite",
    "j ai besoin",
  ];
  for (const p of prefixes) {
    if (s.startsWith(p)) {
      // Si virgule ou point proche (< 50 car), on coupe jusqu'au séparateur. Sinon on enlève juste la phrase "je suis en cours" + 1 espace.
      const idxVirgule = s.indexOf(",");
      const idxPoint = s.indexOf(".");
      let idxSep = -1;
      if (idxVirgule !== -1 && idxVirgule < 50) idxSep = idxVirgule;
      else if (idxPoint !== -1 && idxPoint < 50) idxSep = idxPoint;
      if (idxSep !== -1) {
        s = s.slice(idxSep + 1).trim();
      } else {
        s = s.slice(p.length).trim();
      }
      break;
    }
  }
  return s;
}

export function detecterDocumentColle(texteOriginal, texteSansPrefixeNorm) {
  const orig = String(texteOriginal || "");
  const n = String(texteSansPrefixeNorm || "");
  // 1. Après saut de ligne : "Résume :\n[long texte]"
  if (orig.includes("\n")) {
    const parties = orig.split("\n");
    const apres = parties.slice(1).join(" ").trim();
    if (apres.length > 20) return { present: true, longueur: apres.length, texte: apres };
  }
  // 2. Après ":" : "Résume ce texte : [texte]"
  const idxDeux = n.indexOf(":");
  if (idxDeux !== -1) {
    const apres = n.slice(idxDeux + 1).trim();
    if (apres.length > 20) return { present: true, longueur: apres.length, texte: apres };
  }
  // 3. Entre guillemets : 'Résume "Le chat dort."'
  const mGuil = n.match(/["«](.{20,})["»]/);
  if (mGuil) return { present: true, longueur: mGuil[1].length, texte: mGuil[1] };
  // 4. Après "voici le texte / voici" : "Voici le texte : ..."
  const mVoici = n.match(/voici(?: le texte)?\s*:?\s*(.{20,})/);
  if (mVoici) return { present: true, longueur: mVoici[1].length, texte: mVoici[1] };
  return { present: false, longueur: 0, texte: "" };
}

export function analyserLongV17(texte, fichier, texteSansPrefixeNorm) {
  const n = String(texteSansPrefixeNorm || "");
  // FIX v2.0 : "Ne euh me resume pas" (filler euh) et "N me resume pas" (N pour Ne) = négation, pas un résumé.
  const nSansFiller = n
    .replace(/\b(euh|bah|genre)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const negationResume =
    /ne\s+(me\s+)?resume\s+pas/.test(nSansFiller) ||
    /\bn\s+me\s+resume\s+pas/.test(nSansFiller) ||
    /ne\s+me\s+resume\s+pas/.test(nSansFiller) ||
    /pas de resume/.test(n) ||
    /pas un (document|texte)/.test(n) ||
    /ce n est pas un (document|texte)/.test(n) ||
    /pas.*document.*resumer/.test(n);
  const aResume = /\b(resume|resumer|synthese|synthèse)\b/.test(n) && !negationResume;
  const aTraduis = /\b(traduis|traduire|traduction)\b/.test(n);
  const aCode =
    /\b(code|programme|programmer|script|fonction|python|javascript|regex|bug|debug|html|css|sql|react|json|github|bash|serveur|appli|site|depot|git|requete|fetch|trie|shell|corrige|route|endpoint|variable)\b/.test(
      n,
    );
  // --- FICHIER : on ne compte pas la phrase, on regarde verbe + fichier ---
  if (fichier) {
    const kind = fichier.kind || "";
    const nom = String(fichier.name || "").toLowerCase();
    const texteFichier = String(fichier.text || fichier.contenu || fichier.texte || "");
    const estImage = kind === "image" || /\.(png|jpg|jpeg|gif|webp|avif|bmp)$/.test(nom);
    if (estImage) return { intent: "general", source: "fichier-image" }; // image + "résume" = décrire, pas long_context
    if (aResume) return { intent: "long_context", source: "fichier-resume" };
    if (aTraduis) return { intent: "translation", source: "fichier-traduis" };
    if (aCode) return { intent: "code", source: "fichier-code" };
    // Fichier seul, sans verbe : on ne devine pas, on demande. On retourne general pour que le corps demande quoi faire.
    if (n.trim() === "" || n.trim() === "ce fichier" || n.trim() === "ce document")
      return { intent: "general", source: "fichier-sans-verbe" };
    return null; // autre verbe + fichier : laisser le routeur décider (ex : "imagine une histoire avec ce fichier" = créatif)
  }
  // --- PAS DE FICHIER : texte collé ---
  if (aResume) return { intent: "long_context", source: "resume-verbe" }; // "Résume ce long document..." = long, même sans document encore collé (l'intention c'est résumer)
  // Document collé long sans verbe "résume" : "Voici un texte [1000 car], qu'en penses-tu ?" = long
  const doc = detecterDocumentColle(texte, n);
  if (doc.present && doc.longueur > 300 && !aTraduis && !aCode)
    return { intent: "long_context", source: "document-colle-long" };
  return null;
}

export function comprendre(texte, historique = [], fichier = null) {
  const _n0 = normTxt(texte);
  // FIX v1.7 JE SUIS EN COURS : on route sur la phrase SANS le préfixe de situation, sinon "cours" pollue tout.
  const _nSans = enleverPrefixeSituationNorm(_n0);
  const _textePourRoute = _nSans ? _nSans : _n0;
  // Si la phrase c'était QUE le préfixe ("je suis en cours" tout seul), on ne devine pas, on demande.
  if (
    _n0 &&
    _nSans === "" &&
    /je suis (en cours|au taf|au travail|en reunion|en classe|en cour)/.test(_textePourRoute)
  ) {
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "situation-seule",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  }
  // FIX v1.7 FICHIER / COLLÉ : "résume ce fichier" + fichier = long, "résume : [texte]" = long, "traduis ce fichier" = traduction
  const _long = analyserLongV17(texte, fichier, _textePourRoute);
  if (_long) {
    return {
      intent: _long.intent,
      fonctionnalite: _long.intent,
      source: _long.source,
      semantique: indiceSemantique(texte),
      v19: _long.intent,
    };
  }
  // FIX v1.6 COMBIEN : avant le routeur, sinon "Combien coûte 2 poules à 2€" part en créatif et "Combien pèse une poule" part en maths.
  const _ac0 = analyserCombien(texte);
  if (_ac0) {
    if (_ac0.type.startsWith("calcul_"))
      return {
        intent: "math",
        fonctionnalite: "math",
        source: "combien-" + _ac0.type,
        semantique: indiceSemantique(texte),
        v19: "math",
      };
    if (_ac0.type.startsWith("factuel_"))
      return {
        intent: "general",
        fonctionnalite: "general",
        factuel: true,
        factuelType: _ac0.type,
        source: "combien-" + _ac0.type,
        semantique: indiceSemantique(texte),
        v19: "general",
      };
  }
  // FIX v1.5 RÉEL : politesse = general, même avec "beaucoup", "stp", "coucou"
  // FIX v2.0 : "Merci beaucoup en espagnol ?" = traduction, pas politesse. Si une langue cible est présente, c'est à traduire.
  if (
    /\b(en\s+(anglais|espagnol|allemand|italien|portugais)|e\s+(anglais|espagnol|italien|portugais))\b/.test(
      _textePourRoute,
    ) &&
    /\b(merci|bonjour|au revoir|comment ca va|bonne chance|bonne nuit)\b/.test(_textePourRoute) &&
    !/^(merci|bonjour)[!.?]*$/.test(_textePourRoute)
  ) {
    // Sauf si c'est juste "Merci" + "en fait" (pas une langue) : "Merci en fait" n'est pas une traduction.
    if (!/\ben fait\b/.test(_textePourRoute))
      return {
        intent: "translation",
        fonctionnalite: "translation",
        source: "traduction-merci-en-langue",
        semantique: indiceSemantique(texte),
        v19: "translation",
      };
  }
  if (/^(merci|merci beaucoup|merci bien|thanks|merci onnaia)([!.?\s]|$)/.test(_textePourRoute))
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "politesse-merci",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  if (
    /^(bonjour|salut|coucou|hello|bonsoir|hey|cc)( onnaia)?,?(\s+(comment ca va|ca va|comment vas tu|tu vas bien|quoi de neuf))?\s*[!.?]*$/.test(
      _textePourRoute,
    )
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "salutation",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  // FIX v2.0 SALUTATION : "Bonjour Onnaïa, cmoment ca va ?" (faute sur comment) = général, pas traduction/code. On vérifie "bonjour/salut" + "ca va" sans exiger "comment" exact.
  if (
    /^(bonjour|salut|coucou|hello|bonsoir)( onnaia)?,?\s+\S+\s+ca va\b/.test(_textePourRoute) &&
    /ca va/.test(_textePourRoute)
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "salutation-ca-va-flou",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  // FIX v2.0 SALUTATION : "Merci" avec préfixe "pour mon dm / j'ai besoin vite" déjà enlevé dans _textePourRoute, mais si "merci" est après "en fait / wsh" on le voit aussi.
  if (
    /^(en fait|wsh|bah|genre|alors|euh)\s+(merci|bonjour|salut|coucou)\b/.test(_textePourRoute) &&
    !/\b(code|traduis|resume|calcule|raconte|histoire|en\s+(anglais|espagnol))\b/.test(_textePourRoute)
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "salutation-filler",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  if (/^(qui es[- ]tu|tu es[- ]qui|presente[- ]toi|t es qui|tu es qui onnaia)\b/.test(_textePourRoute))
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "qui-es-tu",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  if (
    /^(coucou|salut|bonjour)[^\n]*\b(merci)\b/.test(_textePourRoute) &&
    !/\b(code|traduis|resume|calcule|raconte|histoire)\b/.test(_textePourRoute)
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "politesse-mixte",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  // FIX v1.4 MATH : "12 * 8" tout seul = maths, pas general
  if (
    /^[\d\s+\-*/().,^%x×÷?!.]+$/.test(_textePourRoute) &&
    /\d/.test(_textePourRoute) &&
    /[+\-*/^x×÷%]/.test(_textePourRoute)
  )
    return {
      intent: "math",
      fonctionnalite: "math",
      source: "math-pur",
      semantique: indiceSemantique(texte),
      v19: "math",
    };
  if (
    /\b(fais|fait|calcule|calculer|combien)\b[^\n]*\d+\s*(?:[+\-*/x×÷^]|%\s*de)\s*\d+/.test(
      _textePourRoute,
    ) &&
    !/\b(histoire|code|traduis|resume|poeme)\b/.test(_textePourRoute)
  )
    return {
      intent: "math",
      fonctionnalite: "math",
      source: "math-fais-calcul",
      semantique: indiceSemantique(texte),
      v19: "math",
    };
  // FIX v2.0 MATHS FILLERS : "bah euh 37 - 12 stp", "72 euh - 13", "Fasi 39 - 6" (Fasi=faute de Fais), "gene 71 - 12" (gene=faute de genre) = maths, pas général.
  // On cherche une expression "nombre opérateur nombre" même avec fillers "euh" entre les morceaux, et sans mot d'autre intent.
  if (
    /\d+\s*(?:euh\s+)?[+\-*/]\s*(?:euh\s+)?\d+/.test(_textePourRoute) &&
    !/\b(code|traduis|resume|histoire|poeme|conte|blague|invente|imagine|fonction|programme|script|python|javascript)\b/.test(
      _textePourRoute,
    ) &&
    !/\b(explique|c est quoi|pourquoi|photosynthese|volcan|cerveau|etoile|dinosaure)\b/.test(_textePourRoute)
  )
    return {
      intent: "math",
      fonctionnalite: "math",
      source: "math-expression-avec-fillers",
      semantique: indiceSemantique(texte),
      v19: "math",
    };
  // FIX v2.0 MATHS % : "Combien euh ça fait 78 % dde 20", "Combien font 61 % e 20", "55 % d 190" = maths, même avec "dee/dde/ed/e/d".
  if (
    /\d+\s*%\s*(?:de|dee|dde|ed|e|d)\s+\d+/.test(_textePourRoute) &&
    !/\b(code|traduis|resume|histoire|poeme)\b/.test(_textePourRoute)
  )
    return {
      intent: "math",
      fonctionnalite: "math",
      source: "math-pourcent-faute",
      semantique: indiceSemantique(texte),
      v19: "math",
    };
  // FIX v1.4 PIEGES : si tu dis NON à une branche et OUI à une autre, l'autre gagne, même si le mot interdit est dans la phrase.
  // "Écris une histoire, pas du code" -> creative, pas code. "Traduis pas, raconte une histoire" -> creative. "Ne me résume pas, invente" -> creative.
  const _neg = extractNegativeConstraints(_n0);
  const _aHistoire = /\b(raconte|histoire|conte|blague|poeme|invente|imagine|fiction)\b/.test(
    _textePourRoute,
  );
  const _aExplique = /\b(explique|expliquer|dire|veut dire|comment)\b/.test(_textePourRoute);
  if (
    _aHistoire &&
    (_neg.includes("no_code") ||
      _neg.includes("no_translation") ||
      _neg.includes("no_summary") ||
      _neg.includes("no_math"))
  )
    return {
      intent: "creative",
      fonctionnalite: "creative",
      source: "piege-negation-vers-histoire",
      semantique: indiceSemantique(texte),
      v19: "creative",
    };
  // FIX v2.0 : "traduis 'comment ca va' en portugais" contient "comment", mais c'est une traduction, pas une explication. On ne déclenche pas le piège explique si "traduis" est présent.
  if (
    _aExplique &&
    (_neg.includes("no_translation") || _neg.includes("no_code")) &&
    !/\b(traduis|traduire|traduction)\b/.test(_textePourRoute)
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "piege-negation-vers-explication",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  // FIX v2.0 PIEGES no_creative : "Pas d'histoire, je veux du code / calcule / traduis / résume / explique" -> l'autre gagne, même si "histoire" est dans la phrase.
  // On vérifie no_creative sur le texte nettoyé (fillers enlevés) pour "Pas euh d'histoire" / "Pass d'histoire" / "Ps d'histoire".
  if (_neg.includes("no_creative")) {
    const _aCode = /\b(code|coder|programme|programmer|script|fonction|python|javascript|bug|corrige)\b/.test(
      _textePourRoute,
    );
    const _aCalcule =
      /\b(calcule|calculer|combien)\b/.test(_textePourRoute) ||
      /\d+\s*(?:[+\-*/x×÷^]|%\s*de)\s*\d+/.test(_textePourRoute);
    const _aTraduis =
      /\b(traduis|traduire|traduction)\b/.test(_textePourRoute) ||
      /\b(en\s+(anglais|espagnol|allemand|italien|portugais))\b/.test(_textePourRoute);
    const _aResume = /\b(resume|resumer|synthese|synthèse)\b/.test(_textePourRoute);
    const _aExplique2 = /\b(explique|expliquer|c est quoi)\b/.test(_textePourRoute);
    if (_aCode)
      return {
        intent: "code",
        fonctionnalite: "code",
        source: "piege-pas-histoire-vers-code",
        semantique: indiceSemantique(texte),
        v19: "code",
      };
    if (_aCalcule)
      return {
        intent: "math",
        fonctionnalite: "math",
        source: "piege-pas-histoire-vers-math",
        semantique: indiceSemantique(texte),
        v19: "math",
      };
    if (_aTraduis)
      return {
        intent: "translation",
        fonctionnalite: "translation",
        source: "piege-pas-histoire-vers-traduction",
        semantique: indiceSemantique(texte),
        v19: "translation",
      };
    if (_aResume)
      return {
        intent: "long_context",
        fonctionnalite: "long_context",
        source: "piege-pas-histoire-vers-resume",
        semantique: indiceSemantique(texte),
        v19: "long_context",
      };
    if (_aExplique2)
      return {
        intent: "general",
        fonctionnalite: "general",
        source: "piege-pas-histoire-vers-explication",
        semantique: indiceSemantique(texte),
        v19: "general",
      };
  }
  // FIX v2.0 PIEGES manquants : "Pas de code, juste traduis" -> traduction ; "Pas de code, juste résume" -> long ; "Pas de code, juste calcule" -> maths.
  // Avant, seul "histoire" et "explique" étaient gérés, donc "traduis" partait en général et "résume" partait en long par chance, "calcule" partait en créatif.
  if (
    _neg.includes("no_code") &&
    !/\b(histoire|poeme|conte|blague|explique|expliquer|c est quoi)\b/.test(_textePourRoute)
  ) {
    if (/\b(traduis|traduire|traduction)\b/.test(_textePourRoute))
      return {
        intent: "translation",
        fonctionnalite: "translation",
        source: "piege-pas-code-vers-traduction",
        semantique: indiceSemantique(texte),
        v19: "translation",
      };
    if (/\b(resume|resumer|synthese)\b/.test(_textePourRoute))
      return {
        intent: "long_context",
        fonctionnalite: "long_context",
        source: "piege-pas-code-vers-resume",
        semantique: indiceSemantique(texte),
        v19: "long_context",
      };
    if (/\b(calcule|calculer)\b/.test(_textePourRoute))
      return {
        intent: "math",
        fonctionnalite: "math",
        source: "piege-pas-code-vers-math",
        semantique: indiceSemantique(texte),
        v19: "math",
      };
  }
  if (
    _neg.includes("no_summary") &&
    /\b(explique|expliquer|c est quoi)\b/.test(_textePourRoute) &&
    !/\b(histoire|poeme|conte)\b/.test(_textePourRoute)
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "piege-pas-resume-vers-explication",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  if (/^(bonjour|salut|hello|coucou|bonsoir|hey|cc)( onnaia)?[!.?]*$/.test(_textePourRoute))
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "salutation-explicite",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  if (/^aide[- ]moi[!.?]*$/.test(_textePourRoute))
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "demande-aide-sans-objet",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  if (/^c est quoi\b/.test(_textePourRoute) && !/\b(code|traduis|resume|calcule)\b/.test(_textePourRoute))
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "question-c-est-quoi",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  const session = SESSION_ROUTER_PERSISTANTE; // on réutilise, on ne recrée plus
  // Contexte : si l'utilisateur parle de la réponse d'avant, on garde l'intention d'avant
  const tNorm = _textePourRoute;
  const parleReponseAvant = /\b(c est nul|c est faux|pas ca|pas ce que|recommence|refais)\b/.test(tNorm);
  if (parleReponseAvant && historique.length) {
    const last = historique[historique.length - 1];
    if (last?.intent)
      return {
        intent: last.intent,
        fonctionnalite: last.intent,
        source: "contexte:reference-reponse-precedente",
        semantique: indiceSemantique(texte),
        v19: last.intent,
      };
  }
  // FIX v1.7 : "Écris un poème sur une princesse qui code" = créatif, pas code. Le "code" est l'activité de la princesse, pas la tâche.
  if (
    /^(ecris|ecrire|raconte|invente|imagine|ecris un|raconte une|invente une|imagine une).*?\b(poeme|histoire|conte|blague)\b/.test(
      _textePourRoute,
    )
  )
    return {
      intent: "creative",
      fonctionnalite: "creative",
      source: "creatif-gagne-sur-code",
      semantique: indiceSemantique(texte),
      v19: "creative",
    };
  // FIX v1.7 : "Programme qui fait une page qui affiche bonjour" = code, pas créatif.
  if (
    /\b(programme|programmer)\b/.test(_textePourRoute) &&
    !/\b(histoire|poeme|conte|blague)\b/.test(_textePourRoute)
  )
    return {
      intent: "code",
      fonctionnalite: "code",
      source: "programme-gagne",
      semantique: indiceSemantique(texte),
      v19: "code",
    };
  // FIX v1.8 POINT 2 : "Comment fonctionne un ordinateur / une pompe à chaleur" = général, pas code. "fonctionne" + objet physique = explication, pas programmation.
  if (
    /\bcomment\b.*\b(fonctionne|fonctione|marche|marche-t-il|fonctionnement)\b/.test(_textePourRoute) &&
    !/\b(code|script|python|javascript|bug|corrige|programme|programmation|fonction\s*\()/.test(
      _textePourRoute,
    )
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "fonction-explicative",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  if (
    /^(explique|expliquer).*comment.*(fonctionne|fonctione|marche)/.test(_textePourRoute) &&
    !/\b(code|script|python|javascript|bug|corrige|programme)/.test(_textePourRoute)
  )
    return {
      intent: "general",
      fonctionnalite: "general",
      source: "fonction-explicative-explique",
      semantique: indiceSemantique(texte),
      v19: "general",
    };
  // FIX v1.9 CODE TYPO : "FNCTION / onction / foction / fnoction / fuction / focntion" + python/javascript/code = code, pas créatif. Le flou faisait matcher "fiction".
  if (
    /\b(fnction|onction|foction|fnoction|fuction|focntion|foncion|fonktion|fonciton|fontion)\b/.test(
      _textePourRoute,
    ) &&
    /\b(python|javascript|code|programme|script|corrige|ecris|fais|aide|bot|page|appli|site)\b/.test(
      _textePourRoute,
    )
  )
    return {
      intent: "code",
      fonctionnalite: "code",
      source: "code-typo-fonction",
      semantique: indiceSemantique(texte),
      v19: "code",
    };
  // FIX v1.9 CODE TYPO : "cod" (3 lettres) + bot/programme/fonction = code. Le flou ne gère pas les tokens de 3 lettres.
  if (
    /\b(cod)\b/.test(_textePourRoute) &&
    /\b(bot|programme|fonction|python|javascript|script|code|page|appli)\b/.test(_textePourRoute)
  )
    return {
      intent: "code",
      fonctionnalite: "code",
      source: "code-typo-cod",
      semantique: indiceSemantique(texte),
      v19: "code",
    };
  // FIX v2.0 EXPLIQUE : "C'est quoi / Explique-moi / Pourquoi" + sujet général (photosynthèse, volcan, cerveau, étoile, dinosaures, ciel bleu) = général, pas long/code/créatif/maths.
  // On gère les fautes : "C'es quoi" (t manquant), "C'set quoi" (swap), "c'et quoi", "Pourqquoi" (double q), "Exlique-moi" (p manquant), "qu io" etc.
  {
    const _nExpl = _textePourRoute;
    const aCestQuoi =
      /\bc\s*['’]?\s*est\s+quoi\b/.test(_nExpl) ||
      /\bc\s*['’]?\s*es\s+quoi\b/.test(_nExpl) ||
      /\bc\s*['’]?\s*et\s+quoi\b/.test(_nExpl) ||
      /\bc\s*['’]?\s*set\s+quoi\b/.test(_nExpl) ||
      /\bc\s*['’]?\s*qu\s*io\b/.test(_nExpl) ||
      /\bc\s*['’]?\s*quoi\b/.test(_nExpl);
    const aExplique =
      /\bexpli\w*\b/.test(_nExpl) || /\bexlique\b/.test(_nExpl) || /\bexplique\b/.test(_nExpl);
    const aPourquoi =
      /\bpour\s*quoi\b/.test(_nExpl) || /\bpourq+quoi\b/.test(_nExpl) || /\bpour\s*qu\s*oi\b/.test(_nExpl);
    const aSujetGeneral =
      /\b(photosynthese|photossynthese|phtoosynthese|volcan|volcans|vlocan|cerveau|cerveu|etoile|etoiles|dinosaure|dinosaures|ciel|bleu|avion|internet|lune|eclair|pluie|neige)\b/.test(
        _nExpl,
      );
    const aAutreIntent =
      /\b(code|traduis|traduire|traduction|resume|resumer|synthese|calcule|calculer|combien|histoire|poeme|conte|blague|invente|imagine)\b/.test(
        _nExpl,
      );
    if (
      (aCestQuoi || aExplique || aPourquoi) &&
      aSujetGeneral &&
      !aAutreIntent &&
      !_neg.includes("no_code")
    ) {
      return {
        intent: "general",
        fonctionnalite: "general",
        source: "explique-sujet-general",
        semantique: indiceSemantique(texte),
        v19: "general",
      };
    }
    // "Pourquoi la photosynthese ?" seul (sans "c'est quoi") = général aussi, même sans "explique"
    if (aPourquoi && aSujetGeneral && !aAutreIntent) {
      return {
        intent: "general",
        fonctionnalite: "general",
        source: "pourquoi-sujet-general",
        semantique: indiceSemantique(texte),
        v19: "general",
      };
    }
    // "Sans code, c'est quoi ..." : "sans code" + "c'est quoi" + sujet général = général, pas code. Le piège "pas de code" ne gérait que "explique", pas "c'est quoi".
    if ((aCestQuoi || aExplique) && _neg.includes("no_code") && !aAutreIntent) {
      return {
        intent: "general",
        fonctionnalite: "general",
        source: "piege-pas-code-vers-cest-quoi",
        semantique: indiceSemantique(texte),
        v19: "general",
      };
    }
    // "Pas de résumé, explique-moi ..." : "pas de résumé" + "explique" = général, pas long. Le piège "pas résumé -> explique" existait mais échouait avec "Pas euh de résumé" (filler).
    if ((aExplique || aCestQuoi) && _neg.includes("no_summary") && !aAutreIntent) {
      return {
        intent: "general",
        fonctionnalite: "general",
        source: "piege-pas-resume-vers-explique2",
        semantique: indiceSemantique(texte),
        v19: "general",
      };
    }
  }
  // FIX v2.0 CREATIF FLOU : "invente / raconte / imagine / ecris" avec fautes (inevnte, invenet, nvente, invnete, NIVENTE, raconet, Ecriis) + sujet = créatif, même si le sujet ("carte", "pirate") ressemble à un mot de maths/code.
  // On enlève les fillers de tête ("genre", "en fait", "wsh", "bah", "alors") avant de chercher le verbe.
  {
    const _sansFiller = _textePourRoute.replace(/^(genre|en fait|wsh|bah|alors|euh)\s+/, "").trim();
    const _mots = _sansFiller.split(/\s+/);
    const _verbe0 = _mots[0] || "";
    const _estVerbeCreatif =
      ["invente", "raconte", "imagine", "ecris", "ecrire", "invente", "raconter", "imaginer"].some(
        (v) => distanceLevenshteinCombien(_verbe0, v) <= 2 && _verbe0.length >= 4,
      ) || /\b(invente|raconte|imagine|ecris)\b/.test(_sansFiller);
    // FIX v2.0 : "une fonction qui" (code) ne doit pas être pris pour "une princesse qui" (créatif). Le sujet "qui" doit être créatif, pas n'importe quel mot.
    const _aSujetCreatif =
      /\b(pirate|dragon|robot|loup|princesse|fantome|loup|voyage|histoire|poeme|conte|blague|pirtae|princsese|princese)\b/.test(
        _sansFiller,
      ) ||
      /\b(un|une|des)\s+(princesse|dragon|robot|pirate|loup|fantome|chat|chien|oiseau|licorne|sorciere|magicien|voyage|princsese|princese|pirtae)\s+qui\b/.test(
        _sansFiller,
      );
    // FIX v2.0 : "fonction / script / python / javascript" = code explicite, pas créatif. Avant, seul "code" était vérifié, donc "Écris une fonction..." partait en créatif.
    const _aCodeExplicite =
      /\b(code|coder|programme|programmer|script|python|javascript|fonction|html|css|sql|bug|corrige)\b/.test(
        _sansFiller,
      ) &&
      !/\bprincesse qui code\b/.test(_sansFiller) &&
      !/\bprincsese qui code\b/.test(_sansFiller) &&
      !/\bprincese qui code\b/.test(_sansFiller);
    if (
      _estVerbeCreatif &&
      _aSujetCreatif &&
      !_aCodeExplicite &&
      !/\b(traduis|traduire|traduction|resume|resumer|synthese|calcule|calculer|combien)\b/.test(_sansFiller)
    ) {
      return {
        intent: "creative",
        fonctionnalite: "creative",
        source: "creatif-verbe-flou",
        semantique: indiceSemantique(texte),
        v19: "creative",
      };
    }
    // "Écris une petite histiore : une princesse qui code" : "histiore" faute de "histoire" + "princesse qui code" = créatif, pas code. On vérifie "histoire" avec faute + "princesse/dragon/robot" + "qui code".
    const _aHistoireFaute =
      _sansFiller.split(/\s+/).some((w) => distanceLevenshteinCombien(w, "histoire") <= 2 && w.length >= 6) ||
      /\b(histoire|poeme|conte|blague)\b/.test(_sansFiller);
    const _aPrincesseQuiCode =
      /\b(princesse|princsese|princese|dragon|robot)\b[^\n]{0,20}\bqui\s+code\b/.test(_sansFiller);
    if (_aHistoireFaute && _aPrincesseQuiCode) {
      return {
        intent: "creative",
        fonctionnalite: "creative",
        source: "creatif-princesse-qui-code-flou",
        semantique: indiceSemantique(texte),
        v19: "creative",
      };
    }
    // "ode une calculatrice" : "ode" faute de "code" (c manquant) + "calculatrice/programme/fonction" = code, pas maths.
    if (
      /\bode\b/.test(_sansFiller) &&
      /\b(calculatrice|programme|fonction|script|page|appli)\b/.test(_sansFiller) &&
      !/\b(poeme|ode\s+à)\b/.test(_sansFiller)
    ) {
      return {
        intent: "code",
        fonctionnalite: "code",
        source: "code-ode-faute",
        semantique: indiceSemantique(texte),
        v19: "code",
      };
    }
    // "code une ofnction" : "ofnction" faute de "fonction" + "code" = code, pas créatif (ofnction ressemble à fiction).
    if (/\bcode\b/.test(_sansFiller) && /\bofnction\b/.test(_sansFiller)) {
      return {
        intent: "code",
        fonctionnalite: "code",
        source: "code-ofnction-faute",
        semantique: indiceSemantique(texte),
        v19: "code",
      };
    }
    // "au revoir en portugias / bonjour een anglais" : langue avec faute ("portugias", "portugas", "een" pour "en", "lalemand") + salutation = traduction, pas général/code.
    {
      const _toks = _sansFiller.split(/\s+/);
      const _langues = ["anglais", "espagnol", "allemand", "italien", "portugais", "russe", "chinois"];
      const _aLangueFaute =
        _toks.some((w) => _langues.some((l) => distanceLevenshteinCombien(w, l) <= 2 && w.length >= 5)) ||
        /\b(en|e|een)\s+(anglais|espagnol|allemand|italien|portugais)\b/.test(_sansFiller);
      const _aSalutPhrase = /\b(au revoir|bonjour|merci|bonne chance|bonne nuit|comment ca va)\b/.test(
        _sansFiller,
      );
      if (_aLangueFaute && _aSalutPhrase && !/\b(code|resume|calcule|histoire)\b/.test(_sansFiller)) {
        return {
          intent: "translation",
          fonctionnalite: "translation",
          source: "traduction-langue-faute",
          semantique: indiceSemantique(texte),
          v19: "translation",
        };
      }
    }
    // "résume / synthèse" avec fautes ("resummer", "SNYTHESE", "reesume", "Syntehse", "Resuume", "resumee", "resuem") + "cours d'histoire" = long, pas créatif.
    {
      const _toks2 = _sansFiller.split(/\s+/);
      const _aResumeFaute =
        _toks2.some((w) => distanceLevenshteinCombien(w, "resume") <= 2 && w.length >= 5) ||
        _toks2.some((w) => distanceLevenshteinCombien(w, "synthese") <= 2 && w.length >= 6) ||
        /\b(resume|resumer|synthese)\b/.test(_sansFiller);
      if (_aResumeFaute && /\b(cours|histoire)\b/.test(_sansFiller)) {
        return {
          intent: "long_context",
          fonctionnalite: "long_context",
          source: "long-resume-faute-cours-histoire",
          semantique: indiceSemantique(texte),
          v19: "long_context",
        };
      }
    }
  }
  const v19 = routeRequest(_textePourRoute, session); // v1.7 : on route SANS "je suis en cours", sinon v19 voit "cours" et dit long
  let intent = v19.intent;
  const semantique = indiceSemantique(texte);
  // FIX v1.5 RÉEL : si v19 dit "long" mais la phrase parle de code (programme, script, fonction) sans parler de résumé/long/document,
  // c'est du code. "Programme qui fait une page" / "Code pour inverser une phrase" ne sont pas des résumés.
  if (
    intent === "long_context" &&
    /\b(code|programme|programmer|script|fonction|python|javascript|regex|bug|debug|html|css|sql|react|json|github|bash|serveur|appli|site|depot|git|requete|fetch|trie|shell|corrige|route|endpoint|variable)\b/.test(
      _textePourRoute,
    ) &&
    !/\b(resume|resumer|synthese|long|document|article|texte)\b/.test(_textePourRoute)
  ) {
    intent = "code";
    return {
      intent,
      fonctionnalite: intent,
      source: "code-gagne-sur-long",
      v19: "code",
      semantique,
      reconstructedPrompt: v19.reconstructedPrompt,
    };
  }
  // FIX v1.7 : si v19 dit long mais la phrase parle d'histoire/poème sans parler de résumé/document, c'est créatif. Une demande créative très longue (1000 car) n'est pas un document.
  if (
    intent === "long_context" &&
    /\b(histoire|poeme|conte|blague|invente|imagine|fiction)\b/.test(_textePourRoute) &&
    !/\b(resume|resumer|synthese|document|article|texte)\b/.test(_textePourRoute)
  ) {
    intent = "creative";
    return {
      intent,
      fonctionnalite: intent,
      source: "creatif-gagne-sur-long",
      v19: "creative",
      semantique,
      reconstructedPrompt: v19.reconstructedPrompt,
    };
  }
  // FIX v1.8 POINT 1 : "court" seul ne fait pas un résumé. "conte court" = créatif, "regex courte / code court" = code. "Fais court ce texte" = long.
  if (
    intent === "long_context" &&
    /\b(court|courte|courts)\b/.test(_textePourRoute) &&
    !/\b(resume|resumer|synthese|document|article|texte|pave)\b/.test(_textePourRoute)
  ) {
    if (
      /\b(regex|bug|code|programme|script|fonction|python|javascript|html|css|sql)\b/.test(_textePourRoute)
    ) {
      intent = "code";
      return {
        intent,
        fonctionnalite: intent,
        source: "code-court-gagne-sur-long",
        v19: "code",
        semantique,
        reconstructedPrompt: v19.reconstructedPrompt,
      };
    }
    if (/\b(conte|histoire|poeme|blague|fiction|recit|chanson|scenario)\b/.test(_textePourRoute)) {
      intent = "creative";
      return {
        intent,
        fonctionnalite: intent,
        source: "creatif-court-gagne-sur-long",
        v19: "creative",
        semantique,
        reconstructedPrompt: v19.reconstructedPrompt,
      };
    }
  }
  // v19 tranche. La sémantique est juste consignée en aide, elle ne renverse jamais v19.
  return {
    intent,
    fonctionnalite: intent,
    source: "v19",
    v19: intent,
    semantique,
    reconstructedPrompt: v19.reconstructedPrompt,
  };
}
