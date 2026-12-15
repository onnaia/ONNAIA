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
import { qrCode } from "./qr.js";

const CLE = "compte"; // { email, jeton, admin, etat }
const ETAT_JOUR = "compte_verif"; // dernier contrôle du compte auprès du relais (une fois par jour au plus)
let dernierQuota = null; // { t, d } : dernier refus « quota_onnaia » du relais

/** Les comptes existent seulement si le relais est en v19+ et que l'éditeur a branché l'envoi des mails. */
export const comptesOuverts = () => cfV >= 19 && !!(cfCaps && cfCaps.comptes);

/** La double authentification (2FA) demande un relais v25+. */
export const deuxFacteursDispo = () => comptesOuverts() && cfV >= 25;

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
    : base + " Pour continuer tout de suite avec l'IA, connecte Puter (gratuit) via le bouton « Débloquer plus d'IA gratuites ».";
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
  if (nom === "fa")
    return montrer(
      "<h2>Vérification en deux étapes</h2>" +
        "<p>Ton compte est protégé par une application d'authentification. Ouvre-la et entre le code à 6 chiffres affiché pour <b>" +
        esc(saisie.email) +
        "</b>.</p>" +
        '<form data-cpt-form="fa-login"><input id="cpt-fa" class="cpt-champ cpt-code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000" aria-label="Code de l\'application">' +
        err +
        '<div class="frrow"><button type="submit" class="b2 pri">Valider</button>' +
        '<button type="button" class="b2" data-cpt="fermer">Annuler</button></div></form>' +
        '<p class="note">Le code change toutes les 30 secondes. Si ça ne passe pas, vérifie que l\'heure de ton téléphone est automatique.</p>',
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
  // v25 : compte protégé par une application d'authentification → 2e facteur avant le jeton.
  if (d.ok && d.fa === "app" && d.defi) {
    saisie.defi = d.defi;
    saisie.email = d.email || saisie.email;
    return etape("fa");
  }
  if (!d.ok || !d.jeton) return etape("code", erreur(d.error || "Le code n'a pas pu être vérifié."));
  connexionReussie(d);
}

/** v25 : 2e facteur (application) à la connexion : on échange le défi + le code de l'appli contre le jeton. */
async function verifierFacteurApp(btn) {
  const champ = document.getElementById("cpt-fa");
  const code = String((champ && champ.value) || "").replace(/\D/g, "");
  if (code.length !== 6) return etape("fa", erreur("Entre le code à 6 chiffres de ton application."));
  if (!saisie.defi) return etape("code", erreur("La connexion a expiré. Recommence."));
  if (btn) btn.disabled = true;
  const d = await appel({ action: "compte_2fa_connexion", defi: saisie.defi, code });
  if (btn) btn.disabled = false;
  if (!d.ok || !d.jeton) return etape("fa", erreur(d.error || "Le code de l'application n'a pas pu être vérifié."));
  saisie.defi = null;
  connexionReussie(d);
}

/** Jeton reçu (connexion directe ou après 2e facteur) : on garde le compte et on enchaîne. */
function connexionReussie(d) {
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

// ---------- v25 : double authentification (réglages du compte connecté) ----------
let fa2 = { methode: null, secret: "", uri: "" };
const faAppel = (op, extra = {}) => appel({ action: "compte_2fa", op, jeton: (compte() || {}).jeton, ...extra });
const groupes = (s) => esc(String(s || "").replace(/(.{4})/g, "$1 ").trim()); // clé affichée par groupes de 4

/** Mémorise la méthode active sur l'appareil (pour l'afficher dans les Réglages sans rappeler le relais). */
function majMethode(m) {
  const c = compte();
  if (c && (c.fa || null) !== (m || null)) S.s(CLE, { ...c, fa: m || null });
  fa2.methode = m || null;
  rafraichirReglages();
}

/** Écran d'aperçu : état de la double authentification + choix de la méthode. */
function ecranSecurite(methode, err = "") {
  const actif = methode === "app" || methode === "email";
  return montrer(
    "<h2>Double authentification</h2>" +
      (actif
        ? "<p>Elle est <b>activée</b> : " +
          (methode === "app"
            ? "à chaque connexion, Onnaïa demande en plus le code de ton application."
            : "la connexion se fait avec le code reçu par mail (comme aujourd'hui).") +
          "</p>" +
          err +
          '<div class="frrow"><button type="button" class="b2 r" data-cpt="fa-off">Désactiver</button>' +
          '<button type="button" class="b2" data-cpt="fermer">Fermer</button></div>'
        : "<p>Ajoute une 2e preuve à ta connexion, en plus du code reçu par mail. À toi de choisir.</p>" +
          err +
          '<div class="frrow"><button type="button" class="b2 pri" data-cpt="fa-app">Application d\'authentification</button></div>' +
          '<div class="frrow"><button type="button" class="b2" data-cpt="fa-email">Code par mail (comme aujourd\'hui)</button></div>' +
          '<div class="frrow"><button type="button" class="b2" data-cpt="fermer">Plus tard</button></div>' +
          '<p class="note">L\'application (Google Authenticator, Microsoft Authenticator, etc.) est la plus sûre : elle marche même sans réseau.</p>'),
  );
}

/** Ouvre l'écran de sécurité en lisant l'état réel sur le relais. */
async function ouvrirSecurite() {
  if (!deuxFacteursDispo()) return toast("La double authentification n'est pas disponible pour le moment.");
  if (!compte()) return;
  montrer("<h2>Double authentification</h2><p class=\"note\">Chargement…</p>");
  const d = await faAppel("etat");
  const m = d && d.ok ? d.methode || null : (compte() || {}).fa || null;
  majMethode(m);
  ecranSecurite(m, d && d.error ? erreur(d.error) : "");
}

/** Écran « application » : QR code + clé à recopier + code de confirmation. */
function ecranFaApp(err = "") {
  montrer(
    "<h2>Application d'authentification</h2>" +
      "<p><b>1.</b> Ouvre ton application (Google Authenticator, Microsoft Authenticator…).</p>" +
      "<p><b>2.</b> Scanne ce QR code, ou entre la clé à la main :</p>" +
      '<div class="cpt-qr"><img id="cpt-qr" alt="QR code à scanner" width="200" height="200"></div>' +
      '<p class="cpt-cle" aria-label="Clé à recopier">' +
      groupes(fa2.secret) +
      "</p>" +
      "<p><b>3.</b> Entre le code à 6 chiffres affiché par l'application :</p>" +
      '<form data-cpt-form="fa-activer-app"><input id="cpt-faa" class="cpt-champ cpt-code" required inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="000000" aria-label="Code de l\'application">' +
      err +
      '<div class="frrow"><button type="submit" class="b2 pri">Activer</button>' +
      '<button type="button" class="b2" data-cpt="securite">Annuler</button></div></form>',
  );
  qrCode(fa2.uri)
    .then((url) => {
      const img = document.getElementById("cpt-qr");
      if (img) img.src = url;
    })
    .catch(() => {
      const b = document.querySelector(".cpt-qr");
      if (b) b.innerHTML = '<p class="note">QR code indisponible hors ligne : recopie la clé ci-dessous à la main.</p>';
    });
}

async function demarrerFaApp(btn) {
  if (btn) btn.disabled = true;
  const d = await faAppel("preparer", { methode: "app" });
  if (btn) btn.disabled = false;
  if (!d.ok || !d.secret) return ecranSecurite(fa2.methode, erreur(d.error || "Préparation impossible pour le moment."));
  fa2.secret = d.secret;
  fa2.uri = d.uri || "";
  ecranFaApp();
}

async function activerFaApp(btn) {
  const champ = document.getElementById("cpt-faa");
  const code = String((champ && champ.value) || "").replace(/\D/g, "");
  if (code.length !== 6) return ecranFaApp(erreur("Entre le code à 6 chiffres de l'application."));
  if (btn) btn.disabled = true;
  const d = await faAppel("activer", { methode: "app", code });
  if (btn) btn.disabled = false;
  if (!d.ok) return ecranFaApp(erreur(d.error || "Code incorrect."));
  majMethode("app");
  JN.log("compte_2fa", { methode: "app", on: 1 });
  toast("Double authentification activée.");
  ecranSecurite("app");
}

/** Écran « code par mail » : saisie du code reçu (activation ou désactivation selon le mode). */
function ecranFaCode(mode, err = "") {
  const desactive = mode === "off";
  montrer(
    "<h2>" +
      (desactive ? "Désactiver la double authentification" : "Code par mail") +
      "</h2>" +
      "<p>Un code à 6 chiffres vient d'être envoyé à <b>" +
      esc((compte() || {}).email || saisie.email) +
      "</b>. Entre-le pour confirmer.</p>" +
      '<form data-cpt-form="' +
      (desactive ? "fa-desactiver" : "fa-activer-email") +
      '"><input id="cpt-fac" class="cpt-champ cpt-code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000" aria-label="Code reçu par mail">' +
      err +
      '<div class="frrow"><button type="submit" class="b2 pri">' +
      (desactive ? "Désactiver" : "Activer") +
      '</button><button type="button" class="b2" data-cpt="securite">Annuler</button></div></form>' +
      '<p class="note">Pense à regarder dans les courriers indésirables.</p>',
  );
}

async function demarrerFaEmail(btn) {
  if (btn) btn.disabled = true;
  const d = await faAppel("preparer", { methode: "email" });
  if (btn) btn.disabled = false;
  if (!d.ok) return ecranSecurite(fa2.methode, erreur(d.error || "Envoi du code impossible pour le moment."));
  ecranFaCode("on");
}

async function activerFaEmail(btn) {
  const champ = document.getElementById("cpt-fac");
  const code = String((champ && champ.value) || "").replace(/\D/g, "");
  if (code.length !== 6) return ecranFaCode("on", erreur("Entre le code à 6 chiffres reçu par mail."));
  if (btn) btn.disabled = true;
  const d = await faAppel("activer", { methode: "email", code });
  if (btn) btn.disabled = false;
  if (!d.ok) return ecranFaCode("on", erreur(d.error || "Code incorrect."));
  majMethode("email");
  JN.log("compte_2fa", { methode: "email", on: 1 });
  toast("Double authentification activée.");
  ecranSecurite("email");
}

/** Désactivation : on vérifie d'abord le facteur en cours (code de l'appli, ou code par mail). */
async function demarrerFaOff(btn) {
  const m = fa2.methode || (compte() || {}).fa || null;
  if (m === "email") {
    if (btn) btn.disabled = true;
    const d = await faAppel("preparer", { methode: "email" });
    if (btn) btn.disabled = false;
    if (!d.ok) return ecranSecurite(m, erreur(d.error || "Envoi du code impossible pour le moment."));
    return ecranFaCode("off");
  }
  // méthode « application » : on demande le code de l'appli.
  montrer(
    "<h2>Désactiver la double authentification</h2>" +
      "<p>Entre le code à 6 chiffres de ton application pour confirmer.</p>" +
      '<form data-cpt-form="fa-desactiver"><input id="cpt-fac" class="cpt-champ cpt-code" required inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="000000" aria-label="Code de l\'application">' +
      '<div class="frrow"><button type="submit" class="b2 r">Désactiver</button>' +
      '<button type="button" class="b2" data-cpt="securite">Annuler</button></div></form>',
  );
}

async function desactiverFa(btn) {
  const champ = document.getElementById("cpt-fac");
  const code = String((champ && champ.value) || "").replace(/\D/g, "");
  if (code.length !== 6) return ecranSecurite(fa2.methode, erreur("Entre le code à 6 chiffres pour confirmer."));
  if (btn) btn.disabled = true;
  const d = await faAppel("desactiver", { code });
  if (btn) btn.disabled = false;
  if (!d.ok) {
    // on reste sur l'écran de saisie en cas de code faux
    const sur = document.getElementById("cpt-fac");
    if (sur) {
      const p = document.createElement("p");
      p.className = "cpt-err";
      p.setAttribute("role", "alert");
      p.textContent = d.error || "Code incorrect.";
      sur.insertAdjacentElement("afterend", p);
      return;
    }
    return ecranSecurite(fa2.methode, erreur(d.error || "Code incorrect."));
  }
  majMethode(null);
  JN.log("compte_2fa", { on: 0 });
  toast("Double authentification désactivée.");
  ecranSecurite(null);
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
    (deuxFacteursDispo() && c.etat !== "invite"
      ? '<div class="frrow"><button type="button" class="b2" data-cpt="securite">Double authentification' +
        (c.fa === "app" ? " · activée (application)" : c.fa === "email" ? " · activée (mail)" : "") +
        "</button></div>"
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
  if (d.etat !== c.etat || !!d.admin !== !!c.admin || (d.fa || null) !== (c.fa || null))
    S.s(CLE, { ...c, etat: d.etat, admin: !!d.admin, fa: d.fa || null });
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
    else if (k === "securite") ouvrirSecurite();
    else if (k === "fa-app") demarrerFaApp(b);
    else if (k === "fa-email") demarrerFaEmail(b);
    else if (k === "fa-off") demarrerFaOff(b);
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
    const quoi = f.dataset.cptForm;
    if (quoi === "code") demanderCode(btn);
    else if (quoi === "fa-login") verifierFacteurApp(btn);
    else if (quoi === "fa-activer-app") activerFaApp(btn);
    else if (quoi === "fa-activer-email") activerFaEmail(btn);
    else if (quoi === "fa-desactiver") desactiverFa(btn);
    else verifierCode(btn);
  });
}
