// affichage-messages.js — Affichage de la conversation : dessin des messages, réponse en direct
// (streaming), coloration du code, formules de maths, partage d'une conversation, visionneuse
// d'image, ajout d'un message d’Onnaïa.
import { ic } from "./icones.js";
import * as JN from "./journal.js";
import { normaliserReponse } from "./compression.js";
import { centrerAccueil, syncAv, welcome } from "./accueil.js";
import { boutonsAction } from "./actions-message.js";
import { comptesOuverts, compte } from "./compte.js";
import { appliVivante, brancherApplis, carteAppli, morph } from "./applis.js";
import { updSb } from "./barre-ecriture.js";
import { needTools } from "./chargeur-outils.js";
import { htmlComparaison } from "./comparaison.js";
import { $, esc, expert, st, toast } from "./etat.js";
import { carteFichier, fileThumb } from "./fichiers.js";
import { copy } from "./navigation.js";
import { carteCreation, iconeMetier } from "./panneau-creations.js";
import { cardHtml } from "./pieces-jointes.js";
import { md } from "./rendu-markdown.js";
import { cur0, save } from "./sauvegarde-conversations.js";
import { TACHES, vivant } from "./taches.js";
import { citer, texteTrace } from "./transparence.js";

// ---------- Affichage en direct (streaming) : seule la bulle en cours est redessinée, au rythme de l'écran ----------
let fluxRaf = 0;

const presDuBas = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 160;

function fluxPeindre() {
  fluxRaf = 0;
  const e = document.getElementById("typ");
  if (!e || !st.flux) return;
  const box = $("#msgs"),
    colle = presDuBas(box);
  e.classList.add("flux");
  e.innerHTML = md(st.flux) + '<span class="caret" aria-hidden="true"></span>';
  if (colle) box.scrollTop = box.scrollHeight;
}

export const fluxRecevoir = (tok) => (t) => {
  if (!vivant(tok)) return;
  const x = TACHES.get(tok);
  x.flux = t;
  if (x.c === st.cur && !fluxRaf) fluxRaf = requestAnimationFrame(fluxPeindre);
};

export function render() {
  const c = cur0(),
    e = $("#msgs");
  if (!c || !c.m.length) {
    e.innerHTML = welcome() + cardHtml();
    requestAnimationFrame(centrerAccueil);
    syncAv();
    return;
  }
  morph(
    e,
    c.m
      .map((m, i) => {
        if (m.r === "user")
          return `<div class="m user"><div class="bb">${fileThumb(m.file)}${esc(m.c)}</div>${st.busy ? "" : `<div class="mt mtu"><button data-a="cp" data-i="${i}" title="Copier" aria-label="Copier ce message">${ic("copier", 16)}</button>${m.file ? "" : `<button data-a="edit" data-i="${i}" title="Modifier et renvoyer" aria-label="Modifier ce message">${ic("crayon", 16)}</button>`}</div>`}</div>`;
        const media = m.mediaSrc
          ? (m.media === "audio"
              ? '<audio class="gmedia" controls preload="metadata" src="' + esc(m.mediaSrc) + '"></audio>'
              : '<video class="gmedia" controls playsinline preload="metadata" src="' +
                esc(m.mediaSrc) +
                '"></video>') +
            '<a class="b2 act" download="' +
            (m.media === "audio" ? "onnaia-musique.mp3" : "onnaia-video.mp4") +
            '" href="' +
            esc(m.mediaSrc) +
            '">' +
            ic("telecharger", 15) +
            " Télécharger</a>"
          : "";
        const btStudio =
          (m.studio || m.imgIA || m.mediaSrc) && !m.err
            ? '<button type="button" class="b2 act" data-a="studio" data-i="' +
              i +
              '">' +
              ic("image", 15) +
              " Ouvrir dans le studio</button>"
            : "";
        const body = citer(
          m.cmp
            ? htmlComparaison(m, i)
            : media
              ? "<div>" + md(m.c, i) + "</div>" + media + btStudio
              : m.img
                ? "<div>" +
                  md(m.c, i) +
                  '</div><img class="gimg" data-lb="' +
                  esc(m.img) +
                  '" src="' +
                  esc(m.img) +
                  '" alt="' +
                  esc(m.prompt || "image") +
                  '">' +
                  btStudio
                : md(m.c, i, m.exe),
          m.cmp ? null : m.src,
        );
        const srcs =
          m.src && m.src.length
            ? '<div class="srcs">' +
              ic("lien", 13) +
              " Sources : " +
              m.src
                .map((x, k) =>
                  /^https?:/i.test(x.u)
                    ? '<a href="' +
                      esc(x.u) +
                      '" target="_blank" rel="noopener">' +
                      (/\[\d/.test(m.c || "") ? "<b>" + (k + 1) + ".</b> " : "") +
                      esc(x.t) +
                      "</a>"
                    : "",
                )
                .filter(Boolean)
                .join(" · ") +
              "</div>"
            : "";
        // Connecteurs : vrais liens vérifiés vers des services externes, proposés pour cette réponse (jamais inventés).
        const liens =
          m.liens && m.liens.length && !m.err
            ? '<div class="liens-ext">' +
              m.liens
                .filter((x) => /^https:\/\//i.test(x.url || ""))
                .map(
                  (x) =>
                    '<a class="b2 act lien-ext" href="' +
                    esc(x.url) +
                    '" target="_blank" rel="noopener">' +
                    ic(x.ic || "lien", 15) +
                    " " +
                    esc(x.nom) +
                    "</a>",
                )
                .join("") +
              "</div>"
            : "";
        const B = (a, ico, t, extra = "") =>
          `<button type="button" data-a="${a}" data-i="${i}" title="${t}" aria-label="${t}"${extra}>${ic(ico, 17)}</button>`;
        const fcarte = carteFichier(c, i, m);
        const menu = [
          ...(m.img || m.err
            ? []
            : [
                ["dl", "telecharger", "Télécharger (Word, PDF…)"],
                ["doc", "document", "Ouvrir en mode document"],
              ]),
          ...(m.err
            ? []
            : [
                [
                  "info",
                  "aide",
                  m.imgIA ? "Comment cette image a été faite" : "Comment cette réponse a été faite",
                ],
              ]),
        ];
        return `<div class="m ai"${m.appli ? ' data-cle="m-' + esc(m.appli.id) + (appliVivante(m, c) ? ":v" : ":p") + '"' : ""}><div class="bb">${body}</div>${fcarte}${carteCreation(m, i)}${m.appli ? carteAppli(m, i, c) : ""}${boutonsAction(m, i)}${m.mission && !m.err ? `<div class="actions-nx"><button type="button" class="b2 act pri" data-a="doc" data-i="${i}">${ic("document", 16)} Ouvrir le dossier</button><button type="button" class="b2 act" data-a="dl" data-i="${i}">${ic("telecharger", 16)} Télécharger</button></div>` : ""}${m.routine ? `<div class="actions-nx"><button type="button" class="b2 act pri" data-a="routinego" data-i="${i}">${ic("lecture", 15)} Lancer maintenant</button></div>` : ""}${srcs}${liens}${m.choix && m.choix.length && i === c.m.length - 1 && !st.busy ? '<div class="choix" role="group" aria-label="Réponses possibles">' + m.choix.map((x) => '<button type="button" class="b2 act" data-choix="' + esc(x) + '">' + esc(x) + "</button>").join("") + "</div>" : ""}${expert() && m.trace && !m.err ? '<div class="trace">' + ic("eclair", 12) + " " + esc(texteTrace(m.trace, true)) + "</div>" : ""}<div class="mt"><span class="who"><img src="avatar.webp" class="av" alt="">ONNAÏA${m.mention ? '<span class="badge">' + esc(m.mention) + "</span>" : ""}${m.equipe && !m.err ? '<span class="badge badge-eq">' + ic(iconeMetier(m.equipe.mi), 12) + " par " + esc(m.equipe.par || m.equipe.m) + " · " + esc(m.equipe.s) + "</span>" : ""}${m.reflexion ? '<span class="badge">' + ic("cerveau", 12) + " Réflexion approfondie</span>" : ""}${m.cache ? '<span class="badge">' + ic("eclair", 12) + " Réponse instantanée</span>" : ""}${m.recherche ? '<span class="badge">' + ic("loupe", 12) + " Recherche approfondie</span>" : ""}${m.mission ? '<span class="badge">' + ic("liste", 12) + " Mission</span>" : ""}</span>${B("cp", "copier", "Copier")}${B("tts", "ecouter", "Écouter")}${m.img ? B("imgsave", "telecharger", "Enregistrer l'image") + (m.prompt ? B("imgnew", "regenerer", "Nouvelle version") : "") : ""}${m.err ? "" : B("gd", "jaime", "Bonne réponse", ` class="${m.good ? "on" : ""}" aria-pressed="${!!m.good}"`) + B("bd", "jaimepas", "Mauvaise réponse", ` class="${m.bad ? "on bad" : ""}" aria-pressed="${!!m.bad}"`)}${m.via && !m.err && !m.img ? B("re", "regenerer", "Régénérer avec une autre IA") : ""}${m.err && i === c.m.length - 1 && i > 0 && c.m[i - 1].r === "user" && !c.m[i - 1].file ? `<button type="button" class="b2 reessai" data-a="retry" data-i="${i}">${ic("regenerer", 15)} Réessayer</button>` : ""}${m.err ? "" : `<span class="mplus">${B("plus", "plus", "Plus d'actions", ' aria-haspopup="true" aria-expanded="false"')}<span class="mmenu" role="menu" hidden>${menu.map(([a, k, t]) => `<button type="button" role="menuitem" data-a="${a}" data-i="${i}">${ic(k, 16)}<span>${t}</span></button>`).join("")}</span></span>`}${m.cpt && comptesOuverts() && !compte() ? '<button type="button" class="b2 pcn pri" data-cpt="ouvrir">' + ic("personne", 15) + " Créer mon compte</button>" : ""}${m.pbtn ? '<button class="b2 pcn" data-a="pcn">' + ic("etincelles", 15) + " Débloquer plus d'IA gratuites</button>" : ""}</div></div>`;
      })
      .join("") +
      (st.busy
        ? st.flux
          ? '<div class="m ai"><div class="bb flux" id="typ" aria-live="polite">' +
            md(st.flux) +
            '<span class="caret" aria-hidden="true"></span></div></div>'
          : '<div class="m ai"><div class="bb" id="typ" aria-live="polite"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span> ' +
            esc(st.msg || "…") +
            "</div></div>"
        : "") +
      cardHtml(),
  );
  e.scrollTop = e.scrollHeight;
  syncAv();
  colorer();
  brancherApplis();
  try {
    updSb();
  } catch {}
}

// ---------- Coloration du code : la bibliothèque n'est téléchargée que lorsqu'une réponse contient du code ----------
let HL = null;

function chargerHL() {
  return (HL ??= new Promise((ok, ko) => {
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js";
    sc.async = true;
    sc.onload = () => (window.hljs ? ok(window.hljs) : ko(new Error("hljs")));
    sc.onerror = () => {
      HL = null;
      ko(new Error("hljs indisponible"));
    };
    document.head.appendChild(sc);
  }));
}

// Formules : KaTeX n'est téléchargé que si une réponse contient des mathématiques.
let KX = null;

function chargerKatex() {
  return (KX ??= new Promise((ok, ko) => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.css";
    document.head.appendChild(l);
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/KaTeX/0.16.9/katex.min.js";
    sc.onload = () => (window.katex ? ok(window.katex) : ko(new Error("katex")));
    sc.onerror = () => {
      KX = null;
      ko(new Error("katex indisponible"));
    };
    document.head.appendChild(sc);
  }));
}

function rendreMaths() {
  if (st.flux) return;
  const els = [...document.querySelectorAll("#msgs .math:not([data-ok])")];
  if (!els.length) return;
  chargerKatex()
    .then((K) => {
      for (const e of els) {
        if (e.dataset.ok || !e.isConnected) continue;
        e.dataset.ok = "1";
        try {
          K.render(e.textContent, e, {
            displayMode: e.classList.contains("d"),
            throwOnError: false,
            output: "html",
          });
        } catch {}
      }
    })
    .catch(() => {});
}

function colorer() {
  rendreMaths();
  if (st.flux) return;
  const els = [...document.querySelectorAll("#msgs .code code:not([data-hl])")].filter(
    (e) => e.textContent.length < 30000,
  );
  if (!els.length) return;
  chargerHL()
    .then((h) => {
      for (const e of els) {
        if (e.dataset.hl || !e.isConnected) continue;
        e.dataset.hl = "1";
        try {
          h.highlightElement(e);
        } catch {}
      }
    })
    .catch(() => {});
}

// ---------- Partager une conversation (texte, ou fichier .md si le partage n'est pas disponible) ----------
export const texteConv = (c) =>
  "# " +
  (c.t || "Conversation ONNAÏA") +
  "\n\n" +
  c.m.map((m) => (m.r === "user" ? "**Toi :** " : "**ONNAÏA :** ") + m.c).join("\n\n") +
  "\n\n— Partagé depuis ONNAÏA";

export async function partager(c) {
  if (!c || !c.m.length) return toast("Conversation vide");
  const txt = texteConv(c);
  JN.log("partage", { n: c.m.length });
  try {
    if (navigator.share) {
      await navigator.share({ title: c.t || "Conversation ONNAÏA", text: txt });
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  try {
    const T = await needTools(),
      r = await T.makeFile("md", txt, c.t || "conversation");
    const res = await T.saveBlob(r.blob, r.name);
    if (res !== "cancel") toast("Conversation exportée");
  } catch {
    toast((await copy(txt)) ? "Conversation copiée" : "Partage impossible");
  }
}

export function openLb(s) {
  const l = $("#lb");
  if (!l) return;
  l.querySelector("img").src = s;
  l.hidden = false;
  JN.log("plein_ecran", {});
}

export function say(c, o) {
  {
    let men = null;
    for (const t of TACHES.values()) if (t.c === c.id && t.mention) men = t.mention;
    if (men && !o.err && o.mention === undefined) o.mention = men;
  }
  if (typeof o.c === "string" && !o.err && o.src) o.c = o.c.replace(/【(\d{1,2})(?:†[^】]*)?】/g, "[$1]");
  if (typeof o.c === "string" && !o.err) o.c = normaliserReponse(o.c);
  c.m.push({ r: "ai", ...o });
  save();
  render();
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherAffichageMessages() {
  $("#lb").onclick = () => {
    $("#lb").hidden = true;
  };

  // une image qui finit de charger ne doit pas se cacher derrière la barre de saisie
  $("#msgs").addEventListener(
    "load",
    (ev) => {
      const t = ev.target;
      if (t && t.classList && t.classList.contains("gimg")) {
        const m = $("#msgs");
        m.scrollTop = m.scrollHeight;
      }
    },
    true,
  );
}
