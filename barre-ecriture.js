// barre-ecriture.js — Barre d'écriture : bouton Assistant, menu d'outils, commandes « / », mentions
// « @ », brouillon, bouton envoyer, retour en bas.
import { ic } from "./icones.js";
import * as JN from "./journal.js";
import { ASSISTANTS, poignee } from "./assistants.js";
import { pleinEcranAppli } from "./applis.js";
import { assistantCourant, assistantsPerso } from "./assistants-ui.js";
import { upd } from "./connexion.js";
import { FR } from "./consentement.js";
import { send } from "./envoi.js";
import { $, S, esc, st, toast } from "./etat.js";
import { changerAssistant, iasForcables } from "./forcer-ia.js";
import { nm } from "./memoire.js";
import { mesures } from "./mise-en-page.js";
import { choisirMode, fermerModes, majModeTete, majModes } from "./modes.js";
import { fermerPanneau, panneauOuvert } from "./panneau-creations.js";
import { ouvrirPrompts } from "./prompts-ui.js";
import { ouvrirStudio } from "./studio-integration.js";
import { ouvrirDocument, ouvrirVocal } from "./vocal-document.js";

// Bouton Assistant dans la barre d'écriture (à la place de l'ancien menu ✦) : on change d'assistant en un geste
export function majBoutonAssistant() {
  const b = $("#outils");
  if (!b) return;
  const a = assistantCourant(),
    perso = a && a.id !== "general";
  const nom = a ? a.nom : "Onnaïa";
  b.classList.toggle("on", !!perso);
  b.setAttribute(
    "aria-label",
    "Assistant : " + nom + ". Touche pour en changer",
  );
  const n = $("#outils-nom");
  if (n) n.textContent = nom;
}

// Menu du bouton « + » (3.9.0) : nouvelle conversation, photo ou fichier, assistant, mode Local.
// Les boutons gardent leurs identifiants d'origine (#nw, #att, #outils, #modeia) et leurs actions.
export function fermerPlus() {
  const m = $("#menu-plus");
  if (m && !m.hidden) {
    m.hidden = true;
    $("#plus").setAttribute("aria-expanded", "false");
  }
}

function basculerPlus() {
  const m = $("#menu-plus");
  if (!m) return;
  if (!m.hidden) return fermerPlus();
  fermerOutils();
  fermerModes();
  m.hidden = false;
  $("#plus").setAttribute("aria-expanded", "true");
  const p = m.querySelector("button");
  if (p && !matchMedia("(pointer:coarse)").matches) p.focus();
}

export function fermerOutils() {
  const m = $("#menu-outils");
  if (m && !m.hidden) {
    m.hidden = true;
    $("#outils").setAttribute("aria-expanded", "false");
  }
}

export function preremplir(t) {
  const i = $("#in");
  i.value = t;
  i.dispatchEvent(new Event("input"));
  i.focus();
  try {
    i.setSelectionRange(t.length, t.length);
  } catch {}
}

function outil(k) {
  fermerOutils();
  JN.log("outil", { k });
  if (k === "rfx" || k === "rch" || k === "approfondi" || k === "reflexion" || k === "agents") {
    choisirMode("reflexion");
    return;
  }
  if (k === "cmp" || k === "duel" || k === "comparer") {
    choisirMode("comparer");
    if (k === "duel") {
      st.cmpSuivant = "aveugle";
      majModeTete();
    }
    return;
  }
  if (k === "studio") {
    choisirMode("studio");
    return;
  }
  if (k === "doc") {
    choisirMode("document");
    return;
  }
  if (k === "voc") {
    choisirMode("vocal");
    return;
  }
  if (k === "rfx") {
    st.reflexion = !st.reflexion;
    S.s("reflexion", st.reflexion);
    toast(
      st.reflexion
        ? "🧠 Réflexion approfondie activée : réponses plus solides, un peu plus lentes"
        : "Réflexion approfondie désactivée",
    );
  } else if (k === "rch") {
    st.recherche = !st.recherche;
    majModes();
    toast(
      st.recherche
        ? "🔎 Recherche approfondie activée pour tes messages (touche l'étiquette pour l'arrêter)"
        : "Recherche approfondie arrêtée",
    );
  } else if (k === "prompts") {
    ouvrirPrompts();
    return;
  } else if (k === "cmp" || k === "duel") {
    const v = k === "cmp" ? "ouvert" : "aveugle";
    st.comparer = st.comparer === v ? null : v;
    toast(
      st.comparer
        ? v === "ouvert"
          ? "Comparaison : ton prochain message ira à 3 IA à la fois"
          : "Duel à l'aveugle : ton prochain message ira à 2 IA anonymes"
        : "Comparaison annulée",
    );
  } else if (k === "img") preremplir("Génère une image de ");
  else if (k === "studio") {
    ouvrirStudio();
    return;
  } else if (k === "doc") ouvrirDocument("");
  else if (k === "voc") ouvrirVocal();
  else if (k === "as") choisirAssistant();
  else if (k === "code") preremplir("Écris et exécute un code Python qui ");
  else if (k === "min") preremplir("Minuteur 5 minutes");
  else if (k === "mission") preremplir("Organise-moi ");
  else if (k === "appli") preremplir("Crée une mini-appli : ");
  else if (k === "action" || k === "mail") preremplir("Écris un mail à ");
  else if (k === "sms") preremplir("Envoie un SMS à ");
  else if (k === "agenda") preremplir("Ajoute à mon agenda : ");
  else if (k === "hl") {
    reglerLocal(!st.horsLigne);
    toast(
      st.horsLigne
        ? "Mode Local : Onnaïa répond sans IA, sur ton appareil. Demande-lui simplement."
        : "Mode normal : chaque réponse vient de la meilleure IA disponible",
    );
  }
  majModes();
}

export function choisirAssistant() {
  const a = assistantCourant(),
    tous = [...ASSISTANTS, ...assistantsPerso()];
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Choisir un assistant</h2><p class="note">L\'assistant donne un rôle à Onnaïa pour cette conversation. Crée les tiens dans Réglages → Personnalisation.</p><div class="choix-as">' +
    tous
      .map(
        (x) =>
          '<button type="button" data-a="aschoix" data-id="' +
          esc(x.id) +
          '" class="' +
          (x.id === a.id ? "on" : "") +
          '"><span>' +
          (x.ic ? ic(x.ic, 18) : x.e ? esc(x.e) : ic("personne", 18)) +
          " <b>" +
          esc(x.nom) +
          "</b></span><small>" +
          esc(x.d || "") +
          "</small></button>",
      )
      .join("") +
    '</div><button class="b2" data-a="frclose">Fermer</button></div>';
}

// Commandes « / » : taper « / » au début du message affiche les raccourcis (outils et assistants)
const COMMANDES = () => [
  {
    c: "/reflexion",
    t: "Mode Réflexion (recherche et réflexion de plusieurs IA)",
    k: "reflexion",
  },
  { c: "/studio", t: "Studio de création", k: "studio" },
  { c: "/comparer", t: "Comparer les IA", k: "comparer" },
  { c: "/image", t: "Créer une image", k: "img" },
  { c: "/approfondi", t: "Mode Réflexion", k: "approfondi" },
  { c: "/recherche", t: "Mode Réflexion", k: "rch" },
  { c: "/agents", t: "Mode Réflexion", k: "agents" },
  { c: "/document", t: "Mode document", k: "doc" },
  { c: "/vocal", t: "Conversation vocale", k: "voc" },
  { c: "/prompts", t: "Mes prompts enregistrés", k: "prompts" },
  { c: "/code", t: "Exécuter du code", k: "code" },
  { c: "/minuteur", t: "Minuteur", k: "min" },
  { c: "/appli", t: "Mini-appli (quiz, jeu, outil…)", k: "appli" },
  { c: "/mission", t: "Mission (organiser un projet)", k: "mission" },
  { c: "/mail", t: "Préparer un mail", k: "mail" },
  { c: "/sms", t: "Préparer un SMS", k: "sms" },
  { c: "/agenda", t: "Ajouter à l'agenda", k: "agenda" },
  { c: "/assistant", t: "Choisir un assistant", k: "as" },
  { c: "/ia", t: "Voir les IA que tu peux forcer", ia: "liste" },
  { c: "/auto", t: "Laisser Onnaïa choisir l'IA", ia: "auto" },
  ...(() => {
    try {
      return [...iasForcables().entries()].map(([k, x]) => ({
        c: "/" + k,
        t: "Utiliser " + x.nom + (x.perso ? " (ta clé)" : ""),
        ia: k,
      }));
    } catch {
      return [];
    }
  })(),
  ...[...ASSISTANTS.slice(1), ...assistantsPerso()].map((a) => ({
    c: "/" + String(a.id).replace(/^perso-/, ""),
    t: (a.ic || !a.e ? "" : a.e + " ") + a.nom,
    as: a.id,
  })),
];

let slashSel = 0;

function majSlash() {
  const i = $("#in"),
    box = $("#slash"),
    v = i.value;
  if (/^@[\wàâçéèêëîïôûùüÿœ-]*$/i.test(v)) {
    majMention(v);
    return;
  }
  if (!/^\/[\wàâçéèêëîïôûùüÿœ-]*$/i.test(v)) {
    box.hidden = true;
    return;
  }
  const q = nm(v.slice(1)),
    rang = (x) => {
      const c = nm(x.c.slice(1)),
        t = nm(x.t);
      return c.startsWith(q)
        ? 0
        : (" " + t).includes(" " + q)
          ? 1
          : (c + " " + t).includes(q)
            ? 2
            : 9;
    },
    l = COMMANDES()
      .map((x) => [rang(x), x])
      .filter((y) => y[0] < 9)
      .sort((a, b) => a[0] - b[0])
      .map((y) => y[1])
      .slice(0, 8);
  if (!l.length) {
    box.hidden = true;
    return;
  }
  slashSel = Math.min(slashSel, l.length - 1);
  box.innerHTML = l
    .map(
      (x, n) =>
        '<button type="button" role="option" data-slash="' +
        n +
        '" class="' +
        (n === slashSel ? "sel" : "") +
        '" aria-selected="' +
        (n === slashSel) +
        '"><b>' +
        esc(x.c) +
        "</b> " +
        esc(x.t) +
        "</button>",
    )
    .join("");
  box.hidden = false;
  box._l = l;
  try {
    mesures();
  } catch {}
}

function majMention(v) {
  const box = $("#slash"),
    q = nm(v.slice(1)),
    l = [...ASSISTANTS.slice(1), ...assistantsPerso()]
      .map((a) => ({
        c: "@" + poignee(a),
        t: (a.ic || !a.e ? "" : a.e + " ") + a.nom + " · pour ce message",
        mention: poignee(a),
        n: nm(a.nom),
      }))
      .filter(
        (x) => !q || x.mention.startsWith(q) || (" " + x.n).includes(" " + q),
      )
      .slice(0, 8);
  if (!l.length) {
    box.hidden = true;
    return;
  }
  slashSel = Math.min(slashSel, l.length - 1);
  box.innerHTML = l
    .map(
      (x, n) =>
        '<button type="button" role="option" data-slash="' +
        n +
        '" class="' +
        (n === slashSel ? "sel" : "") +
        '" aria-selected="' +
        (n === slashSel) +
        '"><b>' +
        esc(x.c) +
        "</b> " +
        esc(x.t) +
        "</button>",
    )
    .join("");
  box.hidden = false;
  box._l = l;
  try {
    mesures();
  } catch {}
}

function choisirSlash(n) {
  const box = $("#slash"),
    x = box._l && box._l[n];
  if (!x) return;
  if (x.ia) {
    box.hidden = true;
    if (x.ia === "liste" || x.ia === "auto") {
      $("#in").value = "";
      send("/" + (x.ia === "liste" ? "ia" : "auto"));
    } else preremplir("/" + x.ia + " ");
    return;
  }
  if (x.mention) {
    box.hidden = true;
    preremplir("@" + x.mention + " ");
    return;
  }
  box.hidden = true;
  $("#in").value = "";
  $("#in").dispatchEvent(new Event("input"));
  if (x.as) changerAssistant(x.as);
  else outil(x.k);
}

export const IC_SEND =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"></path><path d="M22 2 15 22l-4-9-9-4 20-7z"></path></svg>';

export const IC_STOP =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"></rect></svg>';

export function updSb() {
  const b = $("#sb");
  if (!b) return;
  b.disabled = false;
  const h = st.busy ? IC_STOP : IC_SEND;
  if (b.innerHTML !== h) b.innerHTML = h;
}

/* Mode Local (réponses sur l'appareil, sans IA) : un seul endroit pour l'allumer ou l'éteindre.
   3.9.1 : il s'allume aussi tout seul quand la limite de messages du jour d’Onnaïa est atteinte (`auto`),
   et s'éteint tout seul le lendemain, ou dès qu'un compte ou Puter donne de nouveau accès aux IA. */
const JOUR_RELAIS = () => new Date().toISOString().slice(0, 10); // même journée que le relais (remise à zéro à minuit UTC)

export function reglerLocal(on, auto = false) {
  st.horsLigne = !!on;
  S.s("horsligne", st.horsLigne);
  S.s("local_auto", on && auto ? JOUR_RELAIS() : null); // un choix de l'utilisateur annule le mode automatique
  upd();
  majModes();
}

/** Limite du jour atteinte : passe en mode Local. → true si le mode vient d'être allumé. */
export function localQuota() {
  if (st.horsLigne) return false;
  reglerLocal(true, true);
  JN.log("mode", { local: true, auto: "quota" });
  return true;
}

/** Éteint le mode Local automatique : nouvelle journée, ou accès retrouvé (`acces` : compte ouvert, Puter connecté). */
export function finLocalQuota(acces = false) {
  const j = S.g("local_auto", null);
  if (!j || (!acces && j === JOUR_RELAIS())) return;
  if (!st.horsLigne) return S.s("local_auto", null);
  reglerLocal(false);
  JN.log("mode", { local: false, auto: acces ? "acces" : "jour" });
  toast(acces ? "Mode IA de retour" : "Nouvelle journée : Onnaïa repasse en mode IA");
}

export const invite = () => (innerWidth < 400 ? "Message…" : "Écris à ONNAÏA…");

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherBarreEcriture() {
  $("#modeia").onclick = () => {
    reglerLocal(!st.horsLigne);
    JN.log("mode", { local: st.horsLigne });
    toast(
      st.horsLigne
        ? "Mode Local : Onnaïa répond sans IA, sur ton appareil. Demande-lui simplement."
        : "Mode IA : chaque réponse vient de la meilleure IA disponible",
    );
    $("#in").focus();
  };

  $("#plus").onclick = (e) => {
    e.stopPropagation();
    basculerPlus();
  };
  // un choix dans le menu le referme (phase de capture : avant l'action du bouton)
  $("#menu-plus").addEventListener(
    "click",
    (e) => {
      if (e.target.closest("button")) fermerPlus();
    },
    true,
  );

  $("#outils").onclick = (e) => {
    e.stopPropagation();
    fermerModes();
    choisirAssistant();
  };

  majBoutonAssistant();

  $("#menu-outils").addEventListener("click", (e) => {
    const b = e.target.closest("[data-outil]");
    if (b) outil(b.dataset.outil);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#menu-outils,#outils")) fermerOutils();
    if (!e.target.closest("#menu-plus,#plus")) fermerPlus();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if ($("#menu-plus") && !$("#menu-plus").hidden) $("#plus").focus();
      fermerPlus();
      fermerOutils();
      const p = document.querySelector(".appli.plein");
      if (p) pleinEcranAppli(p, false);
      else if (FR.hidden && panneauOuvert()) fermerPanneau();
    }
  });

  $("#in").addEventListener("input", () => {
    slashSel = 0;
    majSlash();
  });

  $("#in").addEventListener(
    "keydown",
    (e) => {
      const box = $("#slash");
      if (box.hidden) return;
      const n = (box._l || []).length;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        slashSel = (slashSel + 1) % n;
        majSlash();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        slashSel = (slashSel - 1 + n) % n;
        majSlash();
      } else if (e.key === "Enter") {
        e.preventDefault();
        e.stopImmediatePropagation();
        choisirSlash(slashSel);
      } else if (e.key === "Escape") {
        box.hidden = true;
      }
    },
    true,
  );

  $("#slash").addEventListener("click", (e) => {
    const b = e.target.closest("[data-slash]");
    if (b) choisirSlash(+b.dataset.slash);
  });

  majModes();

  // Bouton « revenir en bas » quand on remonte dans la conversation
  {
    const box = $("#msgs"),
      bt = $("#descendre");
    if (bt) {
      const maj = () =>
        bt.classList.toggle(
          "vu",
          box.scrollHeight - box.scrollTop - box.clientHeight > 240,
        );
      box.addEventListener("scroll", maj, { passive: true });
      bt.onclick = () => {
        box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
      };
      new MutationObserver(maj).observe(box, {
        childList: true,
        subtree: true,
      });
    }
  }

  $("#in").addEventListener("input", updSb);

  // Brouillon gardé sur l'appareil : un message commencé n'est jamais perdu (appli fermée, page rechargée)
  $("#in").addEventListener("input", () => {
    clearTimeout(st.brT);
    st.brT = setTimeout(() => {
      const v = $("#in").value;
      if (!/^\//.test(v)) S.s("brouillon", v.slice(0, 20000));
    }, 400);
  });

  {
    const br = S.g("brouillon", "");
    if (br && !$("#in").value) {
      $("#in").value = br;
      setTimeout(() => {
        try {
          $("#in").dispatchEvent(new Event("input"));
        } catch {}
      }, 0);
    }
  }

  $("#in").addEventListener("input", (e) => {
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 156) + "px";
  });

  $("#in").addEventListener("keydown", (e) => {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.isComposing &&
      !matchMedia("(pointer:coarse)").matches
    ) {
      e.preventDefault();
      if (!st.busy) send();
    }
  });
}
