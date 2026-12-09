// reglages.js — Page Réglages : dessin de toute la page, test des IA, tous les clics et changements
// qui s'y font, registre des modèles.
import { infoOffre, usageDuJour, peut } from "./droits.js";
import { MODELES_PERSO, WORKER_URL } from "./config.js";
import { blocCompte, compte } from "./compte.js";
import { LEGAL, ORDRE, PAGES } from "./legal.js";
import { ic } from "./icones.js";
import * as JN from "./journal.js";
import * as ACT from "./actions.js";
import {
  modelesParFonction,
  catalogueSupplementaire,
  modeleVideoGoogle,
  CATALOGUES,
  listerModelesPerso,
  equipeSansExamen,
} from "./onnaia-corps.mjs";
import * as LIVE from "./live.js";
import { decoderAssistant } from "./assistants.js";
import * as IMG from "./stockage.js";
import { render } from "./affichage-messages.js";
import { apparenceHtml, appliquerApparence } from "./apparence.js";
import {
  assistantsPerso,
  documentsAssistant,
  partagerAssistant,
  proposerAssistant,
} from "./assistants-ui.js";
import { audActif } from "./audience.js";
import { upd } from "./connexion.js";
import { FR } from "./consentement.js";
import { pret } from "./demarrage-ia.js";
import { blocEquipe } from "./equipe-ia.js";
import { $, S, V, esc, st, toast } from "./etat.js";
import { installHtml, isStandalone, plat } from "./installation.js";
import { majModes } from "./modes.js";
import { cfCaps, cfV, entrees, nx, puterOK } from "./moteur-ia.js";
import { copy, view } from "./navigation.js";
import { routines } from "./notifications.js";
import { puterConnexion, puterReserve } from "./puter.js";
import { deviceId, envoyerAvis, envoyerRapport } from "./rapport.js";
import { configurer } from "./relais-annuaire.js";
import { transfertEnvoyer, transfertRecevoir } from "./transfert-ui.js";
import { commentCaMarche } from "./transparence.js";
import { visite } from "./visite.js";
import {
  conseilVoix,
  definirVoixNom,
  idVoix,
  lire,
  majListeVoix,
  nomVoix,
  optionsVoixPerso,
  voixNom,
  voixTriees,
} from "./voix.js";

// Registre des modèles : combien par fonction, et les mieux classés pour une question courante
function registreHtml() {
  const R = nx.registre;
  if (!R) return "";
  const r = R.resume(),
    N = {
      chat: "conversation",
      vision: "vision",
      image: "images",
      transcription: "transcription",
      voix: "voix",
      embeddings: "embeddings",
      rerank: "tri",
    };
  const top = nx.annuaire.listerPour("general").slice(0, 8),
    nom = (e) =>
      (e.meta && e.meta.modele
        ? String(e.meta.modele)
            .split("/")
            .pop()
            .replace(/:free$/, "")
        : e.id) +
      " · " +
      String(nx.annuaire.fournisseurDe(e)).replace(/^perso-/, "ta clé ");
  const of = infoOffre(),
    u = usageDuJour();
  return (
    '<div class="set-sub">Mon offre</div><div class="set-note"><b>' +
    esc(of.nom) +
    "</b>" +
    (of.cle === "fondateur"
      ? " : tout est inclus pendant la mise au point (clés personnelles, sans limite, sans publicité)."
      : "") +
    " Aujourd'hui : " +
    (u.messages || 0) +
    ' message(s).</div><div class="set-sub">Registre des modèles</div><div class="reg-g">' +
    Object.entries(N)
      .map(([k, t]) => "<div><b>" + (r[k] || 0) + "</b><small>" + t + "</small></div>")
      .join("") +
    '</div><div class="set-note">Chaque modèle est rangé par fonction sous un nom unique, quel que soit le fournisseur. Ses résultats (réussite, rapidité) sont partagés anonymement entre les utilisateurs d’Onnaïa pour mieux classer.</div>' +
    (top.length
      ? '<div class="set-note">En tête pour une question courante :</div>' +
        top
          .map(
            (e, k) =>
              '<div class="set-line"><b>' +
              (k + 1) +
              ". " +
              esc(nom(e)) +
              '</b><small class="h">niveau ' +
              ((e.meta && e.meta.niveau && e.meta.niveau.general) || "?") +
              "/5 · " +
              (nx.annuaire.latAttendue(e) > 0
                ? (nx.annuaire.latAttendue(e) / 1000).toFixed(1).replace(".", ",") + " s"
                : "délai à mesurer") +
              " · fiabilité " +
              Math.round(nx.annuaire.fiabilite(e) * 100) +
              " %</small></div>",
          )
          .join("")
      : "")
  );
}

// ---------- Réglages ----------
const memHtml = () =>
  nx.memoires.length
    ? nx.memoires
        .map(
          (x, i) =>
            '<div class="set-line"><b style="font-weight:400">' +
            esc(x.texte || x.t || "") +
            '</b><button class="ib" data-a="memdel" data-i="' +
            i +
            '" title="Oublier" aria-label="Oublier ce souvenir">✕</button></div>',
        )
        .join("") + '<button class="b2 r" data-a="memclr">Tout oublier</button>'
    : '<div class="set-note">Rien de retenu pour l\'instant.</div>';

export const slugp = (m) =>
  String(m)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const persoId = (p) => "perso-" + slugp(p.nom || p.model);

const INP =
  'style="width:100%;margin-top:6px;padding:10px;border-radius:10px;border:1px solid var(--line);font:inherit;background:var(--card);color:var(--tx)"';

const NOMS = { cloudflare: "Cloudflare", puter: "Puter", groq: "Groq", openrouter: "OpenRouter" };

const nomFourn = (f) =>
  NOMS[f] ||
  (String(f).startsWith("perso-") ? (st.perso.find((p) => persoId(p) === f) || {}).nom || f.slice(6) : f);

function testHtml() {
  return st.tests.length
    ? st.tests
        .map(
          (t) =>
            '<div class="set-line"><b style="font-weight:600">' +
            esc(t.nom) +
            '</b><span class="h">' +
            (t.enCours
              ? "⏳ test en cours…"
              : t.ok
                ? "✅ répond · " + esc(t.d)
                : t.ok === null
                  ? "— " + esc(t.d)
                  : "❌ " + esc(t.d)) +
            "</span></div>",
        )
        .join("")
    : "";
}

export function rset() {
  st.legal = null;
  const pu = nx.annuaire.fournisseurEnPause("puter"),
    m0 = MODELES_PERSO[0],
    mail = LEGAL.contact;
  const acc = (id, icn, t, s, b) =>
    '<details class="acc" data-acc="' +
    id +
    '"' +
    (st.acc[id] ? " open" : "") +
    '><summary><span class="acc-i">' +
    ic(icn, 19) +
    '</span><span class="acc-t"><b>' +
    t +
    "</b><small>" +
    s +
    '</small></span><span class="acc-c" aria-hidden="true">›</span></summary><div class="acc-b">' +
    b +
    "</div></details>";
  let h = '<button class="b2" data-v="chat" style="margin-bottom:12px">← Retour au chat</button>';
  let b = "";
  // 0. Mon compte (3.9.0 : seulement quand le relais a ouvert les comptes)
  {
    const bc = blocCompte();
    if (bc) h += acc("compte", "personne", "Mon compte", compte() ? esc(compte().email) : "Invité", bc);
  }
  // 1. Apparence
  h += acc("app", "palette", "Apparence", "Thème, mode sombre, taille du texte", apparenceHtml());
  // 2. Personnalisation
  b =
    '<div class="set-note">Ce qu’Onnaïa doit savoir sur toi et la façon dont elle doit répondre, pour <b>toutes</b> les conversations (ex. « Je suis prof de maths en collège. Réponds de façon concise, avec des exemples. »). Reste sur cet appareil.</div><textarea id="instr" maxlength="1500" rows="4" placeholder="Tes instructions…" aria-label="Instructions personnalisées" ' +
    INP +
    ">" +
    esc(S.g("instructions", "")) +
    '</textarea><button class="b2 pri" data-a="instrok">Enregistrer les instructions</button>' +
    '<div class="set-sub">Mes assistants</div>' +
    (assistantsPerso().length
      ? assistantsPerso()
          .map(
            (a, k) =>
              '<div class="set-line"><b>' +
              esc(a.e + " " + a.nom) +
              '</b><button class="ib as-docs" data-a="asdocs" data-i="' +
              k +
              '" title="Documents de cet assistant" aria-label="Documents de ' +
              esc(a.nom) +
              ((a.docs || []).length ? " : " + a.docs.length : "") +
              '">' +
              ic("trombone", 16) +
              ((a.docs || []).length ? '<span class="nb">' + a.docs.length + "</span>" : "") +
              '</button><button class="ib" data-a="asshare" data-i="' +
              k +
              '" title="Partager par un lien" aria-label="Partager ' +
              esc(a.nom) +
              ' par un lien">' +
              ic("partager", 16) +
              '</button><button class="ib" data-a="asdel" data-i="' +
              k +
              '" title="Supprimer" aria-label="Supprimer ' +
              esc(a.nom) +
              '">✕</button></div>',
          )
          .join("")
      : '<div class="set-note">Aucun pour l\'instant.</div>') +
    '<input id="as-e" maxlength="4" placeholder="Emoji (ex. 🎸)" aria-label="Emoji de l\'assistant" ' +
    INP +
    '><input id="as-n" maxlength="40" placeholder="Nom (ex. Prof de guitare)" aria-label="Nom de l\'assistant" ' +
    INP +
    '><textarea id="as-c" maxlength="1500" rows="3" placeholder="Son rôle et ses consignes (ex. Tu es un prof de guitare patient…)" aria-label="Consignes de l\'assistant" ' +
    INP +
    '></textarea><button class="b2" data-a="asadd">Créer cet assistant</button>' +
    '<div class="set-sub">Ajouter un assistant reçu</div><div class="set-note">Colle ici le lien qu\'on t\'a envoyé (utile sur iPhone si le lien s\'ouvre dans Safari au lieu de l\'appli).</div><input id="as-lien" placeholder="Lien de l\'assistant (…#assistant=…)" aria-label="Lien d\'un assistant partagé" ' +
    INP +
    '><button class="b2" data-a="aslien">Voir cet assistant</button>';
  b +=
    '<div class="set-sub">Mes routines</div>' +
    (routines().length
      ? routines()
          .map(
            (r) =>
              '<div class="set-line"><span style="flex:1"><b>' +
              esc(r.demande) +
              '</b><br><small class="h">' +
              esc(ACT.decrireRoutine(r)) +
              '</small></span><button class="ib" data-a="rtdel" data-id="' +
              esc(r.id) +
              '" title="Supprimer" aria-label="Supprimer la routine ' +
              esc(r.demande) +
              '">✕</button></div>',
          )
          .join("")
      : "<div class=\"set-note\">Aucune pour l'instant. Écris par exemple : « Chaque matin, fais-moi un résumé de l'actualité ».</div>") +
    '<div class="set-note">Une routine se lance toute seule une fois par jour, quand tu ouvres Onnaïa après l\'heure prévue. Tout reste sur cet appareil.</div>';
  // 3.9.0 : Personnalisation et Mon équipe sont rangées en bas, dans « Avancé »
  const blocPerso = acc(
    "perso",
    "etincelles",
    "Personnalisation",
    "Tes consignes pour Onnaïa, tes assistants, tes routines",
    b,
  );
  const blocEquipeIA = acc(
    "equipe",
    "equipe",
    "Mon équipe",
    "Les métiers et les outils qu’Onnaïa choisit toute seule",
    blocEquipe(),
  );
  // 4. Mémoire et voix
  b =
    "<div class=\"set-note\">Onnaïa retient, sur cet appareil, ce que tu lui demandes de retenir et les informations durables que tu lui confies (prénom, ville, goûts…). Jamais un état passager ni un message que tu fais écrire pour quelqu'un d'autre. Tu peux tout effacer ici.</div>" +
    memHtml() +
    '<div class="set-sub">Voix d’Onnaïa</div><div class="set-note">Onnaïa lit les réponses avec la voix de ton appareil (gratuit, hors connexion) et choisit seule la plus naturelle. ' +
    conseilVoix() +
    ' Seules les voix de France sont utilisées.</div><select id="voxsel" aria-label="Voix de lecture" ' +
    INP +
    '><option value="">Voix de l\'appareil : automatique</option>' +
    voixTriees()
      .map(
        (v) =>
          '<option value="' +
          esc(idVoix(v)) +
          '"' +
          (idVoix(v) === voixNom || v.name === voixNom ? " selected" : "") +
          ">" +
          esc(nomVoix(v)) +
          "</option>",
      )
      .join("") +
    optionsVoixPerso() +
    '</select><button class="b2" data-a="voxt">' +
    ic("ecouter", 16) +
    " Écouter un exemple</button>";
  h += acc("mem", "cerveau", "Mémoire et voix", "Ce qu’Onnaïa retient, voix de lecture", b);
  // 5. Confidentialité et données
  b =
    '<label class="set-line sw" style="gap:10px"><input type="checkbox" id="aud-on"' +
    (audActif() ? " checked" : "") +
    '><span style="font-size:13px;flex:1">Mesure d\'audience <b>anonyme</b> : compter ma visite (aucun contenu, aucun identifiant conservé).</span></label>' +
    '<label class="set-line sw" style="gap:10px"><input type="checkbox" id="tel-on"' +
    (S.g("tel", null) === true ? " checked" : "") +
    "><span style=\"font-size:13px;flex:1\">Envoyer chaque jour un <b>rapport technique anonyme</b> (erreurs, pannes d'IA, type d'appareil) pour aider à corriger Onnaïa. Jamais le contenu de tes messages.</span></label>" +
    '<div class="set-sub">Mes données</div><div class="set-note">Tout est stocké sur cet appareil. Tu peux l\'exporter ou tout effacer à tout moment.</div><button class="b2" data-a="dexp">' +
    ic("telecharger", 16) +
    " Exporter mes données</button>" +
    '<div class="set-sub">Changer d\'appareil</div><div class="set-note">Copie tes conversations, projets, assistants, routines et souvenirs sur un autre téléphone ou ordinateur, sans compte : un fichier chiffré + un code.</div>' +
    '<button class="b2" data-a="trout">' +
    ic("partager", 16) +
    ' Transférer vers un autre appareil</button><button class="b2" data-a="trin">' +
    ic("telecharger", 16) +
    " Recevoir depuis un autre appareil</button>" +
    '<div class="set-sub">Effacer</div><button class="b2 r" data-a="all">Tout effacer sur cet appareil</button>' +
    '<div class="legal-bas" style="margin:14px 0 0">' +
    ORDRE.map((k) => '<a href="#" data-a="leg" data-p="' + k + '">' + PAGES[k][0] + "</a>").join(" · ") +
    "</div>";
  h += acc(
    "priv",
    "cadenas",
    "Confidentialité et données",
    "Mesure d'audience, rapport, export, effacement",
    b,
  );
  // 1. Aide
  b =
    '<button class="b2" data-v="guide">' +
    ic("aide", 16) +
    ' Ouvrir le guide</button><button class="b2" data-a="ccm">' +
    ic("etincelles", 16) +
    ' Comment Onnaïa fonctionne</button><button class="b2" data-a="revisite">Revoir la visite guidée</button>';
  if (!isStandalone() && plat() !== "autre")
    b +=
      '<button class="b2" data-a="inst">' +
      ic("installer", 16) +
      " Installer Onnaïa sur l'écran d'accueil</button>";
  b +=
    '<div class="set-sub">Une remarque, une idée ?</div><div class="set-note">Dis-nous ce qui ne va pas ou ce que tu aimerais. Ton message est envoyé à l\'éditeur d’Onnaïa. N\'y mets pas d\'information personnelle ou sensible.</div><select id="fb-cat" aria-label="Type de message" ' +
    INP +
    '><option value="suggestion">Suggestion</option><option value="probleme">Problème</option><option value="autre">Autre</option></select><textarea id="fb-msg" maxlength="2000" rows="4" placeholder="Ton message…" ' +
    INP +
    '></textarea><input id="fb-ct" type="text" maxlength="120" placeholder="E-mail pour te répondre (facultatif)" autocomplete="off" ' +
    INP +
    '><button class="b2 pri" id="fb-go" data-a="fbgo">Envoyer</button>';
  if (mail)
    b +=
      '<div class="set-note">Tu peux aussi écrire à <a href="mailto:' +
      esc(mail) +
      '">' +
      esc(mail) +
      "</a>.</div>";
  h += acc("aide", "aide", "Aide et contact", "Guide, installation, remarque", b);
  h += '<div class="set-groupe">Avancé</div>' + blocPerso + blocEquipeIA;
  // Avancé : connexions IA
  b =
    '<div class="set-note">Facultatif : Onnaïa fonctionne sans rien régler ici.</div><div class="set-sub">Plus d\'IA gratuites avec Puter</div><div class="set-note">' +
    (puterOK
      ? pu && pu.kind === "quota"
        ? "Connecté. Ton crédit gratuit Puter semble épuisé pour le moment : Onnaïa utilise d'autres IA en attendant."
        : "Connecté. Onnaïa utilise en priorité les crédits de ton compte Puter, ce qui économise les crédits partagés.<span id=\"puter-reserve\"></span>"
      : "Puter est un service gratuit (sans carte bancaire) : en t'y connectant, Onnaïa a accès à davantage d'IA et répond plus souvent avec les plus performantes.") +
    '</div><button class="b2" data-a="pl">' +
    (puterOK ? "Se déconnecter de Puter" : "Se connecter à Puter (gratuit)") +
    "</button>";
  b +=
    '<div class="set-sub">Ta propre IA (clé API)</div><div class="set-note">Pour les connaisseurs : si tu as une clé API , Onnaïa l\'utilisera <b>en premier</b>, ce qui économise les crédits communs. Choisis ton fournisseur et colle ta clé : Onnaïa vérifie la clé, lit la liste de ses modèles (sans rien consommer), les garde tous et les classe elle-même par fonction, qualité, vitesse et fiabilité. Tu n\'as pas à choisir de modèle (laisse <b>*</b>) ; tu peux quand même en imposer un en écrivant son nom. Ta clé est gardée sur cet appareil ; si un fournisseur refuse les appels venant d\'un navigateur, l\'appel passe par le relais Onnaïa, sans que ta clé y soit enregistrée.</div><div id="paBox">';
  st.perso.forEach((p, k) => {
    b +=
      '<div class="set-line"><label class="sw"><input type="checkbox" data-pa-on="' +
      k +
      '"' +
      (p.actif === false ? "" : " checked") +
      "></label><b>" +
      esc(p.nom || p.model) +
      '</b><small class="h">' +
      esc(
        p.model !== "*"
          ? p.model
          : p.cat
            ? "tous les modèles Onnaïa"
            : (p.choix || []).length +
              " modèles de conversation gardés" +
              (p.nbModeles ? " (sur " + p.nbModeles + " au total)" : ""),
      ) +
      '</small><button class="ib" data-a="padel" data-i="' +
      k +
      '" title="Supprimer" aria-label="Supprimer cette IA">✕</button></div>' +
      (p.model === "*" && !p.cat && (p.choix || []).length
        ? '<div class="set-note pa-choix">' +
          p.choix
            .filter((x) => !x.nonExamine)
            .slice(0, 5)
            .map(
              (x) =>
                esc(x.id) +
                " <i>(" +
                esc(x.role) +
                (x.lat ? ", " + (x.lat / 1000).toFixed(1).replace(".", ",") + " s" : "") +
                ")</i>",
            )
            .join(" · ") +
          "</div>" +
          (p.choix.length > p.choix.filter((x) => !x.nonExamine).slice(0, 5).length
            ? '<details class="pa-tous"><summary>+ ' +
              (p.choix.length - p.choix.filter((x) => !x.nonExamine).slice(0, 5).length) +
              ' autres modèles aussi utilisés (voir la liste)</summary><div class="set-note">' +
              [...p.choix.filter((x) => !x.nonExamine).slice(5), ...p.choix.filter((x) => x.nonExamine)]
                .map(
                  (x) =>
                    esc(x.id) +
                    " <i>(" +
                    esc(x.nonExamine ? "pas encore testé" : x.role) +
                    (x.lat && !x.nonExamine
                      ? ", " + (x.lat / 1000).toFixed(1).replace(".", ",") + " s"
                      : "") +
                    ")</i>",
                )
                .join(" · ") +
              "<br><i>Tous sont utilisables : Onnaïa prend à chaque demande le meilleur disponible, et mesure leur vitesse au fil de l'usage.</i></div></details>"
            : "")
        : "") +
      (() => {
        const f = modelesParFonction([...(p.ids || []), ...catalogueSupplementaire(p.url)]),
          l = [];
        if (f.images.length)
          l.push(
            "<b>images</b> (" + esc(f.images.slice(0, 2).join(", ")) + (f.images.length > 2 ? "…" : "") + ")",
          );
        if (f.retouche.length) l.push("<b>retouche de photos</b>");
        if (f.transcription.length)
          l.push(
            "<b>dictée et voix</b> (" +
              esc(f.transcription.slice(0, 2).join(", ")) +
              (f.transcription.length > 2 ? "…" : "") +
              ")",
          );
        if (f.video.length)
          l.push(
            "<b>vidéos</b> (" + esc(f.video.slice(0, 2).join(", ")) + (f.video.length > 2 ? "…" : "") + ")",
          );
        if (f.musique.length) l.push("<b>musique</b> (" + esc(f.musique.slice(0, 2).join(", ")) + ")");
        if (f.voix.length) l.push("<b>voix de lecture</b> (à choisir dans Mémoire et voix)");
        if (LIVE.sorteLive(p.url) && LIVE.assistantsLive([{ ...p, actif: true }], modelesParFonction).length)
          l.push("<b>conversation vocale en direct</b> (au choix en lançant le mode vocal)");
        if (
          f.comprehensionVideo.length ||
          (/generativelanguage/.test(p.url || "") && modeleVideoGoogle(p.ids || []))
        )
          l.push("<b>vidéos regardées en entier</b> (images et son)");
        if (f.detection.length)
          l.push("<b>détecteur de contenus faits par IA</b> (pas encore utilisé par Onnaïa)");
        return l.length
          ? '<div class="set-note">Sert aussi, en priorité, pour : ' + l.join(" · ") + ".</div>"
          : "";
      })() +
      (p.probleme
        ? '<div class="set-note" role="status" style="color:var(--err,#c62828)">⚠️ ' +
          esc(p.probleme) +
          "</div>"
        : "");
  });
  b +=
    '<div class="set-sub" style="margin-top:12px">Ajouter une IA</div><select id="pa-tpl" aria-label="Fournisseur de l\'IA à ajouter" ' +
    INP +
    ">" +
    MODELES_PERSO.map((m, k) => '<option value="' + k + '">' + esc(m.nom) + "</option>").join("") +
    "</select>" +
    '<input id="pa-nom" type="text" placeholder="Nom (ex. Mon Groq)" autocomplete="off" value="' +
    esc(m0.nom) +
    '" ' +
    INP +
    '><input id="pa-url" type="url" placeholder="Adresse de l\'API (https://…)" autocomplete="off" value="' +
    esc(m0.url) +
    '" ' +
    INP +
    '><input id="pa-key" type="password" placeholder="Clé API" autocomplete="off" ' +
    INP +
    '><input id="pa-model" type="text" list="pa-dl" placeholder="Modèle" autocomplete="off" autocapitalize="off" value="' +
    esc(m0.model) +
    '" ' +
    INP +
    '><datalist id="pa-dl">' +
    modelesDe(m0)
      .map((x) => '<option value="' + esc(x) + '">')
      .join("") +
    "</datalist>" +
    '<div class="set-note" id="pa-aide">Clé à créer sur : ' +
    esc(m0.aide) +
    '</div><button class="b2" data-a="paadd">Ajouter cette IA</button></div>';
  b += registreHtml();
  b +=
    '<div class="set-sub">Vérifier les IA</div><button class="b2" data-a="tt" id="tt">Tester les IA</button><div id="tres">' +
    testHtml() +
    "</div><div class=\"set-note\">Envoie simplement « 1 » à un modèle de chaque fournisseur pour vérifier qu'il répond (coût minimal). Une panne d'un seul modèle n'écarte pas son fournisseur.</div>";
  h += acc("ia", "robot", "Connexions IA", "Puter, ta propre clé, vérification", b);
  // 6. Journal
  b =
    '<div class="set-note" id="jcount">…</div><div class="set-note">Tout ce qui se passe dans l\'app est enregistré sur ton appareil (y compris tes messages). Les clés sont masquées.</div><div class="j-row" data-a="vj"><span>' +
    ic("oeil", 16) +
    '</span><b>Voir le journal</b><span>›</span></div><textarea id="rep" readonly placeholder="Le journal apparaît ici" style="display:none"></textarea><button class="b2" data-a="jdl">Télécharger le journal complet</button><button class="b2" data-a="jcp">Copier les 300 dernières lignes</button><button class="b2" data-a="jclr">Vider le journal</button>';
  h += acc("jrn", "liste", "Journal technique", "Pour signaler un problème", b);
  h +=
    '<div class="legal-bas">ONNAÏA v' +
    V +
    "<br>Built with Llama" +
    (mail ? '<br><a href="mailto:' + esc(mail) + '">' + esc(mail) + "</a>" : "") +
    "</div>";
  $("#v-set").innerHTML = h;
  // 3.9.2 : réserve Puter du mois (lue chez Puter, sans rien consommer)
  if (puterOK && $("#puter-reserve"))
    puterReserve()
      .then((r) => {
        const z = $("#puter-reserve");
        if (!z || !r || !(r.total > 0)) return;
        const pc = Math.max(0, Math.min(100, Math.round((r.reste / r.total) * 100)));
        z.textContent = " Réserve Puter de ce mois : " + pc + " % restants" + (pc < 10 ? " (Onnaïa utilise les autres IA quand elle est vide)." : ".");
      })
      .catch(() => {});
  setTimeout(majListeVoix, 300);
  JN.count().then((n) => {
    const e = $("#jcount");
    if (e) e.textContent = n + " entrées enregistrées";
  });
}

const modelesDe = (m) => (m.cat && CATALOGUES[m.cat] ? ["*", ...CATALOGUES[m.cat].map((x) => x[0])] : []);

async function tests() {
  const b = $("#tt");
  b.disabled = true;
  b.textContent = "Test en cours…";
  await pret;
  const t00 = Date.now();
  JN.log("test_ias", { debut: true });
  const A = nx.annuaire;
  // Par fournisseur : on essaie ses modèles du moins cher au plus cher (4 au plus) jusqu'à ce que l'un réponde.
  // Un modèle qui échoue est signalé au routage (écarté 24 h s'il est introuvable) : la conversation ne tombera plus dessus.
  const par = {};
  for (const e of entrees().filter(
    (e) => e.actif !== false && !e.horsCatalogue && !(e.fonctionnalites || []).includes("vision"),
  )) {
    const f = A.fournisseurDe(e);
    (par[f] ??= []).push(e);
  }
  const taches = Object.entries(par)
    .map(([f, l]) => [
      f,
      l
        .sort((a, b) => (a.meta?.cout ?? 5) - (b.meta?.cout ?? 5))
        .filter((e) => !A.modeleEnPause(e))
        .slice(0, 4),
    ])
    .filter(([, l]) => l.length);
  const essai = async (e) => {
    const ac2 = new AbortController();
    return Promise.race([
      e.transport({
        fonctionnalite: e.fonctionnalites[0],
        messages: [{ role: "user", content: "Dis bonjour en une phrase courte." }],
        signal: ac2.signal,
        test: true,
      }),
      new Promise((_, ko) =>
        setTimeout(() => {
          ac2.abort();
          ko(Object.assign(new Error("délai dépassé (8 s)"), { status: 408, kind: "timeout" }));
        }, 8000),
      ),
    ]);
  };
  const un = async ([f, l]) => {
    const nom = nomFourn(f);
    let ecartes = 0,
      der = "";
    for (const e of l) {
      const t0 = Date.now();
      try {
        const r = await essai(e);
        if (r && String(r.texte || "").trim()) {
          A.leverPanneFournisseur(f);
          e.panneJusqua = 0;
          const tx = String(r.texte),
            anglais =
              /\b(hello|hi there|the|you|your|what|how can i|help)\b/i.test(tx) &&
              !/\b(bonjour|salut|je|vous|tu|est|une?)\b/i.test(tx);
          return {
            nom,
            ok: true,
            d:
              ((Date.now() - t0) / 1000).toFixed(1) +
              " s" +
              (anglais ? " · ⚠️ a répondu en anglais" : "") +
              (ecartes ? " · " + ecartes + " modèle(s) indisponible(s) écarté(s)" : ""),
          };
        }
        der = "réponse vide";
        A.signalerEchec(e, Object.assign(new Error("Réponse vide"), { kind: "empty" }));
      } catch (x) {
        der = String((x && x.message) || x);
        ecartes++;
        A.signalerEchec(e, x);
        if (A.fournisseurEnPause(f)) break;
      }
    }
    const conseil = /data policy|no endpoints/i.test(der)
      ? " · OpenRouter : sur openrouter.ai → Settings → Privacy, autorise les modèles gratuits, sinon Onnaïa utilise les autres IA"
      : /401|403|auth/i.test(der)
        ? " · clé refusée (vérifie que tu l'as bien copiée)"
        : /failed to fetch|load failed|networkerror/i.test(der) && /^perso-/.test(f)
          ? " · ce fournisseur bloque l'appel direct depuis le navigateur ; mets à jour le relais Onnaïa (Worker) pour que ta clé fonctionne quand même"
          : "";
    return { nom, ok: false, d: der.replace(/^.*?(\d{3})\s*:?\s*/, "erreur $1 : ").slice(0, 90) + conseil };
  };
  // Tous les fournisseurs en même temps ; chaque résultat s'affiche dès qu'il arrive (on n'attend plus le plus lent).
  // Un fournisseur a 20 s au plus en tout (chaque modèle : 8 s), puis il est noté « trop lent ».
  st.tests = taches.map(([f]) => ({ nom: nomFourn(f), enCours: true }));
  const maj = () => {
    const r = $("#tres");
    if (r) r.innerHTML = testHtml();
  };
  maj();
  await Promise.all(
    taches.map((t, i) =>
      Promise.race([
        un(t),
        new Promise((r) =>
          setTimeout(
            () =>
              r({
                nom: nomFourn(t[0]),
                ok: false,
                d: "trop lent (plus de 20 s) : Onnaïa utilise les autres IA en attendant",
              }),
            20000,
          ),
        ),
      ]).then((res) => {
        st.tests[i] = res;
        maj();
      }),
    ),
  );
  if (!puterOK) st.tests.push({ nom: "Puter", ok: null, d: "non connecté" });
  st.tests.push({
    nom: "Relais Onnaïa (Worker)",
    ok: cfV >= 2,
    d:
      cfV >= 2
        ? "v" +
          cfV +
          (cfV >= 3
            ? " · Groq " +
              (cfCaps.groq ? "✓" : "—") +
              " · OpenRouter " +
              (cfCaps.openrouter ? "✓" : "—") +
              " · Web " +
              (cfCaps.web ? "✓" : "—") +
              " · Journal " +
              (cfCaps.journal ? "✓" : "—")
            : " (à mettre à jour)")
        : "indisponible",
  });
  const ep = Object.values(A.etatFournisseurs()).reduce((a, o) => a + o.modelesEnPanne.length, 0);
  if (ep)
    st.tests.push({
      nom: "Modèles écartés",
      ok: null,
      d: ep + " modèle(s) en pause temporaire (les autres du même fournisseur restent utilisés)",
    });
  st.tests.forEach((t) => JN.log("test_ia", { nom: t.nom, ok: t.ok, msg: t.d }));
  JN.log("test_ias", { fin: true, ms: Date.now() - t00 });
  const r = $("#tres");
  if (r) r.innerHTML = testHtml();
  b.disabled = false;
  b.textContent = "▶ Tester mes IA";
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherReglages() {
  $("#v-set").addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (d && d.dataset && d.dataset.acc) st.acc[d.dataset.acc] = d.open;
    },
    true,
  );

  $("#v-set").addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "voxsel") {
      definirVoixNom(t.value);
      S.s("voix", voixNom);
      return;
    }
    if (t.id === "aud-on") {
      S.s("aud", t.checked);
      JN.log("audience_reglage", { etat: t.checked ? "accepte" : "refuse" });
      return;
    }
    if (t.id === "tel-on") {
      S.s("tel", t.checked);
      JN.log("telemetrie", { etat: t.checked ? "accepte" : "refuse" });
      if (t.checked) envoyerRapport();
      return;
    }
    if (t.id === "pa-tpl") {
      const m = MODELES_PERSO[+t.value];
      $("#pa-nom").value = m.nom === "Autre" ? "" : m.nom;
      $("#pa-url").value = m.url;
      $("#pa-model").value = m.model;
      $("#pa-dl").innerHTML = modelesDe(m)
        .map((x) => '<option value="' + esc(x) + '">')
        .join("");
      $("#pa-aide").textContent = m.aide
        ? "Clé à créer sur : " + m.aide
        : "Indique l'adresse de base de l'API (elle se termine souvent par /v1).";
      return;
    }
    if (t.dataset.paOn !== undefined) {
      const p = st.perso[+t.dataset.paOn];
      if (p) {
        p.actif = t.checked;
        if (t.checked && p.probleme) {
          delete p.examen;
          delete p.probleme;
        }
        S.s("perso", st.perso);
        JN.log("perso_bascule", { nom: p.nom, actif: t.checked });
        const y = ($("#v-set") || {}).scrollTop || 0;
        configurer();
        rset();
        upd();
        const vs = $("#v-set");
        if (vs) vs.scrollTop = y;
        toast(p.nom + (t.checked ? " activée" : " désactivée"));
      }
    }
  });

  $("#v-set").addEventListener("click", async (e) => {
    const el = e.target.closest("[data-a]");
    const a = el ? el.dataset.a : null;
    if (!a) return;
    if (a === "ccm") {
      commentCaMarche();
      return;
    }
    if (a === "rtdel") {
      S.s(
        "routines",
        routines().filter((r) => r.id !== el.dataset.id),
      );
      toast("Routine supprimée");
      rset();
      return;
    }
    if (a === "revisite") {
      view("chat");
      setTimeout(() => visite(0), 300);
      return;
    }
    if (a === "theme") {
      S.s("theme", el.dataset.k);
      appliquerApparence();
      rset();
      return;
    }
    if (a === "taille") {
      S.s("taille", +el.dataset.k);
      appliquerApparence();
      rset();
      return;
    }
    if (a === "expertset") {
      S.s("expert", el.dataset.k === "1");
      JN.log("expert", { on: el.dataset.k === "1" });
      appliquerApparence();
      rset();
      render();
      return;
    }
    if (a === "modeset") {
      S.s("mode", el.dataset.k);
      appliquerApparence();
      rset();
      return;
    }
    if (a === "pl") {
      if (puterOK) {
        try {
          await window.puter.auth.signOut();
        } catch {}
        location.reload();
      } else puterConnexion();
    } else if (a === "inst") {
      FR.hidden = false;
      FR.innerHTML =
        '<div class="frb"><h2>Installer Onnaïa</h2>' +
        installHtml() +
        '<button class="b2" data-a="frclose">Fermer</button></div>';
    } else if (a === "fbgo") envoyerAvis();
    else if (a === "paadd") {
      try {
        nx.annuaire.limitesApprises = {};
      } catch {} // clé ajoutée ou remplacée : on oublie les limites apprises
      if (!peut("byok")) return toast("Les clés personnelles sont incluses dans les offres Pro et Ultra.");
      const nom = $("#pa-nom").value.trim() || MODELES_PERSO[+$("#pa-tpl").value].nom,
        url = $("#pa-url").value.trim(),
        key = $("#pa-key").value.trim(),
        model = $("#pa-model").value.trim();
      const tp = MODELES_PERSO[+$("#pa-tpl").value],
        cat =
          tp && tp.cat && url.replace(/\/+$/, "") === tp.url.replace(/\/+$/, "")
            ? tp.cat
            : tp && tp.cat && /TON_ACCOUNT_ID/.test(tp.url)
              ? tp.cat
              : undefined;
      if (!/^https:\/\//i.test(url)) return toast("L'adresse doit commencer par https://");
      if (/TON_ACCOUNT_ID/.test(url))
        return toast("Remplace TON_ACCOUNT_ID par l'identifiant de ton compte Cloudflare");
      if (key.length < 8) return toast("Colle ta clé API");
      if (!model) return toast("Indique le modèle");
      if (st.perso.some((p) => persoId(p) === persoId({ nom }))) return toast("Une IA porte déjà ce nom");
      let extra = {};
      if (model === "*" && !cat) {
        const bt = el;
        bt.disabled = true;
        bt.textContent = "Vérification de la clé et recherche des modèles…";
        const defauts =
          tp && url.replace(/\/+$/, "") === String(tp.url).replace(/\/+$/, "") && Array.isArray(tp.defauts)
            ? tp.defauts
            : null;
        try {
          let ids = defauts && tp.sansListe ? defauts.slice() : null;
          const detail = new Map(),
            wu = cfCaps.byok ? WORKER_URL : "";
          if (!ids) {
            try {
              ids = await listerModelesPerso({
                url,
                apiKey: key,
                fetchFn: (...x) => fetch(...x),
                workerUrl: wu,
                detail,
              });
            } catch (e0) {
              if (!defauts || (e0 && e0.kind === "auth")) throw e0;
              ids = [];
            }
          }
          if (!ids.length && defauts) ids = defauts.slice();
          // 3.9.2 : plus d'examen (il consommait la clé) : TOUS les modèles de conversation sont gardés, niveau estimé puis corrigé par l'usage
          const liste = ids.map((id) => detail.get(id) || id);
          const choix = equipeSansExamen(liste);
          const autresCap = modelesParFonction(liste),
            nCap = ["images", "retouche", "video", "musique", "voix", "transcription"].reduce(
              (n, k) => n + autresCap[k].length,
              0,
            );
          if (!choix.length && !nCap) {
            bt.disabled = false;
            bt.textContent = "Ajouter cette IA";
            const msg = "Aucun modèle de conversation trouvé chez " + nom + ". Vérifie l'adresse, ou écris un modèle précis.";
            const z = $("#pa-aide");
            if (z) {
              z.textContent = "⚠️ " + msg;
              z.style.color = "var(--err, #c62828)";
            }
            return toast(msg);
          }
          extra = { choix, ids: ids.slice(0, 400), nbModeles: ids.length, examen: Date.now(), v32: 1 };
          JN.log("perso_modeles", { nom, n: ids.length, choix: choix.length, capacites: nCap });
        } catch (e) {
          bt.disabled = false;
          bt.textContent = "Ajouter cette IA";
          JN.log("perso_modeles", {
            nom,
            ok: false,
            kind: e && e.kind,
            msg: String((e && e.message) || e).slice(0, 160),
          });
          return toast(
            e && e.kind === "auth"
              ? "Clé refusée par " + nom + " : " + String(e.message || "").slice(0, 120)
              : "Impossible de lire les modèles de " +
                  nom +
                  " (" +
                  String((e && e.message) || e).slice(0, 120) +
                  "). Vérifie l'adresse, ou écris un modèle précis.",
          );
        }
      }
      st.perso.push({ nom, url, apiKey: key, model, actif: true, ...(cat ? { cat } : {}), ...extra });
      S.s("perso", st.perso);
      JN.log("perso_ajout", { nom, url: url.replace(/\/\/([^/]+).*/, "//$1"), model });
      toast(
        extra.choix
          ? nom +
              " ajouté : " +
              extra.choix.length +
              " modèle" +
              (extra.choix.length > 1 ? "s" : "") +
              " retenu" +
              (extra.choix.length > 1 ? "s" : "") +
              " après examen (sur " +
              extra.nbModeles +
              ")"
          : "IA ajoutée",
      );
      setTimeout(() => location.reload(), 900);
    } else if (a === "padel") {
      const p = st.perso[+el.dataset.i];
      if (p && confirm("Supprimer « " + (p.nom || p.model) + " » ?")) {
        st.perso.splice(+el.dataset.i, 1);
        S.s("perso", st.perso);
        JN.log("perso_suppression", { nom: p.nom });
        location.reload();
      }
    } else if (a === "leg") {
      e.preventDefault();
      st.legal = el.dataset.p;
      view("guide");
    } else if (a === "dexp") {
      const blob = new Blob(
        [
          JSON.stringify(
            {
              app: "ONNAÏA",
              version: V,
              exporte: new Date().toISOString(),
              conversations: st.convs,
              identifiant_rapport: deviceId(),
              memoire: nx.memoires,
              ia_personnelles: st.perso.map((p) => ({ ...p, apiKey: "***" })),
            },
            null,
            1,
          ),
        ],
        { type: "application/json" },
      );
      const u = URL.createObjectURL(blob),
        x = document.createElement("a");
      x.href = u;
      x.download = "onnaia-mes-donnees.json";
      document.body.appendChild(x);
      x.click();
      setTimeout(() => {
        x.remove();
        URL.revokeObjectURL(u);
      }, 4000);
      toast("Données exportées");
    } else if (a === "vj") {
      const r = $("#rep");
      if (r) {
        if (r.style.display === "none") {
          const all = await JN.all();
          r.value = all.length
            ? all
                .slice(-200)
                .map((x) => {
                  const { t, type, _k, ...rest } = x;
                  return String(t).slice(11, 19) + " " + type + " " + JSON.stringify(rest);
                })
                .join("\n")
            : "Journal vide.";
          r.style.display = "block";
        } else r.style.display = "none";
      }
    } else if (a === "tt") tests();
    else if (a === "jdl") {
      const all = await JN.all();
      const blob = new Blob(
        [
          JSON.stringify(
            { app: "ONNAÏA", version: V, exporte: new Date().toISOString(), entrees: all },
            null,
            1,
          ),
        ],
        { type: "application/json" },
      );
      const u = URL.createObjectURL(blob),
        x = document.createElement("a");
      x.href = u;
      x.download = "onnaia-journal-" + Date.now() + ".json";
      document.body.appendChild(x);
      x.click();
      setTimeout(() => {
        x.remove();
        URL.revokeObjectURL(u);
      }, 4000);
      toast("Journal exporté (" + all.length + " lignes)");
    } else if (a === "jcp") {
      const all = await JN.all();
      toast(
        (await copy(JSON.stringify(all.slice(-300)))) ? "Copié (300 dernières lignes)" : "Copie impossible",
      );
    } else if (a === "jclr") {
      if (confirm("Vider tout le journal ?")) {
        await JN.clear();
        S.s("tel_t", "");
        toast("Journal vidé");
        rset();
      }
    } else if (a === "voxt") {
      lire("Bonjour, je suis Onnaïa. Voici ma voix. Que puis-je faire pour toi ?");
    } else if (a === "memdel") {
      nx.memoires.splice(+el.dataset.i, 1);
      S.s("memoires", nx.memoires);
      rset();
    } else if (a === "instrok") {
      S.s(
        "instructions",
        String(($("#instr") || {}).value || "")
          .trim()
          .slice(0, 1500),
      );
      toast("Instructions enregistrées");
      JN.log("instructions", { n: String(S.g("instructions", "")).length });
    } else if (a === "asadd") {
      const n = ($("#as-n").value || "").trim(),
        c = ($("#as-c").value || "").trim(),
        em = ($("#as-e").value || "").trim() || "🧩";
      if (n.length < 2 || c.length < 10) return toast("Donne un nom et des consignes à ton assistant");
      const l = assistantsPerso();
      l.push({
        id: "perso-" + slugp(n) + "-" + Date.now().toString(36).slice(-4),
        e: em.slice(0, 4),
        nom: n.slice(0, 40),
        d: c.slice(0, 60),
        consignes: c.slice(0, 1500),
      });
      S.s("assistants", l);
      toast("Assistant créé");
      rset();
    } else if (a === "asdocs") {
      const x = assistantsPerso()[+el.dataset.i];
      if (x) documentsAssistant(x.id);
    } else if (a === "trout") {
      transfertEnvoyer();
    } else if (a === "trin") {
      transfertRecevoir("");
    } else if (a === "asshare") {
      const x = assistantsPerso()[+el.dataset.i];
      if (x) partagerAssistant(x);
    } else if (a === "aslien") {
      const r = decoderAssistant(($("#as-lien").value || "").trim());
      if (!r) return toast("Ce lien d'assistant est incomplet ou abîmé");
      proposerAssistant(r);
    } else if (a === "asdel") {
      const l = assistantsPerso();
      const x = l[+el.dataset.i];
      if (x && confirm("Supprimer l'assistant « " + x.nom + " » ?")) {
        l.splice(+el.dataset.i, 1);
        S.s("assistants", l);
        rset();
        majModes();
      }
    } else if (a === "memclr") {
      nx.memoires = [];
      S.s("memoires", []);
      rset();
    } else if (a === "all" && confirm("Tout effacer ? Cette action est définitive.")) {
      await JN.clear();
      await IMG.toutEffacer();
      Object.keys(localStorage)
        .filter((k) => k.startsWith("onnaia_"))
        .forEach((k) => localStorage.removeItem(k));
      location.reload();
    }
  });
}
