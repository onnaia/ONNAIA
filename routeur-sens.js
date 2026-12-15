// ONNAÏA — ROUTEUR. Il décide, pour chaque message, quelle sorte d'IA répond, à quel niveau, s'il faut chercher
// sur Internet et s'il s'agit d'une action de l'appli (minuteur, mail, agenda, mini-appli, image).
// Seul routeur : ONNAÏA_ROUTEUR (modèle maison, dans le navigateur). Local, instantané, sans relais, dès qu'il est chargé.
// Le chargement (tout premier lancement) est court et ne se fait qu'une fois ; en attendant, decider renvoie null et l'appli
// garde son réglage par défaut. Une décision déjà prise pour la même phrase est réutilisée.
// (Les helpers d'embeddings plus bas — voisins, compresser… — restent exportés pour les outils/tests de l'éditeur mais ne sont plus
//  sur le chemin de décision : l'ancien routeur par embeddings + arbitre a été retiré au profit du modèle maison.)
import { CATEGORIES } from "./routage-exemples.js";

// Règles courtes, données à l'arbitre seulement pour les catégories en lice
export const REGLES = {
  conversation: "bavardage, humeur, salutations, remerciements",
  explication: "expliquer une notion ou le fonctionnement de quelque chose",
  redaction: "travailler un texte : lettre, CV, annonce, correction, reformulation",
  creatif: "poème, histoire, blague, chanson, slogan, noms ou titres à inventer",
  code: "tout ce qui touche à la programmation (écrire, corriger, expliquer du code, SQL, git, regex, CSS…)",
  raisonnement: "problème à résoudre par étapes : calcul en situation, probabilités, logique, équation, énigme",
  traduction: "traduire, ou demander comment se dit, s'écrit ou ce que veut dire un mot dans une langue",
  resume: "résumer, synthétiser, extraire l'essentiel",
  actualite: "la réponse dépend d'informations récentes (personne en poste, résultat, prix, actualité, météo à venir)",
  conseil: "conseils pratiques (santé, argent, cuisine, voyage, relations, choix)",
  minuteur: "lancer un minuteur, un rappel ou un compte à rebours",
  message: "préparer un mail ou un SMS à envoyer à une personne ou un organisme précis",
  agenda: "ajouter un rendez-vous ou un événement à l'agenda",
  appli: "un jeu, un quiz, un simulateur, une calculatrice, un générateur ou un outil interactif à utiliser",
  image: "créer ou dessiner un visuel (image, logo, illustration, affiche)",
};
/** Le message est-il une SUITE de la conversation (« oui », « et en anglais ? », « plus court ») plutôt qu'une nouvelle demande ? */
export function estSuite(q) {
  const n = normaliser(q), mots = n.split(" ").filter(Boolean);
  return mots.length <= 2 || /^(et|oui|non|ok|okay|d accord|vas y|plus|moins|encore|pareil|idem|aussi|mais|alors|pourquoi|comment ca|refais|recommence|continue|en (?:anglais|francais|espagnol|allemand|plus|moins))\b/.test(n) || /\b(le|la|les|lui|ca|cela|celui|celle|ceux|ce texte|cette|ces|son|sa|ses)\s*$/.test(n);
}
const FICHIER_RE = /\b(?:en|au format|format|version|fichier|sous forme de)\s+(?:pdf|word|world|docx|doc|excel|exel|xlsx|xls|csv|powerpoint|power point|pptx|odt|ods|txt|rtf|markdown|md|json|xml|html)\b|\b(?:exporte|telecharge|convertis|transforme)\b[^.?!]{0,30}\b(?:pdf|word|excel|docx|xlsx|csv|pptx)\b/;
const VISUEL_RE = /\b(?:image|images|photo|photos|dessin|dessine|illustration|logo|affiche|portrait|paysage|visuel|tableau peint|peinture|aquarelle|croquis|realiste|manga|cartoon|style|fond d ecran|wallpaper|picture)\b/;
export const normaliser = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9%€$]+/g, " ").trim();
export const cosinus = (a, b) => { let s = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return x && y ? s / Math.sqrt(x * y) : 0; };
// Vecteurs compacts : 1 octet par dimension (assez précis pour comparer des sens, 4 fois plus léger à garder)
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
const deb64 = (t) => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
export const compresser = (v) => { let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); m = m || 1; const q = new Int8Array(v.length); v.forEach((x, i) => { q[i] = Math.round((x / m) * 127); }); return { m, b: b64(new Uint8Array(q.buffer)) }; };
export const decompresser = (c) => Array.from(new Int8Array(deb64(c.b).buffer), (x) => (x / 127) * c.m);

/** Les catégories les plus proches d'un vecteur, avec leur part du vote (pondérée par la ressemblance). */
export function voisins(v, banque, k = 12) {
  const proches = banque.map((b) => [cosinus(v, b.v), b.c]).sort((a, c) => c[0] - a[0]).slice(0, k);
  const sc = {}; for (const [s, c] of proches) sc[c] = (sc[c] || 0) + Math.exp(s * 20);
  const tot = Object.values(sc).reduce((a, b) => a + b, 0) || 1;
  return { top: proches[0] ? proches[0][0] : 0, cats: Object.entries(sc).sort((a, b) => b[1] - a[1]).map(([c, x]) => ({ c, part: x / tot })) };
}
/** Consigne de l'arbitre, limitée aux catégories en lice. */
export function consigneArbitre(cats) {
  return "Classe la demande d'un utilisateur d'assistant IA dans UNE de ces catégories. Réponds uniquement par le nom de la catégorie.\n"
    + cats.map((c) => "- " + c + " : " + (REGLES[c] || CATEGORIES[c]?.desc || "")).join("\n");
}
export function lireCategorie(t, permises) { const s = String(t || "").toLowerCase(); return permises.filter((c) => s.includes(c)).sort((a, b) => s.indexOf(a) - s.indexOf(b))[0] || null; }
/** Décision finale à partir d'une catégorie. */
export function decision(cat, extra = {}) { const k = CATEGORIES[cat]; if (!k) return null; return { cat, f: k.f, niveau: k.niveau, web: !!k.web, action: k.action || null, ...extra }; }

export class RouteurSens {
  /**
   * embed(textes) -> Promise<number[][]> | null ; arbitre(messages) -> Promise<string> | null
   * stock : { lire(cle), ecrire(cle, valeur) } (localStorage par défaut) ; exemplesAppris : [[phrase, catégorie]…]
   */
  constructor({ stock = null, modele = "local", modeleLocal = false, modeleOpt = null } = {}) {
    this.modele = modele; this.stock = stock; this.memo = new Map();
    this.modeleLocal = modeleLocal; this.modeleOpt = modeleOpt; this._classeur = null; this._last = null;
    // ONNAÏA_ROUTEUR local : chargé paresseusement, en tâche de fond. Tant qu'il n'est pas prêt, le filet mots-clés route.
    if (modeleLocal) { try { import("./routeur-modele.js").then((m) => { this._classeur = m.creerClasseurLocal(modeleOpt || {}); this._classeur.amorcer(); }).catch(() => {}); } catch {} }
  }
  _noter(q, cat) { if (q && cat) this._last = { texte: q, cat }; }
  _lire(k, d) { try { const v = this.stock && this.stock.lire(k); return v == null ? d : v; } catch { return d; } }
  _ecrire(k, v) { try { this.stock && this.stock.ecrire(k, v); } catch {} }
  /** Pré-chargement du modèle (compatibilité : l'ancien pré-calcul relais a été retiré). */
  async preparer() { try { this._classeur && this._classeur.amorcer && this._classeur.amorcer(); } catch {} return null; }
  /** Retient un exemple approuvé (👍, comparaison gagnée) pour les prochains entraînements du modèle maison. */
  apprendre(phrase, cat) {
    const t = String(phrase || "").trim(); if (!t || t.length > 300 || !CATEGORIES[cat]) return;
    const l = this._lire("routeur_appris", []).filter((x) => x[0] !== t); l.push([t, cat]); this._ecrire("routeur_appris", l.slice(-500));
  }
  /** -> { cat, f, niveau, web, action, source, ms, confiance } ou null */
  async decider(texte, { precedent = "" } = {}) {
    const t0 = Date.now(), q = String(texte || "").trim(); if (!q) return null;
    const suite = !!precedent && estSuite(q);
    const cle = normaliser(q) + (suite ? " | " + normaliser(precedent).slice(0, 80) : "");
    if (this.memo.has(cle)) { const d = this.memo.get(cle); this._noter(q, d.cat); return { ...d, source: "memo", ms: 0 }; }
    // 3.7.2 : « Donne-le-moi en PDF », « mets-le en Word » : un fichier à produire, jamais une image (journal : classé « image »)
    if (FICHIER_RE.test(normaliser(q)) && !VISUEL_RE.test(normaliser(q))) { this._noter(q, "redaction"); return decision("redaction", { source: "regle", confiance: 1, ms: 0 }); }
    // ONNAÏA_ROUTEUR (modèle maison local) : seul routeur, dès qu'il est chargé.
    if (this._classeur && this._classeur.pret()) {
      try {
        const catAv = precedent && this._last && this._last.texte === String(precedent).trim() ? this._last.cat : "";
        const m = await this._classeur.classer(q, { precedent: precedent || "", catAvant: catAv });
        if (m && m.conf >= 0.6) {
          let c = m.cat;
          if (c === "image" && !VISUEL_RE.test(normaliser(q)) && !VISUEL_RE.test(normaliser(precedent || ""))) c = null; // « image » seulement si un visuel est évoqué
          if (c) { this._noter(q, c); return this._garder(cle, decision(c, { source: "modele", confiance: m.conf, ms: Date.now() - t0 })); }
        }
      } catch {}
    }
    // Modèle pas encore chargé (court, une seule fois) ou hésitation : null -> l'appli garde son réglage par défaut.
    return null;
  }
  _garder(cle, d) { if (d) { this.memo.set(cle, d); if (this.memo.size > 500) this.memo.delete(this.memo.keys().next().value); } return d; }
}
