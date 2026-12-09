// visite.js — Visite guidée de la première ouverture.
import { FR } from "./consentement.js";
import { $, S, esc } from "./etat.js";
import { cur0 } from "./sauvegarde-conversations.js";

// ---------- Visite guidée (première ouverture, une seule fois) ----------
const ETAPES_VISITE = [
  [
    "#in",
    "Écris ici, comme tu parlerais à quelqu'un. Onnaïa comprend la suite de la conversation : « et en plus court ? », « oui, vas-y »…",
  ],
  ["#plus", "Le bouton + : nouvelle conversation, photo ou fichier, choix de l'assistant et mode Local (sans IA)."],
  ["#mic", "Le micro : dicte ton message au lieu de l'écrire."],
  [
    'header [data-v="hist"]',
    "Tes conversations, tes projets, tes créations et tes documents sont ici. Tout reste sur ton appareil.",
  ],
  ["#modesb", "Les modes : Approfondi, Studio de création, Document, Conversation vocale, Comparer les IA."],
];

// Étape montrable : élément présent et visible (en mode simple, le bouton des modes est caché)
const visible = (el) => !!(el && el.offsetParent && getComputedStyle(el).visibility !== "hidden");

// La visite attend qu'aucune fenêtre ne soit ouverte (ex. un assistant partagé à accepter)
export function lancerVisite() {
  if (S.g("visite", 0) || (cur0() && cur0().m.length)) return;
  if (FR && !FR.hidden) {
    setTimeout(lancerVisite, 800);
    return;
  }
  visite(0);
}

export function visite(k = 0) {
  document.querySelectorAll(".visite-cible").forEach((x) => x.classList.remove("visite-cible"));
  let c = $("#visite");
  if (k >= ETAPES_VISITE.length) {
    if (c) c.remove();
    S.s("visite", 1);
    document.removeEventListener("pointerdown", visite.hors, true);
    return;
  }
  const [sel, txt] = ETAPES_VISITE[k],
    cible = document.querySelector(sel);
  if (!visible(cible)) {
    visite(k + 1);
    return;
  }
  cible.classList.add("visite-cible");
  if (!c) {
    c = document.createElement("div");
    c.id = "visite";
    c.setAttribute("role", "dialog");
    c.setAttribute("aria-label", "Visite guidée");
    document.body.appendChild(c);
    visite.hors = (e) => {
      if (!e.target.closest("#visite")) visite(99);
    };
    document.addEventListener("pointerdown", visite.hors, true);
  }
  const montrables = ETAPES_VISITE.map(([x]) => visible(document.querySelector(x))),
    total = montrables.filter(Boolean).length,
    rang = montrables.slice(0, k + 1).filter(Boolean).length;
  c.innerHTML =
    '<p aria-live="polite">' +
    esc(txt) +
    '</p><div class="visite-b"><span>' +
    rang +
    " / " +
    total +
    '</span><button type="button" data-vis="fin">Passer</button><button type="button" class="pri" data-vis="' +
    (k + 1) +
    '">' +
    (rang < total ? "Suivant" : "C'est parti !") +
    "</button></div>";
  const r = cible.getBoundingClientRect();
  c.style.top = (r.top > innerHeight / 2 ? Math.max(8, r.top - c.offsetHeight - 14) : r.bottom + 14) + "px";
  c.onclick = (e) => {
    const b = e.target.closest("[data-vis]");
    if (b) visite(b.dataset.vis === "fin" ? 99 : +b.dataset.vis);
  };
}
