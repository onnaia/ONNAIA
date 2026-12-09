// compte.js — Compte Onnaïa (3.9.0) : connexion sans mot de passe (code à 6 chiffres reçu par mail), bêta à places
// limitées avec liste d'attente, quotas du relais (invités / comptes).
// - Le relais (v19 et plus) reconnaît le compte grâce à un jeton signé gardé sur l'appareil (clé « compte »).
// - Les en-têtes X-Onnaia-Compte (jeton) et X-Onnaia-Tache (numéro de la demande en cours, pour qu'une même demande ne
//   compte qu'une fois même si plusieurs IA sont essayées) ne partent QUE vers un relais v19 ou plus : un relais plus
//   ancien les refuserait (CORS).
// - Puter et les clés perso ne passent pas par ces quotas. Rien d'autre que l'adresse mail n'est gardé par le relais.
import { WORKER_URL } from "./config.js";
import * as JN from "./journal.js";
import { S, esc, st, toast } from "./etat.js";
import { cfCaps, cfV, puterOK } from "./moteur-ia.js";
import { finLocalQuota } from "./barre-ecriture.js";
import { puterConnexion } from "./puter.js";

const CLE = "compte"; // { email, jeton, admin, etat }
const ETAT_JOUR = "compte_verif"; // dernier contrôle du compte auprès du relais (une fois par jour au plus)
let dernierQuota = null; // { t, d } : dernier refus « quota_onnaia » du relais

/** Les comptes existent seulement si le relais est en v19+ et que l'éditeur a branché l'envoi des mails. */
export const comptesOuverts = () => cfV >= 19 && !!(cfCaps && cfCaps.comptes);

/** Compte ouvert sur cet appareil, ou null (invité). */
export function compte() {
  const c = S.g(CLE, null);
  return c && c.jeton && c.email ? c : null;
}

/** Dernier refus de quota reçu depuis l'instant `t` (début d'une demande), sinon null. */
export const quotaDepuis = (t) => (dernierQuota && dernierQuota.t >= t ? dernierQuota.d : null);

/** Texte montré dans le chat quand la limite du jour est atteinte (le relais choisit la phrase selon le cas). */
export function messageQuota(d, puterOK = false) {
  const base = String((d && d.error) || "Tu as atteint la limite du jour. Reviens demain.");
  return puterOK
    ? base
    : base + " Pour continuer tout de suite avec l'IA, connecte Puter : c'est gratuit (bouton « Débloquer plus d'IA gratuites » ci-dessous).";
}

const versRelais = (u) => {
  try {
    return String(u instanceof Request ? u.url : u).startsWith(WORKER_URL);
  } catch {
    return false;
  }
};

/** Ajoute le jeton du compte et le numéro de la demande aux appels POST vers le relais (v19+). Installé une fois. */
function installerEnTetes() {
  if (typeof fetch !== "function" || fetch.onnaiaCompte) return;
  const f0 = fetch;
  const f = async (u, o) => {
    if (!(cfV >= 19) || !versRelais(u)) return f0(u, o);
    const req = u instanceof Request;
    if (String((o && o.method) || (req ? u.method : "GET")).toUpperCase() !== "POST") return f0(u, o);
    const h = new Headers((o && o.headers) || (req ? u.headers : undefined));
    const c = compte();
    if (c) h.set("X-Onnaia-Compte", c.jeton);
    if (st.tacheRelais) h.set("X-Onnaia-Tache", st.tacheRelais);
    // 3.9.2 (relais v21) : le mode Approfondi interroge plusieurs IA : il compte pour plusieurs messages, sauf avec Puter
    if (cfV >= 21 && st.reflexion && !puterOK) h.set("X-Onnaia-Approfondi", "1");
    // 3.9.3 (relais v22) : sorte de demande, comptée une fois à son coût réglé dans /admin. « fond » : petite tâche interne
    // (choix de l'IA, mots de recherche, traduction), jamais retirée des messages de la personne.
    const sig = (o && o.signal) || (req ? u.signal : null);
    const genre = (sig && sig.onnaiaGenre) || st.genres[st.tacheRelais] || (st.reflexion && !puterOK ? "approfondi" : "");
    if (cfV >= 22 && genre && !h.has("X-Onnaia-Genre")) h.set("X-Onnaia-Genre", genre);
    const r = await f0(u, { ...(o || {}), headers: h });
    if (r.status === 429) {
      try {
        const d = await r.clone().json();
        if (d && d.kind === "quota_onnaia") {
          dernierQuota = { t: Date.now(), d };
          JN.log("quota_onnaia", { qui: d.qui, type: d.type });
        }
      } catch {}
    }
    return r;
  };
  f.onnaiaCompte = true;
  globalThis.fetch = f;
}

async function appel(corps) {
  try {
    const r = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    });
    let d = {};
    try {
      d = await r.json();
    } catch {}
    if (!r.ok && !d.error) d.error = "Le service ne répond pas. Réessaie dans un instant.";
    return d || {};
  } catch {
    return { error: navigator.onLine ? "Le service ne répond pas. Réessaie dans un instant." : "Pas de connexion internet." };
  }
}

// ---------- Fenêtre « Mon compte » (dans #fr, la fenêtre des écrans d'accueil) ----------
const FR = () => document.getElementById("fr");
let saisie = { email: "", rang: null };

function montrer(h) {
  const fr = FR();
  if (!fr) return;
  fr.hidden = false;
  fr.innerHTML = '<div class="frb cpt">' + h + "</div>";
  const champ = fr.querySelector("input");
  if (champ) setTimeout(() => champ.focus(), 60);
}

function fermer() {
  const fr = FR();
  if (fr && fr.querySelector(".cpt")) fr.hidden = true;
}

const erreur = (t) => '<p class="cpt-err" role="alert">' + esc(t) + "</p>";

function etape(nom, err = "") {
  if (nom === "accueil")
    return montrer(
      "<h2>Bienvenue</h2>" +
        "<p>Crée ton compte gratuit pour garder ton accès à Onnaïa. Il suffit de ton adresse mail : pas de mot de passe.</p>" +
        '<div class="frrow"><button type="button" class="b2 pri" data-cpt="mail">Créer mon compte</button>' +
        '<button type="button" class="b2" data-cpt="invite">Continuer en invité</button></div>' +
        '<p class="note">Tu pourras créer ton compte plus tard dans les Réglages.</p>',
    );
  if (nom === "mail")
    return montrer(
      "<h2>Créer mon compte</h2>" +
        "<p>Entre ton adresse mail : tu vas recevoir un code à 6 chiffres.</p>" +
        '<form data-cpt-form="code"><input type="email" id="cpt-mail" class="cpt-champ" required autocomplete="email" inputmode="email" placeholder="ton.adresse@exemple.fr" aria-label="Adresse mail" value="' +
        esc(saisie.email) +
        '">' +
        err +
        '<div class="frrow"><button type="submit" class="b2 pri">Recevoir mon code</button>' +
        '<button type="button" class="b2" data-cpt="fermer">Plus tard</button></div></form>' +
        '<p class="note">Seule ton adresse mail est gardée, pour te reconnaître. Tu peux supprimer ton compte à tout moment.</p>',
    );
  if (nom === "code")
    return montrer(
      "<h2>Vérifie tes mails</h2>" +
        "<p>Code envoyé à <b>" +
        esc(saisie.email) +
        "</b>. Il est valable 10 minutes. Pense à regarder dans les courriers indésirables.</p>" +
        '<form data-cpt-form="verifier"><input id="cpt-code" class="cpt-champ cpt-code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000" aria-label="Code à 6 chiffres">' +
        err +
        '<div class="frrow"><button type="submit" class="b2 pri">Valider</button>' +
        '<button type="button" class="b2" data-cpt="renvoyer">Renvoyer le code</button></div></form>' +
        '<p class="note"><button type="button" class="lien" data-cpt="mail">Changer d\'adresse</button></p>',
    );
  if (nom === "puter")
    return montrer(
      "<h2>Compte ouvert, bienvenue !</h2>" +
        "<p>Un dernier conseil, facultatif : connecte aussi <b>Puter</b>. C'est gratuit, et Onnaïa peut alors utiliser beaucoup plus d'IA pour toi, sans limite du jour.</p>" +
        '<div class="frrow"><button type="button" class="b2 pri" data-cpt="puter">Connecter Puter</button>' +
        '<button type="button" class="b2" data-cpt="fermer">Plus tard</button></div>' +
        "<p class=\"note\">Une petite fenêtre Puter s'ouvre : tu peux y créer un compte gratuit en un clic. Tu pourras aussi le faire plus tard avec « Débloquer plus d'IA gratuites ».</p>",
    );
  if (nom === "complet")
    return montrer(
      "<h2>Liste d'attente</h2>" +
        "<p>La bêta est complète pour le moment. Tu es inscrit sur la liste d'attente" +
        (saisie.rang ? " (place " + esc(saisie.rang) + ")" : "") +
        " : tu recevras un mail dès qu'une place se libère.</p><p>En attendant, tu peux continuer en invité.</p>" +
        '<div class="frrow"><button type="button" class="b2 pri" data-cpt="fermer">Compris</button></div>',
    );
}

/** Ouvre la création du compte (depuis les Réglages ou le message de fin d'accès invité). */
export function ouvrirCompte() {
  if (!comptesOuverts()) return toast("Les comptes ne sont pas encore ouverts.");
  const c = compte();
  if (c && c.etat !== "invite") return toast("Tu es déjà connecté avec " + c.email);
  if (c) saisie.email = c.email;
  etape("mail");
}

async function demanderCode(btn) {
  const champ = document.getElementById("cpt-mail");
  const email = String((champ && champ.value) || saisie.email).trim();
  if (!email) return;
  saisie.email = email;
  if (btn) btn.disabled = true;
  const d = await appel({ action: "compte_code", email });
  if (btn) btn.disabled = false;
  if (d.complet) {
    saisie.rang = d.rang || null;
    JN.log("compte_attente", {});
    return etape("complet");
  }
  if (!d.ok) return FR() && FR().querySelector("#cpt-code") ? etape("code", erreur(d.error)) : etape("mail", erreur(d.error));
  etape("code");
}

async function verifierCode(btn) {
  const champ = document.getElementById("cpt-code");
  const code = String((champ && champ.value) || "").replace(/\D/g, "");
  if (code.length !== 6) return etape("code", erreur("Entre le code à 6 chiffres reçu par mail."));
  if (btn) btn.disabled = true;
  const d = await appel({ action: "compte_verifier", email: saisie.email, code });
  if (btn) btn.disabled = false;
  if (d.complet) return etape("complet");
  if (!d.ok || !d.jeton) return etape("code", erreur(d.error || "Le code n'a pas pu être vérifié."));
  S.s(CLE, { email: d.email, jeton: d.jeton, admin: !!d.admin, etat: "membre" });
  S.s("compte_propose", 1);
  S.s(ETAT_JOUR, new Date().toISOString().slice(0, 10));
  JN.log("compte_ouvert", { admin: !!d.admin });
  finLocalQuota(true); // 3.9.1 : compte ouvert → quota plus large, le mode Local automatique s'éteint
  rafraichirReglages();
  // 3.9.2 : proposer Puter (jamais obligatoire) pour garder les réserves communes d’Onnaïa
  if (!puterOK && window.puter) return etape("puter");
  fermer();
  toast("Compte ouvert. Bienvenue !");
}

function rafraichirReglages() {
  if (document.querySelector('[data-acc="compte"]')) import("./reglages.js").then((M) => M.rset()).catch(() => {});
}

export function seDeconnecter() {
  if (!confirm("Se déconnecter de ce compte sur cet appareil ? Tes conversations restent sur l'appareil.")) return;
  S.s(CLE, null);
  JN.log("compte_deconnecte", {});
  toast("Déconnecté. Tu continues en invité.");
  rafraichirReglages();
}

export async function supprimerCompte() {
  const c = compte();
  if (!c) return;
  if (!confirm("Supprimer ton compte ? Ton adresse mail sera effacée du service. Tes conversations restent sur cet appareil."))
    return;
  const d = await appel({ action: "compte_supprimer", jeton: c.jeton });
  if (!d.ok && d.connecte !== false) return toast(d.error || "Suppression impossible pour le moment. Réessaie plus tard.");
  S.s(CLE, null);
  JN.log("compte_supprime", {});
  toast("Compte supprimé.");
  rafraichirReglages();
}

/** Section « Mon compte » des Réglages (vide si les comptes ne sont pas ouverts sur le relais). */
export function blocCompte() {
  if (!comptesOuverts()) return "";
  const c = compte();
  if (!c)
    return (
      '<div class="set-note">Tu utilises Onnaïa en invité. Crée ton compte gratuit avec ton adresse mail : pas de mot de passe, un code reçu par mail suffit.</div>' +
      '<button type="button" class="b2 pri" data-cpt="ouvrir">Créer mon compte</button>'
    );
  return (
    '<div class="set-note">Connecté avec <b>' +
    esc(c.email) +
    "</b>" +
    (c.admin ? " (éditeur)" : "") +
    ".</div>" +
    (c.etat === "invite"
      ? '<div class="set-note">Ta place dans la bêta a été libérée après une longue absence. Tu peux la redemander : si la bêta est complète, tu passes sur la liste d\'attente.</div><button type="button" class="b2 pri" data-cpt="ouvrir">Reprendre ma place</button>'
      : "") +
    '<div class="frrow"><button type="button" class="b2" data-cpt="deconnecter">Se déconnecter</button>' +
    '<button type="button" class="b2 r" data-cpt="supprimer">Supprimer mon compte</button></div>' +
    '<div class="set-note">Seule ton adresse mail est gardée par le service. Tes conversations restent sur ton appareil.</div>'
  );
}

/** Écran d'ouverture (une seule fois) : « Créer mon compte » ou « Continuer en invité ». */
export function proposerCompte(essai = 0) {
  if (!comptesOuverts() || compte() || S.g("compte_propose", 0)) return;
  const fr = FR();
  // Pas par-dessus l'écran de bienvenue, une autre fenêtre ou la visite guidée : on réessaie un peu plus tard.
  if (!S.g("fr_ok", false) || !fr || !fr.hidden || document.getElementById("visite")) {
    if (essai < 120) setTimeout(() => proposerCompte(essai + 1), 2500);
    return;
  }
  etape("accueil");
}

/** Une fois par jour : le compte existe-t-il toujours (supprimé depuis /admin, place libérée) ? */
async function controlerCompte() {
  const c = compte(),
    jour = new Date().toISOString().slice(0, 10);
  if (!c || !comptesOuverts() || S.g(ETAT_JOUR, "") === jour || !navigator.onLine) return;
  S.s(ETAT_JOUR, jour);
  const d = await appel({ action: "compte_etat", jeton: c.jeton, puter: !!puterOK });
  if (d.error) return;
  if (!d.connecte) {
    S.s(CLE, null);
    JN.log("compte_perdu", { supprime: !!d.supprime });
    return;
  }
  if (d.etat !== c.etat || !!d.admin !== !!c.admin) S.s(CLE, { ...c, etat: d.etat, admin: !!d.admin });
}

/** Le relais est connu (version, capacités) : contrôle du compte et écran d'ouverture si besoin. */
export function relaisConnu() {
  if (!comptesOuverts()) return;
  controlerCompte().catch(() => {});
  setTimeout(proposerCompte, 1200);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherCompte() {
  installerEnTetes();
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-cpt]");
    if (!b) return;
    e.preventDefault();
    const k = b.dataset.cpt;
    if (k === "mail") etape("mail");
    else if (k === "ouvrir") ouvrirCompte();
    else if (k === "renvoyer") demanderCode(b);
    else if (k === "puter") {
      fermer();
      JN.log("puter_propose", { apres: "compte" });
      puterConnexion(); // appel direct dans le clic : sinon l'iPhone bloque la fenêtre Puter
    }
    else if (k === "deconnecter") seDeconnecter();
    else if (k === "supprimer") supprimerCompte();
    else if (k === "invite" || k === "fermer") {
      S.s("compte_propose", 1);
      fermer();
    }
  });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest && e.target.closest("[data-cpt-form]");
    if (!f) return;
    e.preventDefault();
    const btn = f.querySelector('[type="submit"]');
    if (f.dataset.cptForm === "code") demanderCode(btn);
    else verifierCode(btn);
  });
}
