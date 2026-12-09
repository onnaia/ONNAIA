// assistants-ui.js — Assistants personnels : liste, partage par lien, documents d'un assistant,
// assistant d'un message.
import { assistantParId, lienAssistant, decoderAssistant, trouverMention, ASSISTANTS } from "./assistants.js";
import * as JN from "./journal.js";
import { passagesUtiles, passagesUtilesReclasses } from "./compression.js";
import { WORKER_URL } from "./config.js";
import { ic } from "./icones.js";
import { needTools } from "./chargeur-outils.js";
import { FR } from "./consentement.js";
import { S, esc, st, toast } from "./etat.js";
import { cfCaps, nx } from "./moteur-ia.js";
import { copy } from "./navigation.js";
import { rset } from "./reglages.js";
import { cur0 } from "./sauvegarde-conversations.js";

export const assistantsPerso = () => {
  const l = S.g("assistants", []);
  return Array.isArray(l) ? l : [];
};

export function assistantCourant() {
  const c = cur0();
  return assistantParId(
    (c && c.assistant) || (!c || !c.m.length ? st.assistantSuivant : null) || "general",
    assistantsPerso(),
  );
}

// ---------- Partage d'assistants par lien : tout est dans le lien (après #), rien ne passe par un serveur ----------
export async function partagerAssistant(a) {
  const url = lienAssistant(a, location.origin + location.pathname);
  JN.log("assistant_partage", {});
  const sansDocs = a.docs && a.docs.length ? " (sans ses documents : ils restent sur ton appareil)" : "";
  try {
    if (navigator.share) {
      await navigator.share({
        title: "Assistant " + a.nom + " pour ONNAÏA",
        text:
          a.e +
          " Je te partage mon assistant « " +
          a.nom +
          " » pour ONNAÏA. Ouvre le lien pour l'ajouter :",
        url,
      });
      if (sansDocs) toast("Assistant partagé" + sansDocs);
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  toast((await copy(url)) ? "Lien copié" + (sansDocs || " : envoie-le à qui tu veux") : "Copie impossible");
}

export const memeAssistant = (x, r) => x.nom === r.nom && x.consignes === r.consignes;

export function proposerAssistant(r) {
  const deja = assistantsPerso().find((x) => memeAssistant(x, r));
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>' +
    (deja ? "Tu as déjà cet assistant" : "On te partage un assistant") +
    '</h2><p class="as-recu"><span class="as-recu-e" aria-hidden="true">' +
    esc(r.e) +
    "</span><b>" +
    esc(r.nom) +
    "</b></p>" +
    '<p class="note">Ses consignes (ce qu\'il demandera à l\'IA de faire) :</p><div class="as-consignes">' +
    esc(r.consignes) +
    "</div>" +
    "<p class=\"note\">Lis-les avant de l'ajouter : un assistant change seulement la façon dont Onnaïa te répond. Il n'a accès ni à tes conversations ni à tes données, et rien n'est envoyé à la personne qui te l'a partagé.</p>" +
    '<div class="frrow">' +
    (deja
      ? '<button class="b2 pri" data-a="asrecuuse" data-id="' +
        esc(deja.id) +
        '">Utiliser cet assistant</button>'
      : '<button class="b2 pri" data-a="asrecu">Ajouter et l\'utiliser</button>') +
    '<button class="b2" data-a="frclose">' +
    (deja ? "Fermer" : "Non merci") +
    "</button></div></div>";
  FR._recu = r;
}

export function lireLienAssistant() {
  if (!/[#&]assistant=/.test(location.hash)) return;
  const r = decoderAssistant(location.hash);
  try {
    history.replaceState(null, "", location.pathname + location.search);
  } catch {}
  if (!r) {
    toast("Ce lien d'assistant est incomplet ou abîmé");
    return;
  }
  JN.log("assistant_recu", {});
  if (!S.g("fr_ok", false)) {
    st.assistantRecu = r;
    return;
  }
  proposerAssistant(r);
}

// Assistant de ce message : celui de la conversation, ou celui appelé avec « @nom » (pour ce message seulement),
// accompagné des passages de ses documents utiles à la question (pas tout le document : moins de jetons).
export function preparerAssistant(texte) {
  const men = trouverMention(texte, [...ASSISTANTS, ...assistantsPerso()]),
    a = men ? men.assistant : assistantCourant(),
    t = men ? men.reste : texte;
  st.mention = men ? ((a.ic || !a.e ? "" : String(a.e) + " ") + a.nom).trim() : null;
  if (men) JN.log("assistant_mention", {});
  /* 3.7 : l'assistant choisi par l'utilisateur (@ ou celui de la conversation) reste toujours prioritaire ; l'outil est choisi plus loin */
  st.asChoisi = a && a.id !== "general" ? a : null;
  st.equipe = null;
  nx.skill = null;
  nx.assistantAuto = false;
  nx.assistant =
    a.id === "general" ? null : a.docs && a.docs.length ? { ...a, savoir: extraitDocs(a, t) } : a;
  return t;
}

const texteDocs = (a) => (a.docs || []).map((d) => "### " + d.nom + "\n" + d.texte).join("\n\n");
function extraitDocs(a, q) {
  try {
    return passagesUtiles(texteDocs(a), q, 4000);
  } catch {
    return "";
  }
}

// 3.9.2 (relais v21) : les passages des documents sont remis dans le bon ordre par un petit modèle de reclassement du relais.
// Le relais le saute de lui-même quand la réserve commune Cloudflare est presque vide ; sans réponse en 3 s, on garde le
// choix par les mots (rien ne change pour l'utilisateur).
export async function affinerDocs(question) {
  const a = nx.assistant;
  if (!a || !a.savoir || !(a.docs && a.docs.length) || !(cfCaps && cfCaps.reclasser) || !navigator.onLine) return;
  const tout = texteDocs(a);
  if (tout.length <= 4000) return; // document court : il part en entier, rien à trier
  if (nx.annuaire && nx.annuaire.fournisseurEnPause && nx.annuaire.fournisseurEnPause("cloudflare")) return;
  const reclasser = async (q, passages) => {
    const ctl = new AbortController(),
      minuterie = setTimeout(() => ctl.abort(), 3000);
    try {
      const r = await fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reclasser", question: q, passages }),
        signal: ctl.signal,
      });
      const j = r.ok ? await r.json() : null;
      return j && Array.isArray(j.ordre) ? j.ordre : null;
    } finally {
      clearTimeout(minuterie);
    }
  };
  try {
    const s = await passagesUtilesReclasses(tout, question, 4000, reclasser);
    if (s && nx.assistant === a) {
      a.savoir = s;
      JN.log("docs_reclasses", {});
    }
  } catch {}
}

// ---------- Documents d'un assistant : lus et gardés sur l'appareil ; seuls les passages utiles partent avec chaque question ----------
const DOCS_MAX = 5,
  DOC_CAR = 40000,
  DOCS_TOTAL = 120000;

export function documentsAssistant(id) {
  const a = assistantsPerso().find((x) => x.id === id);
  if (!a) return;
  const d = a.docs || [],
    tot = d.reduce((n, x) => n + x.texte.length, 0);
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Documents de « ' +
    esc(a.nom) +
    " »</h2><p class=\"note\">Ajoute un cours, un règlement, un catalogue, des notes… L'assistant répondra en s'appuyant dessus. Les documents restent sur ton appareil : pour chaque question, Onnaïa n'envoie à l'IA que les passages utiles.</p>" +
    (d.length
      ? '<ul class="as-doclist">' +
        d
          .map(
            (x, k) =>
              "<li>" +
              ic("document", 16) +
              "<span><b>" +
              esc(x.nom) +
              "</b><small>" +
              Math.max(1, Math.round(x.texte.length / 1000)) +
              " 000 caractères" +
              (x.coupe ? " (début seulement)" : "") +
              '</small></span><button class="ib" data-a="asdocdel" data-id="' +
              esc(id) +
              '" data-k="' +
              k +
              '" title="Retirer" aria-label="Retirer ' +
              esc(x.nom) +
              '">' +
              ic("corbeille", 16) +
              "</button></li>",
          )
          .join("") +
        "</ul>"
      : '<p class="note"><i>Aucun document pour l\'instant.</i></p>') +
    (d.length < DOCS_MAX && tot < DOCS_TOTAL
      ? '<label class="b2 pri as-docadd">' +
        ic("trombone", 16) +
        ' Ajouter un document<input type="file" id="as-docf" data-id="' +
        esc(id) +
        '" accept=".pdf,.docx,.odt,.odp,.pptx,.xlsx,.xls,.ods,.txt,.md,.csv,.json,.html,.htm" hidden></label>'
      : '<p class="note">Maximum atteint (' +
        DOCS_MAX +
        " documents ou " +
        DOCS_TOTAL / 1000 +
        " 000 caractères).</p>") +
    '<p class="note">PDF, Word, OpenDocument, PowerPoint, Excel, texte. Jusqu\'à ' +
    DOCS_MAX +
    ' documents.</p><div class="frrow"><button class="b2" data-a="frclose">Fermer</button></div></div>';
}

export async function ajouterDocAssistant(id, f) {
  const l = assistantsPerso(),
    a = l.find((x) => x.id === id);
  if (!a || !f) return;
  toast("Lecture de « " + f.name + " »…");
  let texte = "";
  try {
    if (/\.(pdf|docx|odt|odp|pptx|xlsx|xls|ods)$/i.test(f.name)) {
      const T = await needTools();
      texte = (await T.readDoc(f, () => {})).text || "";
    } else {
      texte = await f.slice(0, 400000).text();
      if (texte.includes("\u0000")) throw new Error("binaire");
    }
  } catch (e) {
    toast("Je n'ai pas pu lire ce fichier");
    JN.log("assistant_doc", { ok: false });
    return;
  }
  texte = String(texte)
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (texte.length < 20) {
    toast("Ce fichier ne contient pas de texte lisible");
    return;
  }
  const d = a.docs || [],
    reste = DOCS_TOTAL - d.reduce((n, x) => n + x.texte.length, 0),
    max = Math.min(DOC_CAR, reste),
    coupe = texte.length > max;
  d.push({ nom: f.name.slice(0, 80), texte: texte.slice(0, max), coupe: coupe || undefined, d: Date.now() });
  a.docs = d;
  if (!S.s("assistants", l)) {
    toast("Plus assez de place sur l'appareil");
    d.pop();
    return;
  }
  JN.log("assistant_doc", { ok: true, n: d.length });
  toast(coupe ? "Document ajouté (début seulement : il est très long)" : "Document ajouté");
  documentsAssistant(id);
  try {
    if (document.querySelector("#v-set.on")) rset();
  } catch {}
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherAssistantsUi() {
  // ---------- Outils (menu ✦ de la barre et commandes « / ») : réflexion, recherche approfondie, image, document, vocal, assistant, code, minuteur ----------
  st.reflexion = !!S.g("reflexion", false);

  st.recherche = false;

  st.assistantSuivant = null;

  addEventListener("hashchange", lireLienAssistant);
}
