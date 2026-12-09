// reunion.js — Mode réunion (3.8.0) : logique pure, sans écran ni réseau (testée seule).
// Recollage des morceaux de transcription qui se chevauchent, découpage d'une longue transcription,
// consignes envoyées à l'IA pour le compte rendu, durée lisible.

// Morceaux audio : 60 s chacun, dont 4 s reprises du morceau précédent (un mot coupé entre deux morceaux est entendu en entier).
export const MORCEAU_S = 60;
export const CHEVAUCHEMENT_S = 4;

const mot = (w) =>
  String(w)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Recolle le texte d'un nouveau morceau à la transcription déjà reçue, sans répéter la partie entendue deux fois.
 * On cherche le début du nouveau morceau dans la fin du texte précédent ; la version du nouveau morceau est gardée
 * (elle a plus de contexte, donc des mots plus justes). Sans recouvrement trouvé : simple ajout.
 */
export function recoller(precedent, nouveau) {
  const a = String(precedent || "").trim(),
    b = String(nouveau || "").trim();
  if (!a) return b;
  if (!b) return a;
  const A = a.split(/\s+/),
    B = b.split(/\s+/);
  // Mots comparables (sans la ponctuation seule, comme « ? »), avec leur place dans le texte d'origine
  const vrais = (l) => l.map((w, i) => [mot(w), i]).filter(([w]) => w);
  const Av = vrais(A),
    Bv = vrais(B),
    An = Av.map(([w]) => w),
    Bn = Bv.map(([w]) => w);
  const debutFen = Math.max(0, An.length - 40); // le chevauchement (4 s) fait au plus une quinzaine de mots ; marge large
  // On saute au plus 3 mots du début du nouveau morceau (souvent mal entendus car coupés)
  for (let saut = 0; saut <= 3 && saut < Bn.length; saut++) {
    for (let k = Math.min(15, Bn.length - saut); k >= 3; k--) {
      const aiguille = Bn.slice(saut, saut + k).join(" ");
      for (let j = An.length - k; j >= debutFen; j--) {
        if (An.slice(j, j + k).join(" ") === aiguille)
          return [...A.slice(0, Av[j][1]), ...B.slice(Bv[saut][1])].join(" ");
      }
    }
  }
  return a + " " + b;
}

/** Durée lisible : 75 → « 1 min 15 s », 3725 → « 1 h 02 min ». */
export function dureeLisible(s) {
  s = Math.max(0, Math.round(+s || 0));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  if (h) return h + " h " + String(m).padStart(2, "0") + " min";
  if (m) return m + " min" + (r ? " " + String(r).padStart(2, "0") + " s" : "");
  return r + " s";
}

/** Chronomètre : 75 → « 01:15 », 3725 → « 1:02:05 ». */
export function chrono(s) {
  s = Math.max(0, Math.floor(+s || 0));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    r = s % 60;
  return (h ? h + ":" : "") + String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
}

// Une IA gratuite ne lit pas une réunion d'une heure d'un coup (≈ 55 000 caractères) : on la découpe en parties,
// coupées à la fin d'une phrase, puis chaque partie est résumée en notes avant le compte rendu final.
export const TAILLE_PARTIE = 12000;

export function decouper(texte, taille = TAILLE_PARTIE) {
  const t = String(texte || "").trim();
  if (t.length <= taille) return t ? [t] : [];
  const parties = [];
  let i = 0;
  while (i < t.length) {
    let fin = Math.min(t.length, i + taille);
    if (fin < t.length) {
      const zone = t.slice(i + Math.floor(taille * 0.7), fin),
        p = Math.max(zone.lastIndexOf(". "), zone.lastIndexOf("? "), zone.lastIndexOf("! "));
      if (p >= 0) fin = i + Math.floor(taille * 0.7) + p + 1;
    }
    parties.push(t.slice(i, fin).trim());
    i = fin;
  }
  return parties.filter(Boolean);
}

const REGLES =
  "Règles : écris en français ; n'invente rien qui ne soit pas dans la transcription ; la transcription automatique peut contenir des mots mal entendus, corrige-les seulement si le sens est évident ; les intervenants ne sont pas identifiés automatiquement : cite un nom seulement s'il est dit dans la réunion, sinon écris « un participant ».";

/** Consigne pour résumer UNE partie d'une longue réunion en notes (étape intermédiaire). */
export function consigneNotes(partie, n, total) {
  return (
    "Voici la partie " +
    n +
    " sur " +
    total +
    " de la transcription d'une réunion. Prends des notes complètes et factuelles en Markdown : sujets abordés, chiffres et dates cités, décisions prises, tâches confiées (qui, quoi, quand), questions restées ouvertes. Pas d'introduction ni de conclusion.\n" +
    REGLES +
    "\n\nTranscription (partie " +
    n +
    ") :\n" +
    partie
  );
}

/** Consigne du compte rendu final (à partir de la transcription courte, ou des notes de chaque partie). */
export function consigneCompteRendu(matiere, { date = "", duree = "", notes = false } = {}) {
  return (
    "Rédige le compte rendu professionnel de cette réunion" +
    (date ? " (" + date + (duree ? ", durée " + duree : "") + ")" : "") +
    ", en Markdown, exactement avec ces parties :\n" +
    "# Compte rendu — (un titre court qui dit le sujet de la réunion)\n" +
    "## Résumé (3 à 5 lignes)\n" +
    "## Points abordés (liste, les informations importantes et les chiffres)\n" +
    "## Décisions (liste ; écris « Aucune décision formelle » s'il n'y en a pas)\n" +
    "## Tâches (un tableau Markdown | Qui | Quoi | Quand | ; « à préciser » si ce n'est pas dit ; écris « Aucune tâche » s'il n'y en a pas)\n" +
    "## Questions en suspens (liste ; omets cette partie s'il n'y en a pas)\n" +
    REGLES +
    "\n\n" +
    (notes ? "Notes prises sur chaque partie de la réunion :\n" : "Transcription :\n") +
    matiere
  );
}

/** Titre du compte rendu (1er titre Markdown), sans « Compte rendu — ». */
export function titreCompteRendu(md, defaut = "Réunion") {
  const l = String(md || "").match(/^#\s+(.+)$/m);
  const t = l ? l[1].replace(/^compte[- ]rendu\s*[—–:-]\s*/i, "").replace(/[*_`]/g, "").trim() : "";
  return (t || defaut).slice(0, 70);
}
