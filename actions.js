// ONNAÏA — actions : Onnaïa prépare, l'utilisateur valide dans SES applis (messagerie, SMS, agenda, plans, téléphone).
// Aucun accès à ses comptes : on ouvre seulement des liens standard (mailto:, sms:, tel:, plans) ou un fichier d'agenda (.ics)
// créé sur l'appareil. Fonctions pures, testables sans navigateur.
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, " ").replace(/\s+/g, " ").trim();
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const TEL = /(?:\+\d{1,3}[\s.-]?)?(?:\(?0\)?[\s.-]?)?\d(?:[\s.-]?\d{2}){4}\b|\+\d{8,15}\b/;

/** Quelle action l'utilisateur demande-t-il ? -> { type, ... } ou null. Prudent : en cas de doute, ce n'est pas une action. */
export function detecterAction(texte) {
  const brut = String(texte || "").trim(), n = norm(brut);
  if (!n || n.length > 600) return null;
  // Une question sur le sujet n'est pas une demande d'action (« comment écrire un mail ? », « c'est quoi un .ics ? »)
  if (/^(comment|pourquoi|c est quoi|qu est ce|est ce que|quel|quelle|quels|quelles)\b/.test(n) && !/^comment (?:aller|me rendre|je vais|on va) (?:a|au|aux|jusqu|vers|chez)\b/.test(n)) return null;
  // Itinéraire
  let m = n.match(/^(?:(?:donne|montre|trouve|calcule|lance|ouvre)(?:[- ]moi)? )?(?:l |un |mon )?(?:itineraire|trajet|chemin|route|gps)(?: pour aller)? (?:vers|a|au|aux|jusqu a|jusqu au|pour|en direction de|de chez moi a)\s+(.{2,120})$/)
    || n.match(/^(?:comment (?:aller|me rendre|je vais) |emmene[- ]moi |guide[- ]moi |va |aller )(?:vers |a |au |aux |jusqu a |jusqu au )?(.{2,120})$/);
  if (m) {
    let dest = brut.slice(brut.length - m[1].length).replace(/[?.!]+$/, "").trim(), mode = "";
    const mm = norm(dest).match(/\s(a pied|en voiture|en velo|a velo|en transports?(?: en commun)?|en bus|en metro|en train)$/);
    if (mm) { mode = /pied/.test(mm[1]) ? "marche" : /velo/.test(mm[1]) ? "velo" : /voiture/.test(mm[1]) ? "voiture" : "transports"; dest = dest.slice(0, dest.length - mm[1].length - 1).trim(); }
    if (dest.length >= 2) return { type: "itineraire", destination: dest, ...(mode ? { mode } : {}) };
  }
  // Appel
  m = n.match(/^(?:appelle|telephone a|telephone au|compose|appeler)\s+(?:le\s+)?(.{2,60})$/);
  if (m) { const t = brut.match(TEL); if (t) return { type: "appel", numero: t[0].replace(/[\s.-]/g, "") }; }
  // Agenda (pas les minuteurs : « rappelle-moi dans 20 minutes » reste un minuteur)
  if (/\b(ajoute|ajouter|mets|mettre|note|noter|inscris|programme|cree|creer|planifie|enregistre)\b.*\b(agenda|calendrier|rendez[- ]vous|rdv|evenement|reunion)\b/.test(n)
    || /^(?:ajoute|mets|note|cree|programme)(?:[- ]moi)?\s+(?:un |une |le |la |mon |ma )?(?:rendez[- ]vous|rdv|reunion|evenement|dentiste|medecin|anniversaire)\b/.test(n))
    return { type: "agenda" };
  // SMS
  if (/^(?:envoie|envoyer|ecris|ecrire|redige|rediger|prepare|preparer|fais|faire)(?:[- ]moi| lui| leur)?\s+(?:un |une |le |mon )?(?:sms|texto|message texte|petit message)\b/.test(n)
    || /^(?:envoie|ecris|dis)(?:[- ]lui)?\s+(?:a|au)\s+.{1,40}\s+(?:par sms|en sms|un sms|un texto)\b/.test(n))
    return { type: "sms", numero: (brut.match(TEL) || [""])[0].replace(/[\s.-]/g, "") };
  // Mail
  if (/^(?:envoie|envoyer|ecris|ecrire|redige|rediger|prepare|preparer|fais|faire|compose)(?:[- ]moi| lui| leur)?\s+(?:un |une |le |mon |ma )?(?:mail|e[- ]?mail|courriel|message (?:a|pour) )/.test(n)
    || /^(?:reponds|repondre)(?:[- ]lui)? (?:a|au) (?:ce |cet |son )?(?:mail|e[- ]?mail|courriel)\b/.test(n))
    return { type: "mail", destinataire: (brut.match(EMAIL) || [""])[0] };
  return null;
}

/**
 * 3.6.3 (A-1, A-2) : la phrase DIT-ELLE vraiment qu'il faut préparer un message ou un rendez-vous ? Le routeur par le sens
 * peut se tromper (« Traduis en anglais : … » pris pour un mail, « planning de la semaine » pris pour un rendez-vous) :
 * Onnaïa ne prépare un mail, un SMS ou un événement que si la demande le dit. type : "message" | "agenda".
 */
export function actionExplicite(texte, type) {
  const n = norm(texte);
  if (!n) return false;
  // Traduire, résumer, corriger, reformuler… : c'est le travail demandé, pas un envoi
  if (/^(?:(?:peux|pourrais)[- ]tu |tu peux |merci de |stp |svp )?(?:traduis|traduire|traduction|traduit|resume|resumer|resumes|corrige|corriger|reformule|reformuler|relis|relire|ameliore|ameliorer|explique|expliquer)\b/.test(n)) return false;
  if (type === "message") return /\b(e ?mails?|mails?|courriels?|sms|textos?)\b/.test(n)
    || /\b(?:ecris|ecrire|envoie|envoyer|envoies|redige|rediger|reponds|repondre)(?: lui| leur)? (?:un (?:mot|message|petit message) )?(?:a|au|aux|pour) (?!propos)\S/.test(n);
  if (type === "agenda") {
    const ajout = /\b(ajoute|ajouter|mets|mettre|note|noter|inscris|inscrire|cree|creer|enregistre|planifie|programme)\b.*\b(agenda|calendrier|rendez[- ]vous|rdv|evenement|reunion)\b/.test(n)
      || /\b(dans|a|sur) (?:mon|ma|l) ?(agenda|calendrier)\b/.test(n) || /\brappelle[- ]moi\b/.test(n);
    const heure = /\b\d{1,2} ?h(?: ?\d{2})?\b|\b\d{1,2}:\d{2}\b|\bmidi\b|\bminuit\b/.test(n);
    const jour = /\b(aujourd hui|demain|apres[- ]demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|\d{1,2}[\/.-]\d{1,2}|\d{1,2} (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))\b/.test(n);
    // planning, programme, organisation de la semaine… : un texte organisé, sauf ajout demandé à l'agenda
    if (/\b(planning|programme|organisation|organiser|emploi du temps|plan de|semaine type)\b/.test(n) && !/\b(agenda|calendrier)\b/.test(n)) return false;
    return ajout || (heure && jour);
  }
  return false;
}

/** Lien qui ouvre la messagerie de l'appareil avec le mail prêt. */
export function lienMail({ destinataire = "", objet = "", corps = "" } = {}) {
  const p = [];
  if (objet) p.push("subject=" + encodeURIComponent(objet));
  if (corps) p.push("body=" + encodeURIComponent(corps));
  return "mailto:" + encodeURIComponent(String(destinataire || "").trim()).replace(/%40/g, "@") + (p.length ? "?" + p.join("&") : "");
}
/** Lien qui ouvre les SMS avec le texte prêt (« &body » pour iPhone, « ?body » pour Android). */
export function lienSms({ numero = "", texte = "", ios = false } = {}) {
  const num = String(numero || "").replace(/[^\d+]/g, "");
  return "sms:" + num + (texte ? (ios ? "&" : "?") + "body=" + encodeURIComponent(texte) : "");
}
export const lienAppel = (numero) => "tel:" + String(numero || "").replace(/[^\d+]/g, "");
/** Liens d'itinéraire vers les applis de cartes. */
export function liensItineraire(destination, mode = "") {
  const d = encodeURIComponent(String(destination || "").trim());
  const g = { marche: "walking", velo: "bicycling", voiture: "driving", transports: "transit" }[mode], a = { marche: "w", voiture: "d", transports: "r" }[mode];
  return {
    plans: "https://maps.apple.com/?daddr=" + d + (a ? "&dirflg=" + a : ""),
    google: "https://www.google.com/maps/dir/?api=1&destination=" + d + (g ? "&travelmode=" + g : ""),
    waze: "https://waze.com/ul?q=" + d + "&navigate=yes",
  };
}

// ---------- Agenda (.ics, norme iCalendar) ----------
const deux = (x) => String(x).padStart(2, "0");
const dateIcs = (d) => d.getFullYear() + deux(d.getMonth() + 1) + deux(d.getDate()) + "T" + deux(d.getHours()) + deux(d.getMinutes()) + "00";
const jourIcs = (d) => d.getFullYear() + deux(d.getMonth() + 1) + deux(d.getDate());
const echapIcs = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const plier = (l) => { const out = []; let s = l; while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74); } out.push(s); return out.join("\r\n"); };
/** Lit une date « AAAA-MM-JJ » ou « AAAA-MM-JJTHH:MM » (heure locale). -> Date ou null. */
export function lireDateLocale(v) {
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
  return isNaN(d) || d.getMonth() !== +m[2] - 1 ? null : d;
}
/** Vérifie et complète un événement proposé par l'IA. -> événement propre, ou null s'il est inutilisable. */
export function normaliserEvenement(e) {
  if (!e || typeof e !== "object") return null;
  const titre = String(e.titre || e.title || "").trim().slice(0, 120);
  const debut = lireDateLocale(e.debut || e.start);
  if (!titre || !debut) return null;
  const journee = !!e.journee || !/[T ]\d{2}:\d{2}/.test(String(e.debut || e.start || ""));
  let fin = lireDateLocale(e.fin || e.end);
  if (!fin || fin <= debut) fin = new Date(debut.getTime() + (journee ? 864e5 : 3600e3));
  const rappel = Number.isFinite(+e.rappelMinutes) && +e.rappelMinutes >= 0 && +e.rappelMinutes <= 10080 ? +e.rappelMinutes : (journee ? null : 30);
  return { titre, debut, fin, journee, lieu: String(e.lieu || e.location || "").trim().slice(0, 200), notes: String(e.notes || e.description || "").trim().slice(0, 1000), rappelMinutes: rappel };
}
/** Fichier .ics (un événement), créé sur l'appareil. */
export function creerIcs(evt, maintenant = new Date()) {
  const e = evt;
  const uid = "onnaia-" + maintenant.getTime().toString(36) + "-" + Math.random().toString(36).slice(2, 8) + "@onnaia-ai";
  const l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ONNAÏA//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", "UID:" + uid,
    "DTSTAMP:" + maintenant.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z"),
    e.journee ? "DTSTART;VALUE=DATE:" + jourIcs(e.debut) : "DTSTART:" + dateIcs(e.debut),
    e.journee ? "DTEND;VALUE=DATE:" + jourIcs(e.fin) : "DTEND:" + dateIcs(e.fin),
    "SUMMARY:" + echapIcs(e.titre)];
  if (e.lieu) l.push("LOCATION:" + echapIcs(e.lieu));
  if (e.notes) l.push("DESCRIPTION:" + echapIcs(e.notes));
  if (e.rappelMinutes !== null && e.rappelMinutes !== undefined) l.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + echapIcs(e.titre), "TRIGGER:-PT" + e.rappelMinutes + "M", "END:VALARM");
  l.push("END:VEVENT", "END:VCALENDAR");
  return l.map(plier).join("\r\n") + "\r\n";
}
/** Lien Google Agenda équivalent (pour ceux qui l'utilisent). */
export function lienGoogleAgenda(e) {
  const f = (d) => (e.journee ? jourIcs(d) : dateIcs(d));
  return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(e.titre) + "&dates=" + f(e.debut) + "/" + f(e.fin)
    + (e.lieu ? "&location=" + encodeURIComponent(e.lieu) : "") + (e.notes ? "&details=" + encodeURIComponent(e.notes) : "");
}
export const decrireEvenement = (e) => {
  const j = e.debut.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return j + (e.journee ? " (toute la journée)" : " de " + e.debut.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + " à " + e.fin.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }));
};

// ---------- Routines (« chaque matin, fais-moi un résumé de l'actualité ») ----------
const JOURS = { dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 };
/** Lit une demande de routine. -> { demande, heure:"HH:MM", jours:[0-6] } ou null. */
export function analyserRoutine(texte) {
  const brut = String(texte || "").trim(), n = norm(brut);
  const m = n.match(/^(?:(?:tous les|chaque) (jour|matin|soir|midi|semaine|week[- ]end|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)s?|le (lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche))(?: (?:matin|soir|midi))?(?: (?:a|vers) (\d{1,2})\s*(?:h|heures?)\s*(\d{2})?)?\s*,?\s*(.{6,400})$/);
  if (!m) return null;
  const quand = m[1] || m[2];
  let heure = /soir/.test(n.slice(0, 40)) ? "19:00" : /midi/.test(n.slice(0, 40)) ? "12:00" : "08:00";
  if (m[3] && +m[3] < 24) heure = deux(+m[3]) + ":" + deux(m[4] ? Math.min(59, +m[4]) : 0);
  const jours = quand in JOURS ? [JOURS[quand]] : /semaine/.test(quand) ? [1, 2, 3, 4, 5] : /week/.test(quand) ? [6, 0] : [0, 1, 2, 3, 4, 5, 6];
  // La demande elle-même, prise dans le texte d'origine (accents conservés)
  const k = brut.length - m[5].length;
  const demande = brut.slice(k).replace(/^[,:\s]+/, "").trim();
  if (demande.length < 6) return null;
  const nd = norm(demande);
  if (/\?\s*$/.test(demande) || !(/^(fais|fait|donne|envoie|prepare|propose|rappelle|trouve|resume|ecris|dis|raconte|montre|cherche|liste|suggere|choisis|genere|cree|sors|lance|calcule|traduis|explique|apprends|enseigne|motive|presente)\b/.test(nd) || /^(un|une|le|la|les|des|mon|ma|mes|du|de l) /.test(nd))) return null;
  return { demande: demande.charAt(0).toUpperCase() + demande.slice(1), heure, jours };
}
/** La routine doit-elle être lancée maintenant ? (heure passée aujourd'hui, jour prévu, pas déjà faite aujourd'hui) */
export function routineDue(r, maintenant = new Date()) {
  if (!r || r.actif === false) return false;
  if (!(r.jours || []).includes(maintenant.getDay())) return false;
  const [h, mi] = String(r.heure || "08:00").split(":").map(Number);
  const seuil = new Date(maintenant); seuil.setHours(h, mi, 0, 0);
  if (maintenant < seuil) return false;
  const jour = jourIcs(maintenant);
  return r.derniere !== jour;
}
export const jourCle = (d = new Date()) => jourIcs(d);
export const decrireRoutine = (r) => {
  const j = r.jours || [];
  const qui = j.length === 7 ? "Tous les jours" : j.length === 5 && !j.includes(0) && !j.includes(6) ? "En semaine" : j.length === 2 && j.includes(0) && j.includes(6) ? "Le week-end" : "Le " + j.map((x) => Object.keys(JOURS).find((k) => JOURS[k] === x)).join(", ");
  return qui + " à partir de " + r.heure.replace(":", " h ");
};
