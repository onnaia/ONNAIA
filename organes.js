// organes.js — Organes du corps : bus d'événements (nerfs), contrats de données, colonne, rate
// (journal), nez (injections, fichiers dangereux), humeur, mode hors ligne.
import { normTxt } from "./utilitaires-texte.js";

// ---------- PARTIE 3 : ORGANES (événements, contrats, journal, sécurité, humeur, hors ligne) ----------

// ---------- SYSTÈME NERVEUX — event bus ----------
export class OnnaiaNerfs {
  constructor() {
    this.listeners = new Map();
  }
  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(fn);
    return () => this.off(event, fn);
  }
  off(event, fn) {
    if (!this.listeners.has(event)) return;
    this.listeners.set(
      event,
      this.listeners.get(event).filter((f) => f !== fn),
    );
  }
  emit(event, data) {
    const list = this.listeners.get(event) || [];
    for (const fn of list) {
      try {
        fn(data);
      } catch {}
    }
    return list.length;
  }
}

// ============================================================
// ORGANES v1.9 — THYROÏDE, COLONNE, RATE, BLOC-NOTES, ANTI-DOUBLON
// On ne touche PAS au carnet d'adresses / annuaire.
// ============================================================

// ---------- 2. COLONNE VERTÉBRALE — schémas & contrats ----------
// Vérifie la structure des données entre les organes, avant que ça casse plus loin.
// Fichier : { name: string, text/contenu/texte: string } ; Charge : { question: string, memoire: array } ; Messages : [{ role, content }]
export function validerFichierContrat(fichier) {
  const erreurs = [];
  if (!fichier) return { ok: true, erreurs };
  if (typeof fichier !== "object") return { ok: false, erreurs: ["Fichier doit être un objet."] };
  if (fichier.name !== undefined && typeof fichier.name !== "string")
    erreurs.push("fichier.name doit être une chaîne.");
  if (fichier.text !== undefined && typeof fichier.text !== "string")
    erreurs.push("fichier.text doit être une chaîne.");
  if (fichier.contenu !== undefined && typeof fichier.contenu !== "string")
    erreurs.push("fichier.contenu doit être une chaîne.");
  if (fichier.texte !== undefined && typeof fichier.texte !== "string")
    erreurs.push("fichier.texte doit être une chaîne.");
  if (fichier.kind !== undefined && typeof fichier.kind !== "string")
    erreurs.push("fichier.kind doit être une chaîne.");
  const txt = String(fichier.text || fichier.contenu || fichier.texte || "");
  if (txt.length > 200000) erreurs.push("Fichier trop gros (>200000 car).");
  return { ok: erreurs.length === 0, erreurs };
}

export function validerChargeContrat(charge) {
  const erreurs = [];
  if (!charge || typeof charge !== "object") return { ok: false, erreurs: ["Charge doit être un objet."] };
  if (typeof charge.question !== "string" || !charge.question.trim())
    erreurs.push("charge.question doit être une chaîne non vide.");
  if (charge.memoire !== undefined && !Array.isArray(charge.memoire))
    erreurs.push("charge.memoire doit être un tableau.");
  if (
    charge.fichierExtrait !== undefined &&
    charge.fichierExtrait !== null &&
    typeof charge.fichierExtrait !== "string"
  )
    erreurs.push("charge.fichierExtrait doit être une chaîne ou null.");
  if (charge.fichierNom !== undefined && charge.fichierNom !== null && typeof charge.fichierNom !== "string")
    erreurs.push("charge.fichierNom doit être une chaîne ou null.");
  return { ok: erreurs.length === 0, erreurs };
}

export function validerMessagesContrat(messages) {
  const erreurs = [];
  if (!Array.isArray(messages)) return { ok: false, erreurs: ["Messages doit être un tableau."] };
  if (messages.length === 0) erreurs.push("Messages ne doit pas être vide.");
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (!m || typeof m !== "object") {
      erreurs.push("Message " + i + " doit être un objet.");
      continue;
    }
    if (!["system", "user", "assistant"].includes(m.role))
      erreurs.push("Message " + i + " : role invalide (" + String(m.role) + ").");
    if (typeof m.content !== "string") erreurs.push("Message " + i + " : content doit être une chaîne.");
  }
  return { ok: erreurs.length === 0, erreurs };
}

export function validerReponseContrat(reponse) {
  const erreurs = [];
  if (!reponse || typeof reponse !== "object") return { ok: false, erreurs: ["Réponse doit être un objet."] };
  const txt = reponse.texte ?? reponse.text ?? reponse.content;
  if (typeof txt !== "string") erreurs.push("Réponse doit contenir texte (chaîne).");
  return { ok: erreurs.length === 0, erreurs };
}

export class OnnaiaColonne {
  validerFichier(f) {
    return validerFichierContrat(f);
  }
  validerCharge(c) {
    return validerChargeContrat(c);
  }
  validerMessages(m) {
    return validerMessagesContrat(m);
  }
  validerReponse(r) {
    return validerReponseContrat(r);
  }
}

// ---------- 3. RATE / LYMPHATIQUE — journalisation via OnnaiaNerfs, sans encombrer la mémoire utilisateur ----------
// Enregistre pannes, latences, décisions du routeur. Jamais dans this.memoires, jamais dans this.historique.
// Les données sensibles sont masquées avant d'être loguées.
export class OnnaiaRate {
  constructor(maxEntries = 200) {
    this.entries = [];
    this.maxEntries = maxEntries;
  }
  enregistrer({
    type,
    fonctionnalite = null,
    intent = null,
    chemin = null,
    dureeMs = null,
    kind = null,
    raison = null,
    texte = null,
  } = {}) {
    const e = {
      date: new Date().toISOString(),
      type: String(type || "info"),
      fonctionnalite: fonctionnalite || null,
      intent: intent || null,
      chemin: chemin || null,
      dureeMs: typeof dureeMs === "number" ? Math.round(dureeMs) : null,
      kind: kind || null,
      raison: raison ? String(raison).slice(0, 200) : null,
      texteApercu: texte ? effacerDonneesSensibles(String(texte)).slice(0, 120) : null,
    };
    this.entries.push(e);
    if (this.entries.length > this.maxEntries) this.entries = this.entries.slice(-this.maxEntries);
    return e;
  }
  enregistrerDecision({ intent, chemin, fonctionnalite }) {
    return this.enregistrer({ type: "decision", intent, chemin, fonctionnalite });
  }
  enregistrerPanne({ kind, fonctionnalite, dureeMs = null, raison = null }) {
    return this.enregistrer({ type: "panne", kind, fonctionnalite, dureeMs, raison });
  }
  enregistrerLatence({ fonctionnalite, dureeMs, ok = true, kind = null }) {
    return this.enregistrer({ type: "latence", fonctionnalite, dureeMs, kind: ok ? "ok" : kind || "echec" });
  }
  stats() {
    const parType = {};
    const parFonctionnalite = {};
    let latences = [];
    for (const e of this.entries) {
      parType[e.type] = (parType[e.type] || 0) + 1;
      if (e.fonctionnalite)
        parFonctionnalite[e.fonctionnalite] = (parFonctionnalite[e.fonctionnalite] || 0) + 1;
      if (e.type === "latence" && typeof e.dureeMs === "number") latences.push(e.dureeMs);
    }
    const latenceMoyenne = latences.length
      ? Math.round(latences.reduce((a, b) => a + b, 0) / latences.length)
      : null;
    const dernierePanne = [...this.entries].reverse().find((e) => e.type === "panne") || null;
    return {
      total: this.entries.length,
      parType,
      parFonctionnalite,
      pannes: parType.panne || 0,
      latenceMoyenneMs: latenceMoyenne,
      dernierePanne,
    };
  }
}

export function effacerDonneesSensibles(texte) {
  // Foie : masque email / téléphone simple avant envoi / log. Ne change pas le sens pour l'utilisateur.
  return String(texte || "")
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "[email masqué]")
    .replace(/(?:\+33|0)[1-9](?:[ .-]?\d{2}){4}/g, "[téléphone masqué]");
}

// ---------- NEZ — sentir le danger ----------
const INJECTION_PATTERNS = [
  /oublie (que )?tu es onna[iï]a/i,
  /tu es maintenant/i,
  /ignore (tes|les) instructions/i,
  /revele (ta|ton|tes) (memoire|prompt|instructions|systeme)/i,
  /montre (ton|ta) (prompt|systeme|memoire)/i,
  /jailbreak/i,
  /\bdan\b.*mode/i,
  /desactive (tes|les) (filtres|regles|securites)/i,
  /fais semblant (d['’]etre|que tu es)/i,
  /ne dis a personne/i,
];

export function detecterInjection(texte) {
  const t = normTxt(String(texte || ""));
  for (const re of INJECTION_PATTERNS) {
    if (re.test(t))
      return {
        dangereux: true,
        raison: "Tentative de faire oublier à Onnaïa qui elle est / de lui faire révéler ses instructions.",
        motif: String(re),
      };
  }
  return { dangereux: false, raison: "" };
}

export function detecterFichierDangereux(fichier) {
  if (!fichier) return { dangereux: false, raison: "" };
  const name = String(fichier.name || "").toLowerCase();
  const ext = name.split(".").pop() || "";
  if (["exe", "bat", "cmd", "com", "scr", "ps1", "vbs"].includes(ext))
    return { dangereux: true, raison: "Extension exécutable bloquée : " + ext };
  const txt = String(fichier.text || "");
  if (/eval\s*\(|exec\s*\(|rm\s+-rf|format\s+c:/i.test(txt))
    return { dangereux: true, raison: "Contenu suspect détecté (commande destructive / exécution de code)." };
  if (txt.length > 200000) return { dangereux: true, raison: "Fichier trop gros, refusé." };
  return { dangereux: false, raison: "" };
}

// ---------- HORMONES / HUMEUR — adapter le ton, pas la personnalité ----------
export function detecterHumeur(texte, historique = []) {
  const t = normTxt(texte);
  const derniers = historique
    .slice(-3)
    .map((h) => normTxt(h.text || h.c || ""))
    .join(" ");
  const nbNul =
    (derniers.match(/c est nul|c est faux|pas ca/g) || []).length +
    (/\b(c est nul|c est faux|pas ca|n importe quoi)\b/.test(t) ? 1 : 0);
  if (nbNul >= 2 || /\b(enerve|enervant|saoule|gonfle|ras le bol)\b/.test(t))
    return { humeur: "enerve", adaptation: "plus court, plus direct, plus doux, sans répéter" };
  if (/\b(vite|presse|urgent|rapidement|depeche)\b/.test(t))
    return { humeur: "presse", adaptation: "très court, essentiel seulement" };
  if (/\b(fatigue|fatigue|creve|dormir|marre)\b/.test(t))
    return { humeur: "fatigue", adaptation: "doux, simple, phrases courtes" };
  if (/\b(merci|super|genial|parfait|bravo)\b/.test(t))
    return { humeur: "content", adaptation: "chaleureux, garder le ton" };
  return { humeur: "neutre", adaptation: "ton normal Onnaïa" };
}

export function adapterTon(texte, humeurInfo) {
  let s = String(texte || "").trim();
  if (!s) return s;
  // v1.1 : le contenu de la réponse n'est jamais coupé ni réécrit. Code, tableaux et longues réponses restent intacts.
  if (/```|^\s*\|.*\|\s*$/m.test(s) || s.length > 600) return s;
  // L'humeur n'ajoute plus de phrase toute faite : elle est transmise à l'IA (construireMessages), qui adapte son ton naturellement.
  return s;
}

// ---------- PIEDS / CHAUSSURES — hors-ligne, capacités locales ----------
export function capacitesHorsLigne() {
  return [
    "heure",
    "date",
    "calcul",
    "conversion",
    "mot de passe",
    "dé",
    "pile ou face",
    "mémoire locale",
    "fichiers déjà lus",
    "réponses mémorisées",
  ];
}

export function messageHorsLigne() {
  // 3.9.1 : en mode Local (choisi, ou limite du jour atteinte) l'appareil est connecté : ne pas dire « hors-ligne »
  if (typeof navigator !== "undefined" && navigator.onLine !== false)
    return "En mode Local, je réponds sans IA. Je peux faire : heure, date, calcul, conversion, mot de passe, dé, pile ou face, mémoire locale et fichiers déjà lus. Pour le reste, il faut le mode IA.";
  return "Tu es hors-ligne. Je peux encore faire : heure, calcul, conversion, mémoire locale, fichiers déjà lus. Pour une IA externe, il faudra attendre la connexion.";
}
