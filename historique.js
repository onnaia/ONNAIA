// historique.js — Liste des conversations (historique), recherche, nouvelle conversation, espaces
// créations/documents.
import { ic } from "./icones.js";
import * as CR from "./creations.js";
import { syncAv } from "./accueil.js";
import { render } from "./affichage-messages.js";
import { $, definirPf, esc, norm, pf, st } from "./etat.js";
import { ICONE_MODE, MODE_TETE, majModes } from "./modes.js";
import { nx } from "./moteur-ia.js";
import { view } from "./navigation.js";
import { ouvrirCreations } from "./panneau-creations.js";
import { chip } from "./pieces-jointes.js";
import { projetDe, projets, rprojets } from "./projets.js";
import { LARGE, save } from "./sauvegarde-conversations.js";
import { TACHES } from "./taches.js";
import { ouvrirDocument } from "./vocal-document.js";

export function rhist() {
  const q = norm($("#q").value || ""),
    pv = st.vueProjet && projets().find((x) => x.id === st.vueProjet);
  if (st.vueProjet && !pv) st.vueProjet = null;
  rprojets(pv);
  majEspacesHist(pv);
  const l = [...st.convs]
    .reverse()
    .sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0))
    .filter(
      (c) =>
        (!pv || c.projet === pv.id) && (!q || norm(c.t + " " + c.m.map((m) => m.c).join(" ")).includes(q)),
    );
  $("#hl").innerHTML = l.length
    ? l
        .map(
          (c) =>
            `<div class="hi${c.id === st.cur ? " cur" : ""}" data-o="${c.id}"><div><b>${[...TACHES.values()].some((t) => t.c === c.id) ? '<span class="hi-encours" title="Onnaïa travaille" aria-label="en cours"></span>' : c.nonLu ? '<span class="hi-nonlu" title="Nouvelle réponse" aria-label="nouvelle réponse"></span>' : ""}${c.pin ? '<span class="epingle" title="Épinglée">' + ic("epingle", 13) + "</span> " : ""}${c.mode && ICONE_MODE[c.mode] ? '<span class="hi-mode" title="' + esc((MODE_TETE[c.mode] || {}).t || "") + '">' + ic(ICONE_MODE[c.mode], 13) + "</span>" : ""}${esc(c.t || "Nouvelle conversation")}</b><br><small>${!pv && projetDe(c) ? '<span class="pj-tag">' + ic("dossier", 12) + " " + esc(projetDe(c).nom) + "</span> · " : ""}${new Date(c.d).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} · ${c.m.length} messages</small></div><span class="mplus"><button type="button" class="ib" data-a="plus" title="Actions" aria-label="Actions pour cette conversation" aria-haspopup="true" aria-expanded="false">${ic("plus", 18)}</button><span class="mmenu" role="menu" hidden><button type="button" role="menuitem" data-pin="${c.id}">${ic("epingle", 16)}<span>${c.pin ? "Désépingler" : "Épingler en haut"}</span></button><button type="button" role="menuitem" data-ren="${c.id}">${ic("crayon", 16)}<span>Renommer</span></button><button type="button" role="menuitem" data-pjmove="${c.id}">${ic("dossier", 16)}<span>${c.projet ? "Changer de projet" : "Ranger dans un projet"}</span></button><button type="button" role="menuitem" data-sh="${c.id}">${ic("partager", 16)}<span>Partager</span></button><button type="button" role="menuitem" data-exp="${c.id}">${ic("telecharger", 16)}<span>Exporter (PDF, Word, Markdown…)</span></button><button type="button" role="menuitem" class="danger" data-del="${c.id}">${ic("corbeille", 16)}<span>Supprimer</span></button></span></span></div>`,
        )
        .join("")
    : '<div class="h">' +
      (pv ? "Aucune conversation dans ce projet pour l'instant." : "Aucune conversation.") +
      "</div>";
  const sv = (st.saved || []).filter((s) => !q || norm((s.t || "") + " " + (s.c || "")).includes(q));
  const se = $("#stock");
  if (se)
    se.innerHTML =
      '<div class="stock-title">Stockage</div><div class="h" style="margin-top:0">' +
      sv.length +
      " élément" +
      (sv.length > 1 ? "s" : "") +
      " sauvegardé" +
      (sv.length > 1 ? "s" : "") +
      "</div>" +
      (sv.length
        ? sv
            .slice()
            .reverse()
            .map(
              (s) =>
                `<div class="stock-card"><b>${esc(s.t || "Réponse sauvegardée")}</b><br><small>${new Date(s.d).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} · ${"ONNAÏA"}</small><div class="h">${esc((s.c || "").slice(0, 160))}${(s.c || "").length > 160 ? "…" : ""}</div><div class="stock-actions"><button data-svcp="${s.id}">${ic("copier", 14)} Copier</button><button data-svdel="${s.id}">${ic("corbeille", 14)} Supprimer</button></div></div>`,
            )
            .join("")
        : '<div class="h">Aucun élément sauvegardé.</div>');
}

// Nouvelle conversation : l'avatar revient au centre ; une animation ponctuelle en cours (clin d'œil, tour…) est arrêtée proprement.
function reAv() {
  const w = document.querySelector("#bgav .avw");
  if (!w) return;
  w.classList.remove("doWave", "doWink", "doSpin", "doHop");
  const b = document.getElementById("bgav");
  if (b) {
    b.style.removeProperty("opacity");
    b.style.removeProperty("transform");
  }
}

export function rhistSiVisible() {
  const v = document.querySelector("#v-hist");
  if (v && (v.classList.contains("on") || LARGE.matches)) rhist();
}

export function newChat(dansProjet = null) {
  definirPf(null);
  chip();
  st.cur = null;
  st.assistantSuivant = null;
  st.modeSuivant = null;
  st.modeDetail = false;
  st.projetSuivant = typeof dansProjet === "string" ? dansProjet : null;
  setTimeout(majModes, 0);
  nx.effacerConversation();
  save();
  render();
  view("chat");
  syncAv();
  reAv();
  requestAnimationFrame(syncAv);
  setTimeout(syncAv, 120);
}

// Historique : les créations du studio et les documents se retrouvent ici, comme les conversations
function majEspacesHist(pv) {
  let z = $("#hist-espaces");
  if (!z) {
    z = document.createElement("div");
    z.id = "hist-espaces";
    z.className = "hist-espaces";
    const hl = $("#hl");
    if (!hl) return;
    hl.parentNode.insertBefore(z, hl);
  }
  /* 3.7 : un seul registre « Mes créations » (documents, fichiers, tableaux, mini-applis, images, vidéos, musiques…) */
  if (pv) {
    z.hidden = true;
    return;
  }
  let n = 0;
  try {
    n = CR.registre().length;
  } catch {}
  z.hidden = !n;
  z.innerHTML = n
    ? '<button type="button" data-esp="creations"><span class="mi" aria-hidden="true">' +
      ic("palette", 17) +
      "</span><span>Mes créations<small>" +
      n +
      " création" +
      (n > 1 ? "s" : "") +
      "</small></span></button>"
    : "";
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherHistorique() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-esp]");
    if (!b) return;
    if (b.dataset.esp === "creations") ouvrirCreations();
    else ouvrirDocument("", { liste: true });
  });

  $("#nw").onclick = newChat;

  $("#nw2").onclick = () => {
    newChat();
    rhist();
  };

  $("#q").oninput = rhist;
}
