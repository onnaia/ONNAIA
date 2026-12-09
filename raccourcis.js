// raccourcis.js — Raccourcis clavier (ordinateur) et leur aide.
import { FR } from "./consentement.js";
import { $, esc, st, toast } from "./etat.js";
import { newChat } from "./historique.js";
import { copy, view } from "./navigation.js";
import { cur0 } from "./sauvegarde-conversations.js";
import { arreter } from "./taches.js";
import { ouvrirDocument } from "./vocal-document.js";

// ---------- Raccourcis clavier (ordinateur) ----------
const RACCOURCIS = [
  ["Ctrl / ⌘ + Maj + O", "Nouvelle conversation"],
  ["Ctrl / ⌘ + K", "Rechercher dans l'historique"],
  ["/", "Écrire un message (ou taper une commande)"],
  ["Ctrl / ⌘ + Maj + C", "Copier la dernière réponse"],
  ["Ctrl / ⌘ + Maj + D", "Mode document"],
  ["Échap", "Arrêter la réponse en cours"],
  ["Ctrl / ⌘ + /", "Afficher ces raccourcis"],
];

function aideRaccourcis() {
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Raccourcis clavier</h2><table class="racc">' +
    RACCOURCIS.map(([k, t]) => "<tr><td><kbd>" + esc(k) + "</kbd></td><td>" + esc(t) + "</td></tr>").join(
      "",
    ) +
    '</table><button class="b2" data-a="frclose">Fermer</button></div>';
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherRaccourcis() {
  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey,
      k = (e.key || "").toLowerCase(),
      saisie = /^(input|textarea|select)$/i.test(e.target.tagName || "") || e.target.isContentEditable,
      couvert = !!document.querySelector("#doc,#vocal") || (FR && !FR.hidden);
    if (couvert && !(mod && k === "/")) return;
    if (mod && e.shiftKey && k === "o") {
      e.preventDefault();
      view("chat");
      newChat();
      $("#in").focus();
    } else if (mod && !e.shiftKey && k === "k") {
      e.preventDefault();
      view("hist");
      setTimeout(() => {
        const q = $("#q");
        if (q) q.focus();
      }, 50);
    } else if (mod && e.shiftKey && k === "c") {
      const c = cur0(),
        m = c && [...c.m].reverse().find((x) => x.r === "ai");
      if (m) {
        e.preventDefault();
        copy(m.c).then((ok) => toast(ok ? "Dernière réponse copiée" : "Copie impossible"));
      }
    } else if (mod && e.shiftKey && k === "d") {
      e.preventDefault();
      ouvrirDocument("");
    } else if (mod && k === "/") {
      e.preventDefault();
      if (FR && !FR.hidden && FR.querySelector(".racc")) FR.hidden = true;
      else aideRaccourcis();
    } else if (
      k === "escape" &&
      st.busy &&
      !document.querySelector("#menu-outils:not([hidden]),#menu-plus:not([hidden]),#slash:not([hidden])")
    ) {
      arreter();
    } else if (e.key === "/" && !mod && !saisie && document.querySelector("#v-chat.on")) {
      e.preventDefault();
      const i = $("#in");
      i.focus();
      if (!i.value) {
        i.value = "/";
        i.dispatchEvent(new Event("input"));
      }
    }
  });
}
