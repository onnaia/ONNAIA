// ONNAÏA 3.7 — REGISTRE UNIQUE « Mes créations » : tout ce que les métiers produisent avec leurs outils (documents, fichiers,
// tableaux, code, mini-applis, images…), avec versions, métier et outil utilisés. Tout reste sur l'appareil (localStorage).
// Migration douce : les créations du studio (onnaia_studio) et les documents (onnaia_docs) ne sont ni copiés ni modifiés :
// ils sont lus et montrés dans le même registre, à côté des nouvelles créations.

import { signalerPlein } from "./espace.js";
const CLE = "onnaia_creations", MAX_VERSIONS = 12, MAX_CONTENU = 60000;
const lireJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch { return d; } };

export const TYPES = {
  document: { nom: "Document", ic: "document" }, fichier: { nom: "Fichier", ic: "telecharger" }, tableau: { nom: "Tableau", ic: "graphique" },
  code: { nom: "Code", ic: "code" }, appli: { nom: "Mini-appli", ic: "appli" }, image: { nom: "Image", ic: "image" },
  video: { nom: "Vidéo", ic: "video" }, musique: { nom: "Musique", ic: "casque" },
};
export const nomType = (t) => (TYPES[t] || TYPES.document).nom;

export function lire() { const l = lireJSON(CLE, []); return Array.isArray(l) ? l.filter((x) => x && x.id && Array.isArray(x.versions) && x.versions.length) : []; }
// 3.9.0 : plus aucun allègement silencieux. Plus de place → rien n'est effacé, l'utilisateur est prévenu (espace.js)
// et la nouvelle création n'est pas enregistrée (elle reste visible dans la conversation).
function ecrire(l) {
  try { localStorage.setItem(CLE, JSON.stringify(l)); return true; } catch {}
  signalerPlein("creations");
  return false;
}
const nouvelId = () => "cr" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const titreDe = (texte, defaut = "Sans titre") => {
  // 3.7.2 : un vrai titre (le 1er titre Markdown, sinon la 1re ligne utile), jamais « Voici ton budget du mois : » ni une ligne de tableau
  const brut = String(texte || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 12);
  const propre = (x) => x.replace(/^#+\s*|[*_`>|]/g, "").replace(/\s{2,}/g, " ").trim();
  const intro = (x) => /^(?:voici|voila|voilà|bien s[uû]r|d'accord|parfait|super|ok|tr[eè]s bien|avec plaisir|je te propose|ci-dessous)\b/i.test(x) || /:\s*$/.test(x);
  const vide0 = (x) => /^(?:\[[^\]]*\]\s*)+$/.test(propre(x)) || /^(?:nom|prenom|prénom|nom prénom|nom prenom)$/i.test(propre(x));
  const h = brut.find((x) => /^#{1,3}\s+\S/.test(x) && !intro(propre(x)) && !vide0(x));
  const obj = brut.find((x) => /^\**objet\s*:/i.test(x)); /* lettre, mail, courrier : l'objet est le meilleur titre */
  if (obj) return propre(obj).slice(0, 70);
  const vide = (x) => /^(?:\[[^\]]*\]\s*)+$/.test(propre(x)) || /^(?:nom|prenom|prénom|nom prénom|nom prenom)$/i.test(propre(x));
  const kT = brut.findIndex((x) => /^\|/.test(x));
  const l = h || brut.find((x, k) => (kT < 0 || k < kT) && !/^\|/.test(x) && !/^-{3,}$/.test(x) && !intro(propre(x)) && !vide(x) && propre(x).length >= 3);
  const t = l ? propre(l) : "";
  if (t) return t.slice(0, 70);
  const l2 = brut.find((x) => !/^\|/.test(x) && !/^-{3,}$/.test(x));
  const f = (l2 ? propre(l2).replace(/\s*:\s*$/, "") : "").replace(/^(?:voici|voilà|voila)\s+(?:(?:ton|ta|tes|votre|vos|le|la|les|l'|un|une|des)\s*)?/i, "");
  return (f.charAt(0).toUpperCase() + f.slice(1)).slice(0, 70) || defaut;
};

/** Ajoute une création. o = { type, titre, contenu, conv, msg, metier, skill, ref, extra } -> la création */
export function ajouter(o = {}) {
  const l = lire(), now = Date.now();
  const v = { t: now, contenu: String(o.contenu || "").slice(0, MAX_CONTENU), ...(o.ref ? { ref: o.ref } : {}) };
  const x = { id: nouvelId(), type: TYPES[o.type] ? o.type : "document", titre: String(o.titre || titreDe(o.contenu)).slice(0, 70), d: now, maj: now,
    conv: o.conv ?? null, msg: o.msg ?? null, metier: o.metier || null, skill: o.skill || null, ...(o.extra ? { extra: o.extra } : {}), versions: [v] };
  l.unshift(x); return ecrire(l) ? x : null;
}
/** Nouvelle version d'une création existante (la discussion l'a modifiée). -> la création, ou null */
export function nouvelleVersion(id, contenu, meta = {}) {
  const l = lire(), x = l.find((y) => y.id === id); if (!x) return null;
  const c = String(contenu || "").slice(0, MAX_CONTENU), der = x.versions[x.versions.length - 1];
  if (der && der.contenu === c && !meta.ref) return x;                    // rien n'a changé
  x.versions.push({ t: Date.now(), contenu: c, ...(meta.ref ? { ref: meta.ref } : {}) }); x.versions = x.versions.slice(-MAX_VERSIONS);
  x.maj = Date.now(); if (meta.titre) x.titre = String(meta.titre).slice(0, 70); if (meta.msg != null) x.msg = meta.msg;
  if (meta.metier) x.metier = meta.metier; if (meta.skill) x.skill = meta.skill;
  l.splice(l.indexOf(x), 1); l.unshift(x); return ecrire(l) ? x : null;
}
export const versionCourante = (x, n = null) => (x && x.versions ? x.versions[n == null ? x.versions.length - 1 : Math.max(0, Math.min(n, x.versions.length - 1))] : null);
export function supprimer(id) { const l = lire(); const k = l.findIndex((x) => x.id === id); if (k < 0) return false; l.splice(k, 1); return ecrire(l); }
export const trouver = (id) => lire().find((x) => x.id === id) || null;
/** Dernière création d'une conversation (pour la mettre à jour quand la discussion continue). */
export const derniereDe = (conv, type = null) => lire().find((x) => x.conv === conv && (!type || x.type === type)) || null;
export const deLaConversation = (conv) => lire().filter((x) => x.conv === conv);

/** Une demande qui MODIFIE la création précédente (« plus court », « ajoute… », « corrige… ») plutôt qu'en créer une autre. */
export function estModification(texte) {
  const n = String(texte || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  return /^(?:et )?(?:ajoute|ajouter|rajoute|enleve|retire|supprime|modifie|change|corrige|raccourcis|rallonge|developpe|reformule|remplace|mets|met|ameliore|refais|adapte|rends|reecris|traduis le|traduis la|simplifie|precise|complete|garde|transforme le|transforme la)\b|^(?:plus|moins) (?:court|long|formel|simple|detaille|chaleureux|professionnel)|\b(?:dans (?:le|la|mon|ma) (?:cv|lettre|document|tableau|planning|fiche|mail|courrier|devis|facture))\b/.test(n);
}

/** 3.7.2 : la réponse est-elle vraiment un document (et pas une question pour en savoir plus avant de l'écrire) ? */
export function estUneVraieCreation(texte) {
  const t = String(texte || "").trim();
  if (!t) return false;
  const lignes = t.split("\n").map((x) => x.trim()).filter(Boolean);
  const qs = lignes.filter((x) => /\?\s*\**\s*$/.test(x)).length, titres = lignes.filter((x) => /^#{1,4}\s/.test(x)).length;
  const n = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const demandeInfos = /\b(?:quelles? (?:sont|est)|peux-tu|pourrais-tu|pouvez-vous|pourriez-vous|j'ai besoin|il me faut|merci de (?:me )?(?:preciser|donner|indiquer)|dis-moi|donne-moi|indique-moi|precise-moi|avant de (?:commencer|rediger|creer|faire))\b[^\n]{0,160}\b(?:informations?|details?|precisions?|elements?|renseignements?|questions?|ton nom|tes coordonnees|ton experience|ton parcours|le poste|savoir)\b/.test(n.slice(0, 600));
  if (lignes.length && qs / lignes.length >= 0.3) return false;
  if (demandeInfos && (t.match(/\?/g) || []).length >= 1 && titres < 2 && t.length < 2500) return false;
  if (qs >= 3 && titres === 0 && t.length < 1500) return false;
  return true;
}

/**
 * Registre complet pour « Mes créations » : nouvelles créations + studio + documents (migration douce, sans copie).
 * -> [{ id, type, titre, d, source: "onnaia"|"studio"|"document", metier, skill, nv (nombre de versions), ref, err }] du plus récent au plus ancien
 */
export function registre() {
  const vig = (t, r) => ((t === "image" || t === "video") && r ? r : null); // 3.9.4 : réf. du fichier pour la miniature (images et vidéos)
  const propres = lire().map((x) => ({ id: x.id, type: x.type, titre: x.titre, d: x.maj || x.d, source: "onnaia", metier: x.metier, skill: x.skill, nv: x.versions.length, conv: x.conv, thumb: vig(x.type, (x.versions[x.versions.length - 1] || {}).ref) }));
  const studio = (lireJSON("onnaia_studio", []) || []).filter((h) => h && h.id && !h.err).map((h) => ({ id: "studio:" + h.id, type: TYPES[h.type] ? h.type : "image", titre: String(h.prompt || "Création du studio").slice(0, 70), d: h.t || 0, source: "studio", metier: "Directeur artistique", skill: h.via ? String(h.via).replace(/\s*\(ta clé\)/, "") : null, nv: 1, ref: h.id, thumb: vig(TYPES[h.type] ? h.type : "image", h.mediaId) }));
  const docs = (lireJSON("onnaia_docs", []) || []).filter((d) => d && d.id).map((d) => ({ id: "doc:" + d.id, type: "document", titre: titreDe(d.texte, "Document sans titre"), d: d.d || 0, source: "document", metier: null, skill: null, nv: 1, ref: d.id }));
  return [...propres, ...studio, ...docs].sort((a, b) => (b.d || 0) - (a.d || 0));
}
/** Recherche et filtre par type ; q est cherché dans le titre, le métier et l'outil. */
export function filtrer(l, q = "", type = "") {
  const n = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const mots = n(q).split(/\s+/).filter(Boolean);
  return l.filter((x) => (!type || x.type === type) && mots.every((m) => n(x.titre + " " + (x.metier || "") + " " + (x.skill || "") + " " + nomType(x.type)).includes(m)));
}
