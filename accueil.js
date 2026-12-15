// accueil.js — Écran d'accueil d'une conversation vide : salutation, quatre façons de commencer,
// pastilles, avatar animé du fond.
import { ic } from "./icones.js";
import { assistantCourant } from "./assistants-ui.js";
import { S, esc, expert } from "./etat.js";
import { prenomMem } from "./memoire.js";
import { puterOK } from "./moteur-ia.js";
import { cur0 } from "./sauvegarde-conversations.js";

// ---------- Accueil : salutation personnelle + 4 façons de commencer ----------
// Quatre façons de commencer : un début de phrase à compléter (Onnaïa choisit ensuite la meilleure IA pour ce type de demande)
const INTENTS = [
  ["ecrire", "plume", "Écrire", "Écris "],
  ["coder", "code", "Coder", "Écris un code qui "],
  ["apprendre", "cerveau", "Apprendre", "Explique-moi simplement "],
  ["imaginer", "image", "Imaginer", "Génère une image de "],
];

export const puterVisible = () => !puterOK && !!window.puter && S.g("fr_ok", false);

function pillsHtml() {
  // 3.9.1 : seule la pastille Puter reste sur l'accueil (l'installation est proposée au premier lancement et dans les Réglages).
  // Sans pastille visible, la rangée est masquée : les suggestions descendent à sa place.
  const pv = puterVisible();
  return (
    '<div class="pills"' +
    (pv ? "" : " hidden") +
    '><button id="pbadge" class="pbadge" data-a="pcn" type="button" style="display:' +
    (pv ? "inline-flex" : "none") +
    '">' +
    ic("etincelles", 15) +
    " Débloquer plus d'IA gratuites</button></div>"
  );
}

export function welcome() {
  const p = prenomMem(),
    h = new Date().getHours();
  return (
    '<div class="wel"><h1 class="wel-t">' +
    (h >= 5 && h < 18 ? "Bonjour" : "Bonsoir") +
    (p ? " " + esc(p) : "") +
    '</h1><p class="wel-s">Comment puis-je t\'aider ?</p>' +
    // 3.9.1 : suggestions et pastilles regroupées en bas, juste au-dessus de la barre d'écriture
    '<div class="wel-bas"><div class="intents" role="group" aria-label="Commencer par">' +
    INTENTS.map(
      ([k, ico, t, pre]) =>
        '<button type="button" data-pre="' + esc(pre) + '">' + ic(ico, 16) + " " + t + "</button>",
    ).join("") +
    "</div>" +
    (() => {
      /* 3.9.0 : le choix de l'assistant est dans le menu « + » ; sur l'accueil, seulement en mode expert
         ou quand un assistant autre qu’Onnaïa est choisi (pour qu'on voie avec qui on parle) */
      const a = assistantCourant();
      if (!expert() && (!a || !a.id || a.id === "general")) return "";
      return (
        '<button type="button" class="as-tete" data-a="asmenu">' +
        (a.ic ? ic(a.ic, 15) + " " : esc(a.e || "") + " ") +
        esc(a.nom) +
        " ▾</button>"
      );
    })() +
    pillsHtml() +
    "</div></div>"
  );
}

/* 3.9.1 : l'accueil occupe toute la hauteur libre (CSS) ; les suggestions sont en bas, juste au-dessus de la barre.
   L'avatar et la salutation sont centrés ensemble dans la place qui reste au-dessus des suggestions.
   Décalage commun appliqué par la variable CSS --acc-dec (avatar du fond + marge haute de l'accueil). */
const ESPACE_BAS = 16; // écart minimal entre la salutation et les suggestions
export function centrerAccueil() {
  const r = document.documentElement,
    w = document.querySelector("#msgs > .wel"),
    bas = w && w.querySelector(".wel-bas"),
    s = w && w.querySelector(".wel-s");
  r.style.setProperty("--acc-dec", "0px");
  r.style.removeProperty("--av-mode"); // 3.9.5 (#141) : réinitialise le placement « avatar en mode »
  if (!w || !bas || !s) return;
  const haut = w.getBoundingClientRect().top,
    bloc = s.getBoundingClientRect().bottom - haut, // avatar + salutation, sans décalage
    libre = bas.getBoundingClientRect().top - ESPACE_BAS - haut - bloc;
  r.style.setProperty("--acc-dec", Math.max(0, Math.round(libre / 2)) + "px");
  // 3.9.5 (#141) : en mode (bandeau affiché), l'avatar reste sur l'accueil, réduit et centré dans l'espace libre
  // entre le bas du bandeau et la salutation (il n'est plus masqué derrière le bandeau).
  const av = document.getElementById("bgav"),
    mode = document.getElementById("modetete");
  if (r.classList.contains("avec-mode") && av && av.className === "home" && mode && !mode.hidden) {
    const avw2 = av.querySelector(".avw");
    if (avw2) {
      const mb = mode.getBoundingClientRect().bottom,
        avh = avw2.getBoundingClientRect().height || 120;
      let top = Math.round(mb + (haut - mb - avh) / 2);
      top = Math.max(Math.round(mb + 6), top);
      if (top + avh > haut - 6) top = Math.round(mb + 6); // écran court : juste sous le bandeau
      r.style.setProperty("--av-mode", top + "px");
    }
  }
}
export function syncAv() {
  const b = document.getElementById("bgav");
  if (!b) return;
  const c = cur0(),
    v = document.querySelector(".v.on"),
    chat = !v || v.id === "v-chat";
  const k = chat ? (!c || !c.m.length ? "home" : "chat") : "off";
  if (b.className !== k) b.className = k;
}

const avw = document.querySelector("#bgav .avw");

let dernierAv = "";

function animAv() {
  if (document.hidden || !avw) return;
  const c = cur0();
  if (c && c.m.length && Math.random() < 0.5) return;
  const k = ["doWave", "doWink", "doSpin", "doHop"].filter((x) => x !== dernierAv)[
    Math.floor(Math.random() * 3)
  ];
  dernierAv = k;
  avw.classList.add(k);
  setTimeout(() => avw.classList.remove(k), 2400);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherAccueil() {
  addEventListener("resize", () => requestAnimationFrame(centrerAccueil));
  // 3.9.1 : pendant la saisie, les suggestions de l'accueil s'effacent (téléphone, voir CSS) ; l'avatar reste
  const champ = document.getElementById("in");
  if (champ) {
    champ.addEventListener("focus", () => document.documentElement.classList.add("saisie"));
    champ.addEventListener("blur", () => document.documentElement.classList.remove("saisie"));
  }
  setInterval(animAv, 5200);

  setTimeout(animAv, 1200);
}
