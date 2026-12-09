// projets.js — Projets : dossiers de conversations avec notes et consignes.
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import { FR } from "./consentement.js";
import { $, S, esc, st, toast } from "./etat.js";
import { newChat, rhist } from "./historique.js";
import { majModes } from "./modes.js";
import { save } from "./sauvegarde-conversations.js";

// ---------- Projets : un dossier de conversations avec ses notes et consignes, connues d’Onnaïa dans tout le projet (sur l'appareil) ----------
export const projets = () => {
  const l = S.g("projets", []);
  return Array.isArray(l) ? l : [];
};

export const projetDe = (c) => (c && c.projet ? projets().find((x) => x.id === c.projet) || null : null);

function sauverProjets(l) {
  S.s("projets", l);
  rhist();
  majModes();
}

export function nouveauProjet() {
  const n = prompt("Nom du projet (ex. « Mémoire de fin d'études », « Site du client X ») :", "");
  if (!n || !n.trim()) return null;
  const p = { id: "pj" + Date.now().toString(36), nom: n.trim().slice(0, 60), notes: "", d: Date.now() };
  sauverProjets([...projets(), p]);
  JN.log("projet", { a: "creation" });
  return p;
}

export function rprojets(pv) {
  const e = $("#pj");
  if (!e) return;
  const l = projets();
  if (pv) {
    const n = st.convs.filter((c) => c.projet === pv.id).length;
    e.innerHTML =
      '<div class="pj-tete"><button type="button" class="pj-retour" data-pjback="1">← Tous les projets</button><h3>' +
      ic("dossier", 18) +
      " " +
      esc(pv.nom) +
      "</h3><small>" +
      n +
      " conversation" +
      (n > 1 ? "s" : "") +
      "</small>" +
      '<label class="pj-l" for="pj-notes">Notes et consignes du projet</label><textarea id="pj-notes" data-pjnotes="' +
      pv.id +
      '" rows="4" maxlength="4000" placeholder="Ce qu’Onnaïa doit savoir pour tout ce projet : le contexte, le public visé, le ton, les contraintes, des informations utiles…">' +
      esc(pv.notes || "") +
      '</textarea><div class="pj-note">Onnaïa connaît ces notes dans toutes les conversations du projet. Elles restent sur cet appareil.</div>' +
      '<div class="pj-act"><button type="button" class="b2 pri" data-pjnew="' +
      pv.id +
      '">' +
      ic("etincelles", 15) +
      ' Nouvelle conversation dans ce projet</button><button type="button" class="b2" data-pjren="' +
      pv.id +
      '">Renommer</button><button type="button" class="b2 r" data-pjdel="' +
      pv.id +
      '">Supprimer le projet</button></div></div>';
    return;
  }
  e.innerHTML =
    '<div class="pj-titre">Projets</div><div class="pj-liste">' +
    l
      .map((p) => {
        const n = st.convs.filter((c) => c.projet === p.id).length;
        return (
          '<button type="button" class="pj-carte" data-pjo="' +
          p.id +
          '">' +
          ic("dossier", 16) +
          "<span>" +
          esc(p.nom) +
          "</span><small>" +
          n +
          "</small></button>"
        );
      })
      .join("") +
    '<button type="button" class="pj-carte pj-plus" data-pjadd="1">' +
    ic("etincelles", 15) +
    "<span>Nouveau projet</span></button></div>";
}

export function rangerDansProjet(c) {
  if (!c) return;
  const l = projets();
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Ranger dans un projet</h2><p class="note">« ' +
    esc(c.t || "Conversation") +
    ' »</p><div class="choix-as">' +
    l
      .map(
        (p) =>
          '<button type="button" data-a="pjchoix" data-c="' +
          c.id +
          '" data-id="' +
          p.id +
          '" class="' +
          (c.projet === p.id ? "on" : "") +
          '"><span>' +
          ic("dossier", 15) +
          " <b>" +
          esc(p.nom) +
          "</b></span></button>",
      )
      .join("") +
    '<button type="button" data-a="pjchoix" data-c="' +
    c.id +
    '" data-id="+"><span>' +
    ic("etincelles", 15) +
    " <b>Nouveau projet…</b></span></button>" +
    (c.projet
      ? '<button type="button" data-a="pjchoix" data-c="' +
        c.id +
        '" data-id=""><span><b>Retirer du projet</b></span></button>'
      : "") +
    '</div><button class="b2" data-a="frclose">Fermer</button></div>';
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherProjets() {
  $("#pj") &&
    $("#pj").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.pjadd) {
        const p = nouveauProjet();
        if (p) {
          st.vueProjet = p.id;
          rhist();
        }
      } else if (b.dataset.pjo) {
        st.vueProjet = b.dataset.pjo;
        $("#q").value = "";
        rhist();
      } else if (b.dataset.pjback) {
        st.vueProjet = null;
        rhist();
      } else if (b.dataset.pjnew) {
        const id = b.dataset.pjnew;
        newChat(id);
        majModes();
        setTimeout(() => $("#in").focus(), 50);
      } else if (b.dataset.pjren) {
        const l = projets(),
          p = l.find((x) => x.id === b.dataset.pjren);
        if (!p) return;
        const n = prompt("Nouveau nom du projet :", p.nom);
        if (n && n.trim()) {
          p.nom = n.trim().slice(0, 60);
          sauverProjets(l);
        }
      } else if (b.dataset.pjdel) {
        const l = projets(),
          p = l.find((x) => x.id === b.dataset.pjdel);
        if (
          !p ||
          !confirm(
            "Supprimer le projet « " +
              p.nom +
              " » ? Ses conversations sont gardées, elles sortent simplement du projet.",
          )
        )
          return;
        for (const c of st.convs) if (c.projet === p.id) c.projet = undefined;
        save();
        st.vueProjet = null;
        sauverProjets(l.filter((x) => x.id !== p.id));
        JN.log("projet", { a: "suppression" });
      }
    });

  $("#pj") &&
    $("#pj").addEventListener("change", (e) => {
      const t = e.target;
      if (t.dataset && t.dataset.pjnotes) {
        const l = projets(),
          p = l.find((x) => x.id === t.dataset.pjnotes);
        if (p) {
          p.notes = String(t.value).slice(0, 4000);
          S.s("projets", l);
          toast("Notes du projet enregistrées");
        }
      }
    });
}
