// navigation.js — Changement de page (chat, historique, réglages, guide), copie dans le
// presse-papiers, clavier sur les éléments-boutons.
import { PAGES } from "./legal.js";
import { GUIDE_HTML } from "./guide.js";
import * as JN from "./journal.js";
import { syncAv } from "./accueil.js";
import { $, st } from "./etat.js";
import { newChat, rhist } from "./historique.js";
import { fermerPanneau } from "./panneau-creations.js";
import { rset } from "./reglages.js";

export async function copy(t) {
  try {
    await navigator.clipboard.writeText(t);
    return 1;
  } catch {
    const a = document.createElement("textarea");
    a.value = t;
    document.body.appendChild(a);
    a.select();
    let ok = 0;
    try {
      ok = document.execCommand("copy");
    } catch {}
    a.remove();
    return ok;
  }
}

export function view(v) {
  try {
    if (v !== "chat") fermerPanneau(true);
  } catch {}
  const bar = document.getElementById("bar");
  if (bar) bar.style.display = v === "chat" ? "flex" : "none";
  document.querySelectorAll(".v").forEach((e) => e.classList.toggle("on", e.id === "v-" + v));
  document.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  if (v === "set") rset();
  if (v === "hist") rhist();
  if (v === "guide") rguide();
  syncAv();
}

function rguide() {
  const p = st.legal && PAGES[st.legal];
  $("#v-guide").innerHTML =
    '<button class="b2" data-v="set" style="margin-bottom:12px">← Retour aux paramètres</button><div class="guide">' +
    (p ? "<h2>" + p[0] + "</h2>" + p[1]() : GUIDE_HTML) +
    "</div>";
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherNavigation() {
  // Clavier : les éléments « bouton » qui ne sont pas des <button> réagissent à Entrée et Espace
  document.addEventListener("keydown", (e) => {
    if (
      (e.key === "Enter" || e.key === " ") &&
      e.target &&
      e.target.getAttribute &&
      e.target.getAttribute("role") === "button"
    ) {
      e.preventDefault();
      e.target.click();
    }
  });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v]");
    if (!b) return;
    const v = b.dataset.v;
    const cur = document.querySelector(".v.on")?.id?.replace("v-", "");
    if (b.classList && b.classList.contains("head-center")) {
      if (cur === "chat") {
        newChat();
        JN.log("nouveau_chat", { via: "logo" });
      } else view("chat");
      return;
    }
    if (v === cur && v !== "chat") view("chat");
    else view(v);
  });
}
