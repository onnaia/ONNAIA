// memoire-souvenirs.js — Souvenirs d’Onnaïa : ajouter, extraire, éviter les doublons, détecter les
// corrections, mettre à jour la mémoire.
import { cap, normTxt } from "./utilitaires-texte.js";

// ---------- 6. COEUR — mémoire structurée "je suis / je fais..." ----------
export function ajouterMemoire(texte) {
  const t = String(texte || "").trim();
  const patterns = [
    [
      /^(?:retiens|souviens[- ]toi|n['’]oublie pas|note|memorise)(?: bien)?(?: que| :)?\s+(.{3,200})$/i,
      "note",
      (m) => m[1],
    ],
    [/\bje m['’]appelle\s+([A-Za-zÀ-ÿ'’-]{2,30})/i, "identite", (m) => "Je m'appelle " + m[1]],
    [/\bmon prenom est\s+([A-Za-zÀ-ÿ'’-]{2,30})/i, "identite", (m) => "Je m'appelle " + m[1]],
    [
      /\bj['’]habite\s+(à|a|au|en|aux|dans)\s+([^,.!?]{2,40})/i,
      "lieu",
      (m) => "J'habite " + (m[1].toLowerCase() === "a" ? "à" : m[1].toLowerCase()) + " " + m[2].trim(),
    ],
    [
      /\bje vis\s+(à|a|au|en|aux|dans)\s+([^,.!?]{2,40})/i,
      "lieu",
      (m) => "Je vis " + (m[1].toLowerCase() === "a" ? "à" : m[1].toLowerCase()) + " " + m[2].trim(),
    ],
    [
      /\bje travaille\s+(comme|chez|dans|à|a)\s+([^,.!?]{2,50})/i,
      "activite",
      (m) => "Je travaille " + m[1] + " " + m[2],
    ],
    [
      /\bje suis\s+(allergique|intol[ée]rant|intol[ée]rante)\s+(?:à|a|aux|au)\s+([^,.!?;]{2,40})/i,
      "sante",
      (m) =>
        "Je suis " +
        m[1] +
        " " +
        (/^(aux|au)$/i.test(m[0].match(/\s(aux|au|à|a)\s/i)?.[1] || "")
          ? m[0].match(/\s(aux|au)\s/i)[1]
          : "à") +
        " " +
        m[2].trim(),
    ],
    [
      /\bje (?:suis|mange)\s+(v[ée]g[ée]tarien(?:ne)?|v[ée]gan(?:e)?|v[ée]g[ée]talien(?:ne)?|sans gluten|halal|casher|flexitarien(?:ne)?)\b/i,
      "regime",
      (m) => "Je suis " + m[1],
    ],
    [
      /\bj['’]ai\s+(\d{1,2}|un|une|deux|trois|quatre|cinq)\s+(enfants?|fils|filles?|chats?|chiens?)\b/i,
      "famille",
      (m) => "J'ai " + m[1] + " " + m[2],
    ],
    [/\bje suis\s+(?:un |une )?([a-zà-ÿ-]{3,30})\b/i, "identite", (m) => "Je suis " + m[1]],
    [/\bj['’]ai\s+(\d{1,2})\s+ans\b/i, "identite", (m) => "J'ai " + m[1] + " ans"],
    [/\bj['’]aime\s+([^,.!?]{2,60})/i, "preference", (m) => "J'aime " + m[1].trim()],
    [/\bje n['’]aime pas\s+([^,.!?]{2,60})/i, "preference", (m) => "Je n'aime pas " + m[1].trim()],
    [/\bje fais\s+([^,.!?]{2,60})/i, "activite", (m) => "Je fais " + m[1].trim()],
  ];
  // Demande explicite (« retiens que… ») : toujours. Sinon, on ne retient RIEN quand la phrase est un texte à écrire pour
  // quelqu'un d'autre (« écris un mail pour lui dire que je suis malade »), une question, ou un état passager.
  const explicite = patterns[0][0].test(t);
  if (!explicite) {
    const n = t
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (
      /\b(ecri[st]|redige|prepare|envoie|envoyer|ecrire|rediger|reponds?|repondre|formule|mail|e-?mail|courriel|sms|texto|message|lettre|post|tweet|dis[- ](?:lui|leur)|lui dire|leur dire|pour dire|annonce[rz]?|excuse|traduis|traduire|corrige|reformule)\b/.test(
        n,
      )
    )
      return null;
    if (
      /^(est[- ]ce|pourquoi|comment|quand|ou |quel|quelle|qui |que |qu |combien|peux[- ]tu|tu peux|suis[- ]je|ai[- ]je)/.test(
        n,
      )
    )
      return null; // la phrase elle-même est une question
    if (
      /\bje suis\s+(?:un peu |tres |trop |vraiment |super |assez |encore |deja |pas |plus )?(?:malade|fatigue|crev|epuise|enrhume|triste|content|heureux|heureuse|enerve|stresse|occupe|en retard|en avance|en route|en train|pret|prete|perdu|perdue|desole|desolee|la|ici|dehors|chez|au |a la|en vacances|en reunion|en cours|bloque|bloquee|presse|pressee|malheureux|deprime|inquiet|inquiete|nul|nulle|sur|sure|d accord|ok|libre|dispo|disponible|seul|seule|motive|motivee|surpris|surprise|ravi|ravie|fier|fiere|en colere|calme|bien|mal|parti|partie|revenu|rentre|arrive|arrivee|sorti|sortie|alle|allee|venu|venue|tombe|tombee|ne|nee|desole|capable|incapable|interesse|interessee|curieux|curieuse|nouveau|nouvelle|debutant|debutante|en|sous|dans|avec|sans|a|au)\b/.test(
        n,
      )
    ) {
      // « je suis malade », « je suis en retard »… : passager, on ne le retient pas ; mais « je suis infirmier » oui (règle ci-dessous)
      const reste = patterns
        .slice(1)
        .filter(([re, cat]) => cat !== "identite" || !/je suis/.test(String(re)));
      for (const [re, cat, fn] of reste) {
        const m = t.match(re);
        if (m)
          return {
            categorie: cat,
            texte: cap(fn(m).replace(/[.!\s]+$/, "")) + ".",
            date: new Date().toISOString(),
          };
      }
      return null;
    }
  }
  for (const [re, cat, fn] of patterns) {
    const m = t.match(re);
    if (m)
      return {
        categorie: cat,
        texte: cap(fn(m).replace(/[.!\s]+$/, "")) + ".",
        date: new Date().toISOString(),
      };
  }
  return null;
}

/** Toutes les informations durables d'un message (« J'habite à Nantes et je suis végétarien, un resto ? » → 2 souvenirs). */
export function extraireMemoires(texte) {
  const t = String(texte || "").trim();
  if (!t) return [];
  const toute = ajouterMemoire(t);
  if (toute && toute.categorie === "note") return [toute]; // « retiens que … » : tel quel
  const n = t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (
    /\b(ecri[st]|redige|prepare|envoie|envoyer|ecrire|rediger|reponds?|repondre|formule|mail|e-?mail|courriel|sms|texto|message|lettre|dis[- ](?:lui|leur)|lui dire|leur dire|pour dire|traduis|traduire|corrige|reformule)\b/.test(
      n,
    )
  )
    return [];
  const out = [];
  for (const morceau of t.split(
    /[,;.!?]+|\s+(?:et|mais|donc|alors|car)\s+(?=j['’]|je\s|mon\s|ma\s|mes\s)/i,
  )) {
    const m = ajouterMemoire(morceau.trim());
    if (m && !out.some((x) => x.texte === m.texte)) out.push(m);
  }
  return out.slice(0, 4);
}

// ---------- 6. ANTI-DOUBLON & MISE À JOUR — historique + mémoire ----------
// - Anti-doublon : même question deux fois d'affilée = on ne pousse pas deux fois dans l'historique.
// - Correction : "Non, je m'appelle X", "En fait j'habite à Z", "C'est pas Y, c'est X" = on met à jour la mémoire, on ne rajoute pas une 2e ligne contradictoire.
function normaliserPourDoublon(s) {
  // Pour l'anti-doublon, "Bonjour" = "bonjour !" = "BONJOUR ??" : on enlève la ponctuation et la casse.
  return normTxt(String(s || ""))
    .replace(/[!.?,;:\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function estDoublonHistorique(historique, texte) {
  if (!historique || !historique.length) return false;
  const n = normaliserPourDoublon(texte);
  if (!n) return false;
  const dernier = historique[historique.length - 1];
  const dernierTxt = normaliserPourDoublon(dernier.text || dernier.c || dernier.texte || "");
  return dernierTxt === n;
}

export function detecterCorrection(texte) {
  const t = String(texte || "").trim();
  const tn = normTxt(t);
  // "Non, je m'appelle X", "En fait je m'appelle X", "Correction : je m'appelle X", "Je me suis trompé, je m'appelle X"
  let m = tn.match(
    /^(?:non|en fait|correction|rectification|je me suis trompe|je me suis trompee|oups|en vrai)[,\s:]*je m\s*appelle\s+([a-zà-ÿ'\-]{2,30})/,
  );
  if (m) {
    // On récupère le prénom dans le texte ORIGINAL pour garder la casse et l'accent (normTxt a tout mis en minuscule sans accent).
    const mOrig = String(t).match(/m['’]appelle\s+([A-Za-zÀ-ÿ'\-]{2,30})/i);
    const prenom = mOrig ? mOrig[1] : m[1].charAt(0).toUpperCase() + m[1].slice(1);
    return {
      estCorrection: true,
      categorie: "identite",
      nouveauTexte: "Je m'appelle " + prenom + ".",
      champ: "prenom",
    };
  }
  m = tn.match(
    /^(?:non|en fait|correction|rectification|je me suis trompe|je me suis trompee|oups)[,\s:]*j\s*habite\s+(?:a|au|en|aux|dans)\s+([^,.!?]{2,40})/,
  );
  if (m)
    return {
      estCorrection: true,
      categorie: "lieu",
      nouveauTexte: "J'habite " + m[1].trim() + ".",
      champ: "lieu",
    };
  m = tn.match(
    /^(?:non|en fait|correction|rectification|je me suis trompe|je me suis trompee|oups)[,\s:]*je suis\s+(?:un |une )?([a-zà-ÿ\-]{3,30})/,
  );
  if (m)
    return {
      estCorrection: true,
      categorie: "identite",
      nouveauTexte: "Je suis " + m[1] + ".",
      champ: "metier",
    };
  m = tn.match(/^(?:non|en fait|correction|rectification)[,\s:]*j\s*ai\s+(\d{1,2})\s+ans/);
  if (m)
    return {
      estCorrection: true,
      categorie: "identite",
      nouveauTexte: "J'ai " + m[1] + " ans.",
      champ: "age",
    };
  // "C'est pas Y, c'est X" / "Ce n'est pas Y, c'est X"
  m = tn.match(/^(?:c\s*est pas|ce n\s*est pas|non c\s*est pas)\s+([^,]+),?\s+c\s*est\s+(.+)/);
  if (m)
    return {
      estCorrection: true,
      categorie: "general",
      nouveauTexte: "C'est " + m[2].trim() + ".",
      champ: "general",
      ancienTexte: m[1].trim(),
    };
  // "Oublie X, c'est Y" / "Remplace X par Y"
  m = tn.match(/^(?:oublie|remplace)\s+(.+?)\s+(?:c\s*est|par)\s+(.+)/);
  if (m)
    return {
      estCorrection: true,
      categorie: "general",
      nouveauTexte: String(m[2]).trim() + ".",
      champ: "general",
      ancienTexte: String(m[1]).trim(),
    };
  return { estCorrection: false, categorie: null, nouveauTexte: null };
}

export function mettreAJourMemoire(memoires, correction) {
  if (!correction || !correction.estCorrection)
    return { memoires, change: false, raison: "Pas une correction." };
  const liste = [...(memoires || [])];
  const cat = correction.categorie;
  // On enlève les anciennes mémoires de même catégorie + même champ (ex : ancienne "Je m'appelle Y" quand on corrige le prénom)
  const avant = liste.length;
  let filtres = liste.filter((m) => {
    if (m.categorie !== cat) return true;
    // Pour identite/lieu, on remplace toute la catégorie (un seul prénom, un seul lieu). Pour les autres, on garde.
    if (cat === "identite" && correction.champ === "prenom") return false;
    if (cat === "lieu") return false;
    if (cat === "identite" && correction.champ === "age")
      return !String(m.texte || "")
        .toLowerCase()
        .includes("ans");
    if (cat === "identite" && correction.champ === "metier")
      return !String(m.texte || "")
        .toLowerCase()
        .startsWith("je suis");
    return true;
  });
  // Si le nouveau texte existe déjà (même normalisé), on ne duplique pas.
  const existe = filtres.some((m) => normTxt(m.texte || "") === normTxt(correction.nouveauTexte));
  if (!existe)
    filtres.push({
      categorie: cat,
      texte: correction.nouveauTexte,
      date: new Date().toISOString(),
      corrige: true,
    });
  return {
    memoires: filtres,
    change: filtres.length !== avant || !existe,
    raison: existe ? "Déjà à jour." : "Mémoire mise à jour.",
  };
}
