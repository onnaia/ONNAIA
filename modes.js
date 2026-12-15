// modes.js — Modes de fonctionnement (bouton à côté de l'historique) et choix du mode d'une
// conversation.
import { ic } from "./icones.js";
import { centrerAccueil } from "./accueil.js";
import * as JN from "./journal.js";
import { assistantCourant } from "./assistants-ui.js";
import { fermerOutils, majBoutonAssistant } from "./barre-ecriture.js";
import { upd } from "./connexion.js";
import { FR } from "./consentement.js";
import { $, S, esc, st, toast } from "./etat.js";
import { changerAssistant, nomIAForcee } from "./forcer-ia.js";
import { newChat } from "./historique.js";
import { mesures } from "./mise-en-page.js";
import { view } from "./navigation.js";
import { projetDe, projets } from "./projets.js";
import { cur0, save } from "./sauvegarde-conversations.js";
import { ouvrirStudio } from "./studio-integration.js";
import { ouvrirDocument, ouvrirVocal } from "./vocal-document.js";

export function majModes() {
  const m = $("#modes");
  if (!m) return;
  const a = assistantCourant(),
    l = [];
  {
    const p = projetDe(cur0()) || (st.projetSuivant && projets().find((x) => x.id === st.projetSuivant));
    if (p) l.push(["pj", "Projet : " + p.nom]);
  }
  if (a.id !== "general") l.push(["as", (a.ic || !a.e ? "" : a.e + " ") + a.nom]);
  {
    const c = cur0();
    if (c && c.ia) l.push(["ia", "IA : " + nomIAForcee(c.ia)]);
  }
  if (st.comparer) l.push(["cmp", st.comparer === "aveugle" ? "Duel à l'aveugle" : "Comparaison"]);
  if (st.reflexion) l.push(["rfx", "Réflexion approfondie"]);
  if (st.recherche) l.push(["rch", "Recherche approfondie"]);
  m.innerHTML = l
    .map(
      ([k, t]) =>
        "<span>" +
        esc(t) +
        '<button type="button" data-mode="' +
        k +
        '" aria-label="Retirer : ' +
        esc(t) +
        '">✕</button></span>',
    )
    .join("");
  m.hidden = !l.length;
  majBoutonAssistant();
  majModeTete();
  try {
    mesures();
  } catch {}
}

// ---------- MODES DE FONCTIONNEMENT (3.6) : bouton à côté de l'historique, demi-menu, une page par mode ----------
// Seulement des façons de travailler (pas de raccourcis) ; chaque conversation garde son mode et le retrouve dans l'historique.
const MODES = [
  {
    k: "reflexion",
    i: "cerveau",
    t: "Réflexion",
    s: "Onnaïa creuse : recherche sur Internet ou réflexion de plusieurs IA, selon ta question",
  },
  {
    k: "studio",
    i: "palette",
    t: "Studio de création",
    s: "Image, vidéo et musique, avec tous les réglages",
  },
  { k: "reunion", i: "micro", t: "Réunion", s: "Enregistrer, transcrire, compte rendu" },
  { k: "document", i: "document", t: "Document", s: "Rédiger et retoucher un long texte" },
  { k: "vocal", i: "casque", t: "Conversation vocale", s: "Parle, Onnaïa te répond à voix haute" },
  { k: "comparer", i: "colonnes", t: "Comparer les IA", s: "Plusieurs IA côte à côte, ou à l'aveugle" },
];

export const MODE_TETE = {
  reflexion: {
    i: "cerveau",
    t: "Mode Réflexion",
    s: "Onnaïa creuse chaque question : recherche sur Internet et sources quand c'est factuel, réflexion de plusieurs IA quand il faut raisonner. Plus complet et plus lent ; ce mode consomme davantage de quotas et de crédits.",
  },
  approfondi: {
    i: "cerveau",
    t: "Mode approfondi",
    s: "Recherche sur Internet et réflexion de plusieurs IA : réponses plus complètes et sourcées, plus lentes. Ce mode consomme davantage de quotas et de crédits.",
  },
  comparer: {
    i: "colonnes",
    t: "Comparer les IA",
    s: "Chaque message est envoyé à plusieurs IA à la fois. Ce mode consomme davantage de quotas.",
  },
  vocal: { i: "casque", t: "Conversation vocale", s: "Les échanges à voix haute de cette conversation." },
  agents: {
    i: "equipe",
    t: "Agents à plusieurs",
    s: "Chaque demande est répartie entre plusieurs agents (chercheur, planificateur, budget…) qui travaillent en même temps, puis un rédacteur assemble et relit. Plus complet, plus lent. Ce mode consomme davantage de quotas.",
  },
  reunion: {
    i: "micro",
    t: "Réunion",
    s: "Compte rendu d'une réunion enregistrée : pose tes questions sur la réunion ici.",
  },
};

export const ICONE_MODE = { reflexion: "cerveau", approfondi: "cerveau", comparer: "colonnes", vocal: "casque", agents: "equipe", reunion: "micro" };

// Bandeau compact dès que la conversation a commencé (journal 3.6 : 3 à 4 lignes, trop de place sur téléphone) ; le texte complet reste au début, ou en touchant le bandeau.
const MODE_COURT = {
  reflexion: "Creuse · consomme davantage",
  approfondi: "Sourcé · consomme davantage",
  comparer: "Plusieurs IA · consomme davantage",
  vocal: "Échanges à voix haute",
  agents: "Équipe d'IA · consomme davantage",
  reunion: "Compte rendu de réunion",
};

function modeCourant() {
  const c = cur0();
  if (c && c.m.length) return c.mode || null;
  return st.modeSuivant || (c && c.mode) || null;
}

export function majModeTete() {
  const el = $("#modetete");
  if (!el) return;
  const k = modeCourant(),
    d = k && MODE_TETE[k];
  document.documentElement.classList.toggle("avec-mode", !!d);
  {
    const b = $("#modesb");
    if (b) b.classList.toggle("on", !!d);
  }
  if (!d) {
    el.hidden = true;
    el.innerHTML = "";
    requestAnimationFrame(centrerAccueil); // 3.9.5 (#141) : l'avatar reprend sa place normale
    return;
  }
  const c = cur0(),
    cmp = (c && c.m.length ? c.cmp : st.cmpSuivant) || "ouvert",
    compact = !!(c && c.m.length) && !st.modeDetail;
  el.classList.toggle("compact", compact);
  el.innerHTML =
    '<span class="mi" aria-hidden="true">' +
    ic(d.i, compact ? 15 : 18) +
    '</span><div class="mt2"><b>' +
    esc(d.t) +
    "</b><small>" +
    esc(compact ? MODE_COURT[k] || "" : d.s) +
    "</small>" +
    (k === "comparer"
      ? '<div class="seg" role="group" aria-label="Façon de comparer"><button type="button" data-cmp="ouvert" aria-pressed="' +
        (cmp !== "aveugle") +
        '">Côte à côte</button><button type="button" data-cmp="aveugle" aria-pressed="' +
        (cmp === "aveugle") +
        "\">À l'aveugle</button></div>"
      : "") +
    '</div><button type="button" class="mx" data-mt="fermer" title="Quitter ce mode" aria-label="Quitter le mode ' +
    esc(d.t) +
    '">' +
    ic("fermer", 16) +
    "</button>";
  el.hidden = false;
  requestAnimationFrame(centrerAccueil); // 3.9.5 (#141) : replace l'avatar sous le bandeau du mode
}

export function fermerModes() {
  const m = $("#menu-modes");
  if (m && !m.hidden) {
    m.hidden = true;
    $("#modesb").setAttribute("aria-expanded", "false");
  }
}

function ouvrirModes() {
  const m = $("#menu-modes"),
    k = modeCourant();
  m.innerHTML =
    '<div class="mm-t">Modes</div>' +
    MODES.map(
      (o) =>
        '<button type="button" role="menuitem" data-modek="' +
        o.k +
        '"><span class="mi" aria-hidden="true">' +
        ic(o.i, 20) +
        '</span><span class="mt2">' +
        esc(o.t) +
        "<small>" +
        esc(o.s) +
        "</small></span>" +
        (o.k === k ? '<span class="etat">en cours</span>' : "") +
        "</button>",
    ).join("");
  m.hidden = false;
  $("#modesb").setAttribute("aria-expanded", "true");
  const p = m.querySelector("button");
  if (p) p.focus();
}

export function choisirMode(k) {
  fermerModes();
  fermerOutils();
  JN.log("mode", { ouvre: k });
  if (k === "studio") {
    ouvrirStudio();
    return;
  }
  if (k === "document") {
    ouvrirDocument("");
    return;
  }
  if (k === "reunion") {
    import("./reunion-ui.js")
      .then((m) => m.ouvrirReunion())
      .catch(() => toast("Mode réunion indisponible pour le moment"));
    return;
  }
  if (k === "vocal") {
    const c = cur0();
    if (!c || !c.m.length) {
      newChat();
      st.modeSuivant = "vocal";
      majModeTete();
    }
    ouvrirVocal();
    return;
  }
  if (k === "reflexion" || k === "approfondi" || k === "comparer" || k === "agents") {
    newChat();
    st.modeSuivant = k;
    st.cmpSuivant = "ouvert";
    majModeTete();
    view("chat");
    setTimeout(() => {
      try {
        $("#in").focus();
      } catch {}
    }, 60);
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherModes() {
  $("#modes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b) return;
    const k = b.dataset.mode;
    if (k === "ia") {
      const c = cur0();
      if (c) {
        c.ia = undefined;
        save();
      }
      majModes();
      toast("Onnaïa choisit de nouveau l'IA");
      return;
    }
    if (k === "pj") {
      const c = cur0();
      if (c && c.m.length) {
        c.projet = undefined;
        save();
      }
      st.projetSuivant = null;
      majModes();
      toast("Conversation retirée du projet");
      return;
    }
    if (k === "as") changerAssistant("general");
    else if (k === "rfx") {
      st.reflexion = false;
      S.s("reflexion", false);
      majModes();
    } else if (k === "cmp") {
      st.comparer = null;
      majModes();
    } else if (k === "hl") {
      st.horsLigne = false;
      S.s("horsligne", false);
      upd();
      majModes();
      toast("Mode normal : chaque réponse vient de la meilleure IA disponible");
    } else {
      st.recherche = false;
      majModes();
    }
  });

  $("#modetete").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mt],[data-cmp]");
    if (!b) {
      st.modeDetail = !st.modeDetail;
      majModeTete();
      return;
    }
    if (b.dataset.mt === "fermer") {
      JN.log("mode", { quitte: modeCourant() });
      newChat();
      return;
    }
    const v = b.dataset.cmp === "aveugle" ? "aveugle" : "ouvert",
      c = cur0();
    if (c && c.m.length) {
      c.cmp = v;
      save();
    } else st.cmpSuivant = v;
    majModeTete();
    toast(
      v === "aveugle"
        ? "Duel à l'aveugle : 2 IA anonymes, tu votes, puis leurs noms s'affichent"
        : "Côte à côte : 3 IA répondent, tu choisis la meilleure",
    );
  });

  $("#modesb").innerHTML = ic("etincelles", 19);

  $("#modesb").addEventListener("click", (e) => {
    e.stopPropagation();
    const m = $("#menu-modes");
    if (m.hidden) ouvrirModes();
    else fermerModes();
  });

  $("#menu-modes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-modek]");
    if (b) choisirMode(b.dataset.modek);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#menu-modes,#modesb")) fermerModes();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    fermerModes();
    try {
      if (FR && !FR.hidden && !FR.querySelector('[data-a="frok"]')) FR.hidden = true;
    } catch {}
  });
}
