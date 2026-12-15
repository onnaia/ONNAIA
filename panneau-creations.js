// panneau-creations.js — Panneau de droite (métiers, outils, créations) et registre « Mes créations
// » : ouverture, fermeture, dessin, actions.
import { ASSISTANTS } from "./assistants.js";
import * as MET from "./metiers.js";
import * as CR from "./creations.js";
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import * as IMG from "./stockage.js";
import * as MA from "./miniapps.js";
import { render } from "./affichage-messages.js";
import { themeAppli } from "./applis.js";
import { blocsCode } from "./blocs-code.js";
import * as CAN from "./canevas.js";
import * as EXE from "./execution.js";
import { needTools } from "./chargeur-outils.js";
import { FR } from "./consentement.js";
import { $, S, definirPf, esc, st, toast } from "./etat.js";
import { fermerMenus } from "./menus.js";
import { copy, view } from "./navigation.js";
import { md } from "./rendu-markdown.js";
import { cur, cur0, idsImages, save } from "./sauvegarde-conversations.js";
import { ouvrirStudio } from "./studio-integration.js";
import { ouvrirDocument } from "./vocal-document.js";
import { onnaiaDecoupeDispo, onnaiaMontageDispo } from "./medias-onnaia.js";
import { cfCaps, cfV } from "./moteur-ia.js";

// ---------- 3.7 : MÉTIERS, OUTILS ET CRÉATIONS (panneau à droite + registre « Mes créations ») ----------
// Le panneau s'ouvre tout seul quand une demande produit une création (CV, lettre, document, tableau, fichier, image, mini-appli…),
// jamais pour une simple question ; il ne prend pas tout l'écran, se ferme d'un geste et se rouvre par le bouton « Créations ».
export function iconeMetier(id) {
  const a = ASSISTANTS.find((x) => x.id === id);
  return a && a.ic ? a.ic : "equipe";
}

const PNX = { id: null, v: null, ouvert: false };

export const panneauOuvert = () => PNX.ouvert;

export function artefactApres(c, i, demande) {
  const m = c.m[i],
    u = c.m[i - 1];
  if (!m || m.r !== "ai" || m.err || m.cmp || m.img || m.appli || !m.c) return;
  const eq = m.equipe,
    sk = eq && MET.skillParId(eq.si),
    fich = u && u.r === "user" && u.fichier && u.fichier.fmt;
  let type = fich && !u.fichier.inconnu ? "fichier" : (sk && sk.artefact) || null;
  {
    const p0 = CR.derniereDe(c.id);
    if (!type && p0 && ["document", "tableau", "code"].includes(p0.type) && CR.estModification(demande || ""))
      type = p0.type;
  } /* « ajoute mon permis » : suite de la création précédente */
  if (type === "code" && !blocsCode(m.c).some((b) => String(b.code || "").split("\n").length >= 15))
    type = null; /* petit bout de code : il reste dans la conversation */
  if (!type || (type !== "fichier" && type !== "code" && String(m.c).length < 300)) return;
  if (type !== "code" && !CR.estUneVraieCreation(m.c)) {
    JN.log("artefact_evite", { raison: "question", type });
    return;
  } /* 3.7.2 : une question pour en savoir plus n'ouvre ni panneau ni version */
  const prec = CR.derniereDe(c.id),
    meta = { metier: eq ? eq.m : null, skill: eq ? eq.s : null };
  let x = null;
  if (prec && prec.type === type && CR.estModification(demande || ""))
    x = CR.nouvelleVersion(prec.id, m.c, { msg: i, titre: CR.titreDe(m.c, prec.titre), ...meta });
  if (!x)
    x = CR.ajouter({
      type,
      contenu: m.c,
      conv: c.id,
      msg: i,
      ...meta,
      titre: CR.titreDe(m.c, type === "fichier" ? "Fichier" : "Document"),
    });
  if (!x) return;
  m.creation = x.id;
  save();
  render();
  JN.log("artefact", { type, version: x.versions.length, skill: eq ? eq.si : undefined });
} /* 3.9.0 : la création apparaît dans la réponse (carteCreation) ; un appui l'ouvre en grand, rien ne s'ouvre tout seul */

/* 3.9.0 : carte de la création, directement dans la réponse de l'IA. Un appui l'ouvre en grand (plein écran + « Retour »),
   avec télécharger, copier, versions et exécuter. Images, vidéos et musiques sont déjà affichées en entier dans la réponse :
   pour elles, un simple bouton « En grand ». Une mini-appli a déjà sa propre carte (applis.js). */
export function carteCreation(m, i) {
  if (!m || !m.creation || m.err || m.appli) return "";
  const x = elementCreation(m.creation);
  if (!x) return "";
  if (["image", "video", "musique"].includes(x.type))
    return (
      '<button type="button" class="badge badge-cr" data-a="creation" data-i="' +
      i +
      '" aria-label="Ouvrir la création en grand">' +
      ic("agrandir", 12) +
      " En grand</button>"
    );
  const T = CR.TYPES[x.type] || CR.TYPES.document,
    nv = (x.versions || []).length;
  return (
    '<button type="button" class="cr-carte" data-a="creation" data-i="' +
    i +
    '" aria-label="Ouvrir en grand : ' +
    esc(x.titre) +
    '"><span class="cr-carte-i" aria-hidden="true">' +
    ic(T.ic, 20) +
    '</span><span class="cr-carte-t"><b>' +
    esc(x.titre) +
    "</b><small>" +
    esc(T.nom) +
    (nv > 1 ? " · version " + nv : "") +
    " · Toucher pour ouvrir en grand</small></span>" +
    ic("agrandir", 18, "cr-carte-g") +
    "</button>"
  );
}

// msg (facultatif, 3.9.0) : le message qui montre le fichier (une vidéo reprise après redémarrage n'est pas forcément la dernière)
export function artefactMedia(c, type, prompt, mediaId, src, msg = null, outil = null) {
  const m = msg || c.m[c.m.length - 1];
  const k = c.m.indexOf(m);
  const x = CR.ajouter({
    type,
    contenu: String(prompt || ""),
    ref: mediaId || null,
    conv: c.id,
    msg: k >= 0 ? k : c.m.length - 1,
    metier: "Directeur artistique",
    skill: outil || { image: "Création d'image", video: "Création de vidéo", musique: "Création musicale" }[type] || null,
    titre: String(prompt || CR.nomType(type)).slice(0, 70),
  });
  if (!x) return; /* plus de place : l'utilisateur est prévenu, le fichier reste visible dans la conversation */
  if (m && m.r === "ai") {
    m.creation = x.id;
    save();
    render();
  }
  JN.log("artefact", { type, version: 1 });
} /* déjà affichée en grand dans la conversation : rangée, sans ouvrir le panneau */

export function artefactAppli(c, titre, html, modif) {
  const prec = modif ? CR.derniereDe(c.id, "appli") : null;
  const x = prec
    ? CR.nouvelleVersion(prec.id, html, { titre, msg: c.m.length - 1 })
    : CR.ajouter({
        type: "appli",
        contenu: html,
        conv: c.id,
        msg: c.m.length - 1,
        metier: "Développeur",
        skill: "Mini-appli",
        titre,
      });
  const m = c.m[c.m.length - 1];
  if (m && m.r === "ai" && x) {
    m.creation = x.id;
    save();
    render();
  }
  if (x) {
    JN.log("artefact", { type: "appli", version: x.versions.length });
  }
} /* la mini-appli tourne déjà dans la conversation : pas de 2e copie ouverte */

/* Élément du registre : création d’Onnaïa, création du studio (« studio:… ») ou document (« doc:… ») */
function elementCreation(id) {
  const s = String(id || "");
  if (s.startsWith("studio:")) {
    const h = (S.g("studio", []) || []).find((y) => y && y.id === s.slice(7));
    return h
      ? {
          id: s,
          type: CR.TYPES[h.type] ? h.type : "image",
          titre: String(h.prompt || "Création du studio").slice(0, 70),
          source: "studio",
          metier: "Directeur artistique",
          skill: h.via ? String(h.via).replace(/\s*\(ta clé\)/, "") : null,
          versions: [{ t: h.t, contenu: h.prompt || "", ref: h.mediaId }],
          studio: h.id,
        }
      : null;
  }
  if (s.startsWith("doc:")) {
    let d = null;
    try {
      d = (JSON.parse(localStorage.getItem("onnaia_docs") || "[]") || []).find(
        (y) => y && y.id === s.slice(4),
      );
    } catch {}
    return d
      ? {
          id: s,
          type: "document",
          titre: CR.titreDe(d.texte, "Document sans titre"),
          source: "document",
          versions: [{ t: d.d, contenu: d.texte || "" }],
        }
      : null;
  }
  const x = CR.trouver(s);
  return x ? { ...x, source: "onnaia" } : null;
}

/* 3.7.2 : supprimer une création (toutes ses versions), quelle que soit son origine, sans casser le studio ni la conversation */
export function supprimerCreation(id) {
  const s = String(id || "");
  let ok = false;
  if (s.startsWith("studio:")) {
    const l = S.g("studio", []) || [], h = l.find((y) => y && y.id === s.slice(7));
    if (h) {
      S.s("studio", l.filter((y) => y !== h));
      if (h.mediaId) IMG.supprimer([h.mediaId]);
      ok = true;
    }
  } else if (s.startsWith("doc:")) {
    try {
      const l = JSON.parse(localStorage.getItem("onnaia_docs") || "[]") || [];
      const l2 = l.filter((y) => !(y && y.id === s.slice(4)));
      if (l2.length !== l.length) { localStorage.setItem("onnaia_docs", JSON.stringify(l2)); ok = true; }
    } catch {}
  } else {
    const refs = ((CR.trouver(s) || {}).versions || []).map((v) => v.ref).filter(Boolean);
    ok = CR.supprimer(s); /* l'image ou la mini-appli reste visible dans la conversation : seule la fiche est retirée */
    let modif = false;
    for (const c of st.convs || []) for (const m of c.m || []) if (m && m.creation === s) { delete m.creation; modif = true; }
    if (modif) { save(); render(); }
    /* 3.9.0 : le fichier n'est effacé que s'il n'est plus visible dans aucune conversation */
    if (ok && refs.length) {
      const vus = new Set((st.convs || []).flatMap(idsImages));
      const orphelins = refs.filter((r) => !vus.has(r));
      if (orphelins.length) IMG.supprimer(orphelins);
    }
  }
  if (ok) JN.log("artefact_suppr", { source: s.startsWith("studio:") ? "studio" : s.startsWith("doc:") ? "document" : "onnaia" });
  return ok;
}
function confirmerSuppression(titre) {
  try { return confirm("Supprimer « " + String(titre || "cette création").slice(0, 60) + " » et toutes ses versions ? Cette action est définitive."); } catch { return false; }
}

function panneauEl() {
  let p = $("#artp");
  if (p) return p;
  p = document.createElement("aside");
  p.id = "artp";
  p.setAttribute("role", "complementary");
  p.setAttribute("aria-label", "Création");
  p.hidden = true;
  document.body.appendChild(p);
  const f = document.createElement("div");
  f.id = "artp-fond";
  f.hidden = true;
  f.addEventListener("click", () => retourPanneau());
  document.body.appendChild(f);
  p.addEventListener("click", (e) => {
    const b = e.target.closest("[data-art]");
    if (b) actionPanneau(b.dataset.art, b);
  });
  p.addEventListener("change", (e) => {
    if (e.target.id === "artp-v") {
      PNX.v = +e.target.value;
      dessinerPanneau();
    }
  });
  /* glisser vers la droite pour fermer (téléphone) */
  let x0 = null,
    y0 = 0;
  p.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      x0 = t.clientX;
      y0 = t.clientY;
    },
    { passive: true },
  );
  p.addEventListener(
    "touchend",
    (e) => {
      if (x0 == null) return;
      const t = e.changedTouches[0],
        dx = t.clientX - x0,
        dy = Math.abs(t.clientY - y0);
      x0 = null;
      if (dx > 70 && dy < 50) retourPanneau();
    },
    { passive: true },
  );
  return p;
}

export async function ouvrirPanneau(id, o = {}) {
  const x = elementCreation(id);
  if (!x) {
    toast("Cette création n'est plus disponible sur cet appareil");
    return;
  }
  const p = panneauEl();
  PNX.id = x.id;
  PNX.v = null;
  PNX.ouvert = true;
  PNX.origine = o.origine || null;
  p.hidden = false;
  $("#artp-fond").hidden = false;
  document.documentElement.classList.add("artp-on");
  await dessinerPanneau();
  if (!o.auto)
    setTimeout(() => {
      try {
        p.querySelector('[data-art="fermer"]').focus();
      } catch {}
    }, 50);
  JN.log("panneau", { ouvert: true, auto: !!o.auto, type: x.type });
}

export function fermerPanneau(silencieux) {
  const p = $("#artp");
  if (!p || !PNX.ouvert) return;
  PNX.ouvert = false;
  p.hidden = true;
  const f = $("#artp-fond");
  if (f) f.hidden = true;
  document.documentElement.classList.remove("artp-on");
  PNX.origine = null;
  try {
    const ifr = p.querySelector("iframe");
    if (ifr) ifr.remove();
  } catch {}
  if (!silencieux) JN.log("panneau", { ouvert: false });
}

/* 3.9.4 : fermeture « retour » (bouton Retour, glisser, clic à l'extérieur) : revient à « Mes créations » si on en vient. */
function retourPanneau() {
  const re = PNX.origine === "creations";
  fermerPanneau();
  if (re) ouvrirCreations();
}

// ---------- 3.9.1 : « Ajouter le son » et « Monter mes vidéos » ----------
const sonOk = () => onnaiaMontageDispo(cfV, cfCaps); /* relais v20 : ajout du son et montage */
const decoupeOk = () => onnaiaDecoupeDispo(cfV, cfCaps); /* relais v24 : découpe par plan au montage */
/* Durées (s) des vidéos du film, mesurées à la demande puis gardées ; évite de recharger les blobs. */
const DUR_FILM = new Map();
/* Découpe choisie par plan du film en cours : id → {debut, fin} (s). Vidée à chaque nouveau montage. */
const CUT_FILM = new Map();
let mesureEnCours = false;
async function mesurerDureesFilm() {
  if (mesureEnCours || !CRF.montage) return;
  const aMesurer = CRF.montage.filter((id) => !DUR_FILM.has(id));
  if (!aMesurer.length) return;
  mesureEnCours = true;
  try {
    for (const id of aMesurer) {
      if (!CRF.montage || !CRF.montage.includes(id)) continue;
      const x = elementCreation(id);
      let d = 0;
      try { const blob = x && (await blobCreation(x)); if (blob) d = await dureeVideo(blob); } catch {}
      DUR_FILM.set(id, d || 0);
    }
  } finally {
    mesureEnCours = false;
  }
  if (CRF.montage) listerCreations();
}
async function blobCreation(x, v = null) {
  const ver = v || (x && x.versions && x.versions[x.versions.length - 1]);
  try {
    const u = ver && ver.ref ? await IMG.lire(ver.ref) : null;
    return u ? await (await fetch(u)).blob() : null;
  } catch {
    return null;
  }
}
/** Durée d'une vidéo (secondes) lue par le navigateur ; 0 si inconnue. */
function dureeVideo(blob) {
  return new Promise((ok) => {
    try {
      const u = URL.createObjectURL(blob),
        el = document.createElement("video"),
        fin = (d) => {
          URL.revokeObjectURL(u);
          ok(isFinite(d) && d > 0 ? d : 0);
        };
      el.preload = "metadata";
      el.onloadedmetadata = () => fin(el.duration);
      el.onerror = () => fin(0);
      setTimeout(() => fin(0), 4000);
      el.src = u;
    } catch {
      ok(0);
    }
  });
}

async function dessinerPanneau() {
  const p = $("#artp"),
    x = elementCreation(PNX.id);
  if (!p || !x) return;
  const nv = x.versions.length,
    vi = PNX.v == null ? nv - 1 : Math.max(0, Math.min(PNX.v, nv - 1)),
    v = x.versions[vi],
    T = CR.TYPES[x.type] || CR.TYPES.document,
    texte = ["document", "fichier", "tableau", "code"].includes(x.type);
  const qui = [
    T.nom,
    x.metier ? "par " + (MET.PAR[(ASSISTANTS.find((a) => a.nom === x.metier) || {}).id] || x.metier) : "",
    x.skill || "",
  ]
    .filter(Boolean)
    .join(" · ");
  const vsel =
    nv > 1
      ? '<label class="artp-ver">' +
        ic("versions", 15) +
        '<span class="sr">Version</span><select id="artp-v" aria-label="Version de la création">' +
        x.versions
          .map(
            (y, k) =>
              '<option value="' +
              k +
              '"' +
              (k === vi ? " selected" : "") +
              ">Version " +
              (k + 1) +
              (k === nv - 1 ? " (actuelle)" : "") +
              " · " +
              esc(
                new Date(y.t || Date.now()).toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                }),
              ) +
              "</option>",
          )
          .join("") +
        "</select></label>"
      : "";
  const B = (k, ico, t) =>
    '<button type="button" class="b2 act" data-art="' + k + '">' + ic(ico, 15) + " " + t + "</button>";
  let corps = "",
    act = "";
  if (texte) {
    // 3.8.0 canevas : aperçu d'une page web, exécution du code, graphique d'un tableau de nombres
    const cv = CAN.analyser(v.contenu || "", blocsCode(v.contenu || ""), EXE.langageExecutable);
    PNX.canevas = cv;
    corps = '<div class="bb artp-md">' + md(v.contenu || "") + '</div><div class="artp-sortie" aria-live="polite" hidden></div>';
    act =
      (cv.page ? B("apercu", "oeil", "Aperçu") : "") +
      (cv.exec ? B("executer", "lecture", "Exécuter") : "") +
      (cv.serie ? B("graphique", "graphique", "Graphique") + B("excel", "telecharger", "Excel") : "") +
      B("copier", "copier", "Copier") +
      B("word", "telecharger", "Word") +
      B("pdf", "telecharger", "PDF") +
      B("doc", "document", "Mode document");
  } else if (x.type === "appli") {
    corps =
      '<iframe class="artp-app" title="' + esc(x.titre) + '" sandbox="allow-scripts allow-forms"></iframe>';
    act = B("appdl", "telecharger", "Télécharger") + B("conv", "fleche", "Voir dans la conversation");
  } else {
    let src = null;
    try {
      if (v.ref) src = await IMG.lire(v.ref);
    } catch {}
    corps = src
      ? x.type === "video"
        ? '<video class="artp-media" controls playsinline src="' + esc(src) + '"></video>'
        : x.type === "musique"
          ? '<audio class="artp-media" controls src="' + esc(src) + '"></audio>'
          : '<img class="artp-media" alt="' + esc(x.titre) + '" src="' + esc(src) + '">'
      : '<p class="note">Ce fichier n\'est plus disponible sur cet appareil.</p>';
    corps += v.contenu ? '<p class="artp-desc">' + esc(v.contenu) + "</p>" : "";
    act =
      (src
        ? '<a class="b2 act" download="onnaia-' +
          x.type +
          (x.type === "video" ? ".mp4" : x.type === "musique" ? ".mp3" : ".png") +
          '" href="' +
          esc(src) +
          '">' +
          ic("telecharger", 15) +
          " Télécharger</a>"
        : "") +
      (src && x.type === "video" && sonOk() ? B("son", "journalAudio", "Ajouter le son") : "") +
      B("studio", "palette", "Studio");
  }
  if (x.conv != null && x.source === "onnaia" && !String(act).includes('data-art="conv"'))
    act += B("conv", "fleche", "Conversation");
  act += '<button type="button" class="b2 act artp-suppr" data-art="suppr">' + ic("corbeille", 15) + " Supprimer</button>";
  p.innerHTML =
    '<div class="artp-h"><button type="button" class="artp-retour" data-art="fermer" aria-label="Retour à la conversation">' +
    ic("annuler", 17) +
    ' Retour</button><span class="artp-i" aria-hidden="true">' +
    ic(T.ic, 18) +
    '</span><div class="artp-t"><h2>' +
    esc(x.titre) +
    "</h2><small>" +
    esc(qui) +
    (nv > 1 ? " · version " + (vi + 1) + "/" + nv : "") +
    '</small></div></div>' +
    '<div class="artp-b" tabindex="0" aria-label="Contenu de la création">' +
    vsel +
    '<div class="artp-c">' +
    corps +
    '</div></div><div class="artp-a">' +
    act +
    "</div>";
  if (x.type === "appli") {
    const f = p.querySelector("iframe");
    try {
      f.srcdoc = MA.documentAutonome(v.contenu || "", themeAppli());
    } catch {}
  }
}

async function actionPanneau(k, b) {
  const x = elementCreation(PNX.id);
  if (k === "fermer") {
    retourPanneau();
    return;
  }
  if (!x) return;
  const v = x.versions[PNX.v == null ? x.versions.length - 1 : PNX.v] || x.versions[x.versions.length - 1];
  if (k === "graphpng") return telechargerGraphique(x);
  if (k === "suppr") {
    if (!confirmerSuppression(x.titre)) return;
    const ok = supprimerCreation(x.id);
    fermerPanneau();
    toast(ok ? "Création supprimée" : "Suppression impossible");
    return;
  }
  if (["apercu", "executer", "graphique", "excel"].includes(k)) return actionCanevas(k, b, x, v);
  if (k === "copier") toast((await copy(v.contenu || "")) ? "Copié" : "Copie impossible");
  else if (k === "word" || k === "pdf") {
    toast("Création du fichier…");
    try {
      const T = await needTools(),
        r = await T.makeFile(
          k === "word" ? "docx" : "pdf",
          T.nettoyerPourFichier ? T.nettoyerPourFichier(v.contenu || "") : v.contenu || "",
          x.titre || "onnaia",
          x.titre || "",
        ),
        res = await T.saveBlob(r.blob, r.name);
      toast(res === "cancel" ? "Annulé" : "Fichier prêt : " + r.name);
    } catch (e) {
      toast("Création impossible : " + ((e && e.message) || "erreur"));
    }
  } else if (k === "doc") {
    fermerPanneau();
    ouvrirDocument(v.contenu || "");
  } else if (k === "studio") {
    fermerPanneau();
    ouvrirStudio(x.studio ? { vue: x.studio } : { galerie: true });
  } else if (k === "son") {
    // 3.9.1 : la vidéo est jointe dans la conversation ; l'utilisateur décrit le son voulu puis envoie
    const blob = await blobCreation(x, v);
    if (!blob) return toast("Ce fichier n'est plus disponible sur cet appareil");
    const duree = await dureeVideo(blob);
    fermerPanneau();
    if (!document.querySelector("#v-chat.on")) view("chat");
    definirPf({ name: "video.mp4", size: blob.size, kind: "video", img: null, duree, file: new File([blob], "video.mp4", { type: blob.type || "video/mp4" }) });
    try {
      (await import("./pieces-jointes.js")).chip();
    } catch {}
    const ent = $("#in");
    if (ent) {
      ent.value = "Ajoute le son : ";
      ent.dispatchEvent(new Event("input", { bubbles: true }));
      ent.focus();
    }
    toast("Décris le son voulu (ambiance, bruits, voix), puis envoie");
  } else if (k === "appdl") {
    try {
      const T = await needTools(),
        nom =
          String(x.titre || "mini-appli")
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .replace(/[^\w-]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 50) || "mini-appli";
      const res = await T.saveBlob(
        new Blob([MA.documentAutonome(v.contenu || "", themeAppli())], { type: "text/html;charset=utf-8" }),
        nom + ".html",
      );
      if (res !== "cancel") toast("Fichier prêt : " + nom + ".html");
    } catch {
      toast("Téléchargement impossible");
    }
  } else if (k === "conv") {
    const c = st.convs.find((y) => y.id === x.conv);
    fermerPanneau();
    if (!c) return;
    if (st.cur !== c.id) {
      st.cur = c.id;
      view("chat");
      render();
    } else if (!document.querySelector("#v-chat.on")) view("chat");
    setTimeout(() => {
      const el = document.querySelectorAll("#msgs .m")[x.msg];
      if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 120);
  }
}

// ---------- Canevas (3.8.0) : aperçu, exécution, graphique, Excel, dans le panneau ----------
const couleurCSS = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;

async function actionCanevas(k, b, x, v) {
  const p = $("#artp"),
    cv = PNX.canevas || {},
    md0 = p && p.querySelector(".artp-md"),
    sortie = p && p.querySelector(".artp-sortie");
  if (!md0 || !sortie) return;
  JN.log("canevas", { action: k, type: x.type });
  if (k === "apercu") {
    // Bascule code ↔ aperçu ; la page tourne dans un cadre isolé (aucun accès à Onnaïa ni à ses données)
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on));
    b.lastChild.textContent = on ? " Code" : " Aperçu";
    md0.hidden = on;
    sortie.hidden = !on;
    sortie.innerHTML = on ? '<iframe class="artp-app" title="Aperçu de la page" sandbox="allow-scripts allow-forms"></iframe>' : "";
    if (on) sortie.querySelector("iframe").srcdoc = cv.page;
    return;
  }
  if (k === "executer") {
    if (!cv.exec) return;
    sortie.hidden = false;
    sortie.innerHTML = '<div class="artp-res"><small>Exécution…</small></div>';
    b.disabled = true;
    const r = await (cv.exec.lang === "python" ? EXE.executerPython : EXE.executerJS)(cv.exec.code, {
      onProgress: (t) => {
        const z = sortie.querySelector(".artp-res small");
        if (z) z.textContent = t;
      },
    });
    b.disabled = false;
    sortie.innerHTML =
      '<div class="artp-res' +
      (r.ok ? "" : " err") +
      '"><small>' +
      (r.ok ? "Résultat" : "Erreur") +
      "</small><pre>" +
      esc((r.sortie || "") + (r.erreur ? (r.sortie ? "\n" : "") + r.erreur : "") || "(aucune sortie)") +
      "</pre>" +
      (r.images || []).map((s) => '<img alt="Graphique produit par le code" src="' + esc(s) + '">').join("") +
      "</div>";
    sortie.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return;
  }
  if (k === "graphique") {
    if (!cv.serie) return;
    const type = sortie.dataset.type === "barres" && !sortie.hidden ? "courbe" : "barres";
    sortie.dataset.type = type;
    sortie.hidden = false;
    // Dessiné à la largeur réelle du panneau : le texte reste lisible sur téléphone
    const L = Math.max(300, Math.min(720, Math.round(sortie.clientWidth || md0.clientWidth || 640))),
      H = Math.round(L * 0.62),
      r = Math.min(2, window.devicePixelRatio || 1);
    sortie.innerHTML =
      '<canvas class="artp-graph" width="' + L * r + '" height="' + H * r + '" role="img" aria-label="' + esc("Graphique : " + (cv.serie.titre || x.titre)) + '"></canvas>' +
      '<div class="artp-ga"><button type="button" class="b2 act" data-art="graphique">' + ic("graphique", 15) + " " + (type === "barres" ? "En courbe" : "En barres") + '</button>' +
      '<button type="button" class="b2 act" data-art="graphpng">' + ic("telecharger", 15) + " Image</button></div>";
    const cx = sortie.querySelector("canvas").getContext("2d");
    cx.scale(r, r);
    CAN.dessinerGraphique(cx, cv.serie, {
      type,
      largeur: L,
      hauteur: H,
      texte: couleurCSS("--tx", "#222"),
      grille: couleurCSS("--line", "#ddd"),
      fond: couleurCSS("--card", "#fff"),
      couleurs: [couleurCSS("--brand", "#7c5cff"), "#f2994a", "#27ae60", "#2d9cdb"],
    });
    return;
  }
  if (k === "excel") {
    toast("Création du fichier…");
    try {
      const T = await needTools(),
        f = await T.makeFile("xlsx", v.contenu || "", x.titre || "onnaia", x.titre || ""),
        res = await T.saveBlob(f.blob, f.name);
      toast(res === "cancel" ? "Annulé" : "Fichier prêt : " + f.name);
    } catch (e) {
      toast("Création impossible : " + ((e && e.message) || "erreur"));
    }
  }
}

async function telechargerGraphique(x) {
  const c = $("#artp .artp-graph");
  if (!c) return;
  try {
    const blob = await new Promise((ok) => c.toBlob(ok, "image/png")),
      T = await needTools(),
      nom = "graphique-" + String(x.titre || "onnaia").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) + ".png";
    const res = await T.saveBlob(blob, nom);
    if (res !== "cancel") toast("Image prête : " + nom);
  } catch {
    toast("Téléchargement impossible");
  }
}

/* Registre unique « Mes créations » : recherche, type, date, versions, métier et outil */
let CRF = { q: "", t: "", o: "recent", montage: null }; /* 3.9.0 : o = ordre ; 3.9.1 : montage = ids choisis, dans l'ordre */

export function ouvrirCreations() {
  fermerMenus && fermerMenus();
  CRF.montage = null;
  CUT_FILM.clear();
  FR.hidden = false;
  /* 3.9.0 : un petit bouton « Trier » sous la recherche remplace la rangée de types */
  FR.innerHTML =
    '<div class="frb cr-box"><h2>Mes créations</h2><p class="note">Tout ce qu’Onnaïa a créé pour toi, au même endroit. Touche une création pour la rouvrir.</p>' +
    '<input id="cr-q" type="search" placeholder="Rechercher (titre, métier, outil)…" aria-label="Rechercher dans mes créations" value="' +
    esc(CRF.q) +
    '">' +
    '<details class="cr-tri" id="cr-tri"><summary></summary><div class="cr-f" role="group" aria-label="Trier mes créations">' +
    '<span class="cr-tt">Afficher</span>' +
    TRI_TYPES.map(
      ([k, t]) => '<button type="button" data-crt="' + k + '" aria-pressed="' + (CRF.t === k) + '">' + t + "</button>",
    ).join("") +
    '<span class="cr-tt">Ordre</span>' +
    [
      ["recent", "Plus récentes"],
      ["ancien", "Plus anciennes"],
    ]
      .map(([k, t]) => '<button type="button" data-cro="' + k + '" aria-pressed="' + (CRF.o === k) + '">' + t + "</button>")
      .join("") +
    "</div></details>" +
    '<div class="cr-mt" id="cr-mt" hidden></div><div class="cr-l" id="cr-l"></div><div class="frrow">' +
    (sonOk() ? '<button class="b2" data-a="crmonter">' + ic("video", 16) + " Monter mes vidéos</button>" : "") +
    '<button class="b2" data-a="crstudio">' +
    ic("palette", 16) +
    ' Studio de création</button><button class="b2" data-a="crdoc">' +
    ic("document", 16) +
    ' Mode document</button><button class="b2" data-a="frclose">Fermer</button></div></div>';
  listerCreations();
  $("#cr-q").addEventListener("input", (e) => {
    CRF.q = e.target.value;
    listerCreations();
  });
}

const TRI_TYPES = [
  ["", "Tout"],
  ["image", "Images"],
  ["video", "Vidéos"],
  ["musique", "Musiques"],
  ["document", "Textes"],
  ["code", "Code"],
  ["fichier", "Fichiers"],
  ["tableau", "Tableaux"],
  ["appli", "Mini-applis"],
];

function listerCreations() {
  const z = $("#cr-l");
  if (!z) return;
  if (CRF.montage) return listerMontage(z);
  const mt = $("#cr-mt");
  if (mt) mt.hidden = true;
  let l = [];
  try {
    l = CR.filtrer(CR.registre(), CRF.q, CRF.t);
  } catch {}
  if (CRF.o === "ancien") l = l.slice().reverse();
  document
    .querySelectorAll("[data-crt]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.crt === CRF.t)));
  document
    .querySelectorAll("[data-cro]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cro === CRF.o)));
  const resume = $("#cr-tri summary");
  if (resume)
    resume.textContent =
      "Trier · " +
      (TRI_TYPES.find((x) => x[0] === CRF.t) || TRI_TYPES[0])[1] +
      (CRF.o === "ancien" ? " · plus anciennes" : "");
  z.innerHTML = l.length
    ? l
        .map(
          (x) =>
            '<div class="cr-row"><button type="button" class="cr-i" data-cr="' +
            esc(x.id) +
            '"><span class="mi' +
            (x.thumb ? " cr-vig" : "") +
            '" aria-hidden="true"' +
            (x.thumb ? ' data-vig-ref="' + esc(x.thumb) + '" data-vig-type="' + esc(x.type) + '"' : "") +
            ">" +
            ic((CR.TYPES[x.type] || CR.TYPES.document).ic, 18) +
            '</span><span class="cr-t"><b>' +
            esc(x.titre) +
            "</b><small>" +
            esc(
              [
                CR.nomType(x.type),
                x.d ? new Date(x.d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "",
                x.metier ? "par " + x.metier : "",
                x.skill || "",
                x.nv > 1 ? x.nv + " versions" : "",
              ]
                .filter(Boolean)
                .join(" · "),
            ) +
            '</small></span></button><button type="button" class="ib cr-del" data-crdel="' +
            esc(x.id) +
            '" aria-label="Supprimer « ' +
            esc(x.titre) +
            ' »" title="Supprimer">' +
            ic("corbeille", 17) +
            "</button></div>",
        )
        .join("")
    : '<p class="note cr-vide">' +
      (CRF.q || CRF.t
        ? "Aucune création ne correspond."
        : "Pas encore de création. Demande par exemple un CV, une lettre, un tableau ou une image : elle apparaîtra ici.") +
      "</p>";
  peindreVignettes(z);
}

/* 3.9.4 : miniatures réelles dans la liste (images et vidéos), chargées après coup sans bloquer l'affichage.
   L'icône reste visible tant que le fichier n'est pas lu ; s'il n'est plus là, l'icône reste. */
async function peindreVignettes(z) {
  if (!z) return;
  for (const el of z.querySelectorAll(".cr-vig[data-vig-ref]")) {
    const ref = el.dataset.vigRef,
      type = el.dataset.vigType;
    delete el.dataset.vigRef;
    let src = null;
    try {
      src = await IMG.lire(ref);
    } catch {}
    if (!src || !el.isConnected) continue;
    const m =
      type === "video"
        ? Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "metadata", src: src + "#t=0.1" })
        : Object.assign(document.createElement("img"), { alt: "", loading: "lazy", src });
    m.addEventListener("error", () => m.remove(), { once: true });
    // on garde le badge de position (montage) et on retire seulement l'icône de remplacement
    for (const ch of [...el.childNodes])
      if (!(ch.nodeType === 1 && ch.classList && ch.classList.contains("cr-pos"))) el.removeChild(ch);
    el.insertBefore(m, el.firstChild);
  }
}

// « Monter mes vidéos » : on touche les vidéos dans l'ordre du film, puis « Monter »
function listerMontage(z) {
  let l = [];
  try {
    l = CR.filtrer(CR.registre(), CRF.q, "video");
  } catch {}
  const n = CRF.montage.length,
    mt = $("#cr-mt");
  if (mt) {
    // 3.9.5 — vrai montage : « Ton film » montre les plans dans l'ordre, qu'on réordonne (↑/↓) ou retire (✕).
    const reg = (() => { try { return CR.registre(); } catch { return []; } })();
    const titre = (id) => { const x = reg.find((y) => y.id === id); return (x && x.titre) || "Vidéo"; };
    // Découpe d'un plan (relais v24) : deux champs Début/Fin sous le plan, une fois sa durée mesurée.
    const coupe = (id) => {
      if (!decoupeOk()) return "";
      if (!DUR_FILM.has(id)) return '<span class="cr-cut"><small class="cr-cut-d">mesure de la durée…</small></span>';
      const d = DUR_FILM.get(id);
      if (!(d > 0)) return "";
      const c = CUT_FILM.get(id) || {};
      const deb = Math.max(0, Math.min(+c.debut || 0, d));
      const fin = c.fin == null ? d : Math.max(deb, Math.min(+c.fin, d));
      const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
      return (
        '<span class="cr-cut"><label class="cr-cut-l">Début <input type="number" class="cr-cut-i" data-crcdeb="' +
        esc(id) + '" min="0" max="' + f1(d) + '" step="0.1" inputmode="decimal" value="' + f1(deb) +
        '" aria-label="Début du plan (secondes)"></label><label class="cr-cut-l">Fin <input type="number" class="cr-cut-i" data-crcfin="' +
        esc(id) + '" min="0" max="' + f1(d) + '" step="0.1" inputmode="decimal" value="' + f1(fin) +
        '" aria-label="Fin du plan (secondes)"></label><small class="cr-cut-d">Plan : ' + f1(fin - deb) + ' s / ' + f1(d) + ' s</small></span>'
      );
    };
    const film = n
      ? '<div class="cr-film" aria-label="Ton film, dans l\'ordre">' +
        CRF.montage
          .map(
            (id, k) =>
              '<div class="cr-film-i"><span class="cr-film-n">' +
              (k + 1) +
              '</span><b class="cr-film-t">' +
              esc(titre(id)) +
              '</b><span class="cr-film-b"><button type="button" class="cr-film-x" data-crmup="' +
              esc(id) +
              '" aria-label="Monter ce plan"' +
              (k === 0 ? " disabled" : "") +
              '><span style="display:inline-flex;transform:rotate(180deg)">' +
              ic("bas", 15) +
              '</span></button><button type="button" class="cr-film-x" data-crmdown="' +
              esc(id) +
              '" aria-label="Descendre ce plan"' +
              (k === n - 1 ? " disabled" : "") +
              ">" +
              ic("bas", 15) +
              '</button><button type="button" class="cr-film-x" data-crmdel="' +
              esc(id) +
              '" aria-label="Retirer ce plan">' +
              ic("fermer", 15) +
              "</button></span>" +
              coupe(id) +
              "</div>",
          )
          .join("") +
        "</div>"
      : "";
    mt.hidden = false;
    mt.innerHTML =
      '<p class="note">Touche les vidéos ci-dessous <b>dans l\'ordre du film</b>, puis réordonne-les si besoin.' +
      (decoupeOk() && n ? " Tu peux aussi <b>découper</b> chaque plan (début et fin, en secondes)." : "") +
      ' Onnaïa les assemble avec un fondu entre chacune (5 min et 150 Mo au plus) ; tes vidéos d\'origine sont gardées. Tu pourras ajouter une musique au film terminé.</p>' +
      film +
      '<div class="frrow cr-mt-a"><button type="button" class="b2 pri" data-a="crmonterok"' +
      (n < 2 ? " disabled" : "") +
      ">" +
      ic("video", 16) +
      " Monter" +
      (n ? " (" + n + ")" : "") +
      '</button><button type="button" class="b2" data-a="crmonterno">Annuler</button></div>';
  }
  z.innerHTML = l.length
    ? l
        .map((x) => {
          const k = CRF.montage.indexOf(x.id);
          return (
            '<div class="cr-row"><button type="button" class="cr-i" data-crm="' +
            esc(x.id) +
            '" aria-pressed="' +
            (k >= 0) +
            '"><span class="mi cr-num' +
            (x.thumb ? " cr-vig" : "") +
            '"' +
            (x.thumb ? ' data-vig-ref="' + esc(x.thumb) + '" data-vig-type="video"' : "") +
            ' aria-hidden="true">' +
            (k >= 0 ? '<i class="cr-pos">' + (k + 1) + "</i>" : ic("video", 18)) +
            '</span><span class="cr-t"><b>' +
            esc(x.titre) +
            "</b><small>" +
            esc(
              [x.d ? new Date(x.d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "", k >= 0 ? "position " + (k + 1) : "touche pour l'ajouter"]
                .filter(Boolean)
                .join(" · "),
            ) +
            "</small></span></button></div>"
          );
        })
        .join("")
    : '<p class="note cr-vide">Aucune vidéo dans tes créations pour le moment.</p>';
  peindreVignettes(z);
  if (decoupeOk()) mesurerDureesFilm(); // charge les durées des plans pour permettre la découpe
}

async function lancerMontage() {
  const ids = CRF.montage || [];
  if (ids.length < 2) return;
  toast("Préparation des vidéos…");
  const items = [];
  for (const id of ids) {
    const x = elementCreation(id),
      blob = x && (await blobCreation(x));
    if (!blob) return toast("« " + ((x && x.titre) || "Une vidéo") + " » n'est plus sur cet appareil");
    const duree = DUR_FILM.has(id) ? DUR_FILM.get(id) : await dureeVideo(blob);
    const c = (decoupeOk() && CUT_FILM.get(id)) || {};
    const lim = duree > 0 ? duree : Infinity;
    const debut = Math.max(0, Math.min(+c.debut || 0, lim));
    const fin = c.fin == null ? null : Math.max(debut, Math.min(+c.fin, lim));
    items.push({ blob, titre: x.titre, duree, debut, fin });
  }
  const duree = items.reduce((s, x) => s + Math.max(0, (x.fin == null ? x.duree : x.fin) - (x.debut || 0)), 0),
    poids = items.reduce((s, x) => s + x.blob.size, 0);
  if (duree > 301) return toast("Film trop long : " + Math.round(duree / 60) + " min pour 5 min au plus");
  if (poids > 150e6) return toast("Vidéos trop lourdes : " + Math.round(poids / 1e6) + " Mo pour 150 Mo au plus");
  CRF.montage = null;
  CUT_FILM.clear();
  FR.hidden = true;
  if (!document.querySelector("#v-chat.on")) view("chat");
  const c = cur();
  try {
    (await import("./creation-medias.js")).monterVideos(c, items);
  } catch (e) {
    toast("Montage impossible : " + ((e && e.message) || "erreur"));
  }
  render();
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherPanneauCreations() {
  document.addEventListener("click", (e) => {
    // 3.9.5 — réordonner (↑/↓) ou retirer (✕) un plan du film
    const ro = e.target.closest("[data-crmup],[data-crmdown],[data-crmdel]");
    if (ro && CRF.montage) {
      const d = ro.dataset,
        id = d.crmup || d.crmdown || d.crmdel,
        k = CRF.montage.indexOf(id);
      if (k >= 0) {
        if (d.crmdel !== undefined) CRF.montage.splice(k, 1);
        else {
          const j = d.crmup !== undefined ? k - 1 : k + 1;
          if (j >= 0 && j < CRF.montage.length) { CRF.montage[k] = CRF.montage[j]; CRF.montage[j] = id; }
        }
        listerCreations();
      }
      return;
    }
    const m = e.target.closest("[data-crm]");
    if (m && CRF.montage) {
      const id = m.dataset.crm,
        k = CRF.montage.indexOf(id);
      if (k >= 0) CRF.montage.splice(k, 1);
      else CRF.montage.push(id);
      listerCreations();
      return;
    }
    const mo = e.target.closest('[data-a="crmonter"],[data-a="crmonterok"],[data-a="crmonterno"]');
    if (mo) {
      if (mo.dataset.a === "crmonter") { CRF.montage = []; CUT_FILM.clear(); }
      else if (mo.dataset.a === "crmonterno") { CRF.montage = null; CUT_FILM.clear(); }
      else {
        lancerMontage();
        return;
      }
      listerCreations();
      return;
    }
    const t = e.target.closest("[data-crt]");
    if (t) {
      CRF.t = t.dataset.crt;
      listerCreations();
      const d = $("#cr-tri");
      if (d) d.open = false;
      return;
    }
    const o = e.target.closest("[data-cro]");
    if (o) {
      CRF.o = o.dataset.cro;
      listerCreations();
      const d = $("#cr-tri");
      if (d) d.open = false;
      return;
    }
    const d = e.target.closest("[data-crdel]");
    if (d) {
      const id = d.dataset.crdel, x = CR.registre().find((y) => y.id === id);
      if (x && confirmerSuppression(x.titre)) {
        const ok = supprimerCreation(id);
        if (PNX.ouvert && PNX.id === id) fermerPanneau(true);
        listerCreations();
        toast(ok ? "Création supprimée" : "Suppression impossible");
      }
      return;
    }
    const b = e.target.closest("[data-cr]");
    if (b) {
      FR.hidden = true;
      ouvrirPanneau(b.dataset.cr, { origine: "creations" });
      return;
    }
    const a = e.target.closest('[data-a="crstudio"],[data-a="crdoc"]');
    if (a) {
      FR.hidden = true;
      if (a.dataset.a === "crstudio") ouvrirStudio({ galerie: true });
      else ouvrirDocument("", { liste: true });
    }
  });
  // 3.9.5 — découpe d'un plan (début/fin en secondes), validée à la sortie du champ.
  document.addEventListener("change", (e) => {
    const inp = e.target.closest("[data-crcdeb],[data-crcfin]");
    if (!inp || !CRF.montage) return;
    const id = inp.dataset.crcdeb || inp.dataset.crcfin,
      d = DUR_FILM.get(id) || 0;
    if (!(d > 0)) return;
    const c = CUT_FILM.get(id) || { debut: 0, fin: d };
    if (c.fin == null) c.fin = d;
    const v = Math.max(0, Math.min(parseFloat(inp.value) || 0, d));
    if (inp.dataset.crcdeb != null) c.debut = Math.max(0, Math.min(v, c.fin - 0.3));
    else c.fin = Math.min(d, Math.max(v, c.debut + 0.3));
    CUT_FILM.set(id, c);
    listerCreations();
  });
}
