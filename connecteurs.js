// connecteurs.js — CONNECTEURS : services externes atteignables par un VRAI lien, proposés UNIQUEMENT quand
// l'utilisateur le demande (réserver, prendre rendez-vous, payer, trouver le site…). ONNAÏA ne fabrique jamais
// d'adresse : chaque lien vient de cette liste vérifiée. Si le service n'y est pas, aucun lien n'est donné.
// Automatique par défaut ; le mode Expert permet d'en désactiver (réglage « connecteurs »). Logique pure, testée seule.
import { normTxt } from "./onnaia-corps.mjs";

// Une « demande » = une intention d'aller sur le service (pas une simple question « c'est quoi … ? »).
const QUESTION = /^(?:c est quoi|qu est ce|quest ce|comment (?:marche|fonctionne|ca marche)|pourquoi|quelle difference|definition)\b/;
const INTENTION =
  /\b(?:reserv\w*|achet\w*|command\w*|prend\w* (?:un |une |mon |rendez|rdv)|rendez vous|rdv|pay\w*|regl\w*|declar\w*|contact\w*|trouv\w*|cherch\w*|ou (?:reserver|acheter|trouver|payer|declarer|prendre|aller|est|se trouve)|lien|site(?: (?:officiel|web|internet))?|adresse (?:du site|internet|web)|aller sur|va sur|ouvr\w* (?:le )?site|le site de|connect\w*|demarche\w*|billet\w*|rendez|inscri\w*)\b/;

/**
 * Registre vérifié. Chaque entrée : id, nom affiché, icône (jeu de l'appli), url RÉELLE (page d'accueil
 * officielle), sujets (mots), et verbes/indices propres au service. Le lien n'apparaît que sur demande.
 */
export const CONNECTEURS = [
  { id: "train", nom: "SNCF Connect", ic: "carte", url: "https://www.sncf-connect.com/",
    sujets: /\b(?:train|sncf|tgv|ter|ouigo|inoui|billet de train|gare)\b/ },
  { id: "avion", nom: "Comparateur de vols", ic: "carte", url: "https://www.google.com/travel/flights",
    sujets: /\b(?:avion|vol|vols|billet d avion|aeroport)\b/ },
  { id: "meteo", nom: "Météo-France", ic: "nuage", url: "https://meteofrance.com/",
    sujets: /\b(?:meteo|previsions? meteo|temps qu il fait|vigilance meteo)\b/, direct: true },
  { id: "sante", nom: "Doctolib", ic: "calendrier", url: "https://www.doctolib.fr/",
    sujets: /\b(?:medecin|docteur|rendez vous medical|doctolib|dentiste|specialiste|generaliste|consultation)\b/ },
  { id: "demarches", nom: "Service-Public.fr", ic: "mallette", url: "https://www.service-public.fr/",
    sujets: /\b(?:demarche\w*|carte d identite|passeport|acte de naissance|carte grise|administration|prefecture|mairie)\b/, direct: true },
  { id: "impots", nom: "impots.gouv.fr", ic: "euro", url: "https://www.impots.gouv.fr/",
    sujets: /\b(?:impots?|declaration de revenus|fisc|avis d imposition|taxe fonciere|prelevement a la source)\b/, direct: true },
  { id: "emploi", nom: "France Travail", ic: "diplome", url: "https://www.francetravail.fr/",
    sujets: /\b(?:pole emploi|france travail|offre d emploi|chomage|allocation chomage|actualisation|inscription emploi)\b/ },
  { id: "colis", nom: "La Poste — suivi", ic: "dossier", url: "https://www.laposte.fr/outils/suivre-vos-envois",
    sujets: /\b(?:colis|suivi (?:de )?colis|lettre suivie|la poste|chronopost|numero de suivi)\b/ },
  { id: "annuaire", nom: "PagesJaunes", ic: "loupe", url: "https://www.pagesjaunes.fr/",
    sujets: /\b(?:pages jaunes|coordonnees d un|numero d un (?:plombier|artisan|commerce|restaurant)|trouver un (?:plombier|artisan|garagiste|restaurant|commerce) pres)\b/ },
  { id: "ameli", nom: "Ameli (Assurance Maladie)", ic: "mallette", url: "https://www.ameli.fr/",
    sujets: /\b(?:ameli|assurance maladie|carte vitale|remboursement de sante|feuille de soins|medecin traitant|arret de travail|cpam)\b/, direct: true },
  { id: "caf", nom: "CAF", ic: "mallette", url: "https://www.caf.fr/",
    sujets: /\b(?:caf|allocations? familiales?|apl|aide au logement|rsa|prime d activite|allocataire)\b/, direct: true },
  { id: "cpf", nom: "Mon Compte Formation", ic: "diplome", url: "https://www.moncompteformation.gouv.fr/",
    sujets: /\b(?:cpf|compte (?:de )?formation|financer (?:une|ma) formation|droits a la formation)\b/, direct: true },
  { id: "legifrance", nom: "Légifrance", ic: "balance", url: "https://www.legifrance.gouv.fr/",
    sujets: /\b(?:legifrance|texte de loi|article de loi|code du travail|code civil|decret|texte officiel|journal officiel)\b/ },
  { id: "occasion", nom: "leboncoin", ic: "loupe", url: "https://www.leboncoin.fr/",
    sujets: /\b(?:leboncoin|le bon coin|acheter d occasion|vendre d occasion|annonce d occasion|petites annonces)\b/ },
];

export const connecteurParId = (id) => CONNECTEURS.find((c) => c.id === id) || null;

/** Réglage mode Expert : { connecteurs: { id: false } } — absent = actif. */
export const connecteurActif = (id, r = {}) => !(r && r.connecteurs && r.connecteurs[id] === false);

/**
 * Connecteurs utiles pour CE message, sur demande seulement.
 * o = { reglages, max } ; renvoie un tableau [{ id, nom, ic, url }] (vide si rien de pertinent).
 * Jamais pour une simple question « c'est quoi … » ; certains services « direct » (météo, impôts, démarches)
 * s'affichent dès que le sujet est cité clairement, car la personne veut l'information officielle.
 */
export function choisirConnecteurs(texte, o = {}) {
  const t = String(texte || "").trim();
  if (!t || t.length > 2000) return [];
  const n = normTxt(t).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!n || QUESTION.test(n)) return [];
  const r = o.reglages || {}, max = o.max || 2, intention = INTENTION.test(n);
  const out = [];
  for (const c of CONNECTEURS) {
    if (!connecteurActif(c.id, r)) continue;
    if (!c.sujets.test(n)) continue;
    if (!intention && !c.direct) continue; // le lien ne s'impose pas sans demande claire
    out.push({ id: c.id, nom: c.nom, ic: c.ic, url: c.url });
    if (out.length >= max) break;
  }
  return out;
}
