// prompts-ui.js — Bibliothèque de prompts et prompts de l'utilisateur.
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import { FR } from "./consentement.js";
import { $, S, esc, toast } from "./etat.js";

// ---------- Bibliothèque de prompts (prompts.js) + prompts de l'utilisateur, gardés sur l'appareil ----------
let PR = null;

export const mesPrompts = () => S.g("mesprompts", []);

export async function ouvrirPrompts(cat = null, q = "") {
  try {
    PR = PR || (await import("./prompts.js"));
  } catch {
    toast("Bibliothèque indisponible pour le moment");
    return;
  }
  JN.log("prompts", { cat });
  const perso = mesPrompts().map((x, j) => ({ c: "Mes prompts", t: x.t, p: x.p, j })),
    tous = [...perso, ...PR.PROMPTS],
    cats = [...(perso.length ? ["Mes prompts"] : []), ...PR.CATEGORIES];
  const l = PR.chercherPrompts(q, cat ? tous.filter((x) => x.c === cat) : tous),
    saisie = String($("#in").value || "").trim();
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb pr-boite"><h2>Bibliothèque de prompts</h2><input id="pr-q" type="search" placeholder="Rechercher (ex. mail, quiz, voyage)…" aria-label="Rechercher un prompt" value="' +
    esc(q) +
    '">' +
    '<div class="pr-cats" role="group" aria-label="Catégories"><button type="button" class="b2' +
    (!cat ? " pri" : "") +
    '" data-a="prcat" data-c="">Tout</button>' +
    cats
      .map(
        (x) =>
          '<button type="button" class="b2' +
          (cat === x ? " pri" : "") +
          '" data-a="prcat" data-c="' +
          esc(x) +
          '">' +
          esc(x) +
          "</button>",
      )
      .join("") +
    "</div>" +
    '<div class="pr-liste">' +
    (l.length
      ? l
          .map(
            (x) =>
              '<div class="pr-item"><button type="button" class="pr-choisir" data-a="prpick" data-p="' +
              esc(x.p) +
              '"><b>' +
              esc(x.t) +
              "</b><small>" +
              esc(x.c) +
              " · " +
              esc(x.p.replace(/\s+/g, " ").slice(0, 110)) +
              "</small></button>" +
              (x.j != null
                ? '<button type="button" class="ib" data-a="prdel" data-j="' +
                  x.j +
                  '" title="Supprimer ce prompt" aria-label="Supprimer le prompt ' +
                  esc(x.t) +
                  '">' +
                  ic("corbeille", 16) +
                  "</button>"
                : "") +
              "</div>",
          )
          .join("")
      : '<p class="note">Aucun prompt ne correspond.</p>') +
    "</div>" +
    (saisie
      ? '<button type="button" class="b2" data-a="pradd">' +
        ic("signet", 15) +
        " Enregistrer mon message actuel comme prompt</button>"
      : '<button type="button" class="b2" data-a="prnouv">' + ic("signet", 15) + " Nouveau prompt</button>") +
    '<button class="b2" data-a="frclose">Fermer</button></div>';
  const i = document.getElementById("pr-q");
  if (i) {
    i.oninput = () => {
      clearTimeout(i._t);
      i._t = setTimeout(() => {
        ouvrirPrompts(cat, i.value);
        const j = document.getElementById("pr-q");
        if (j) {
          j.focus();
          try {
            j.setSelectionRange(j.value.length, j.value.length);
          } catch {}
        }
      }, 180);
    };
  }
  ouvrirPrompts.etat = { cat, q };
}
