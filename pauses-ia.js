// pauses-ia.js — Mémoire des échecs des IA de création et de transcription : pauses, lenteurs,
// raison d'indisponibilité.
import * as JN from "./journal.js";
import { peut } from "./droits.js";
import { modelesParFonction, catalogueSupplementaire } from "./onnaia-corps.mjs";
import { MUSIQUE_OK, cleCrea, scoreCrea } from "./creation-medias.js";
import { S, st } from "./etat.js";

// ---------- Clés perso pour les images et la transcription : utilisées EN PREMIER, quotas gratuits en secours ----------
// Un modèle qui échoue est mis de côté (crédit épuisé / clé refusée : 6 h ; autre erreur : 30 min), les autres continuent.
const PAUSE_SPE = new Map();

// Mémoire INTELLIGENTE des échecs (3.5.1) : clé « fournisseur|fonction|modèle ». On ne met de côté que ce qui est vraiment
// bloqué, le temps que le fournisseur indique : modèle non ouvert pour ce compte (24 h), quota à zéro pour cette fonction
// (tous les modèles de ce fournisseur pour cette fonction, 24 h), « réessaie dans X s » (X s), clé refusée ou sans crédit
// (toute la clé, 6 h). Lenteur, coupure réseau ou raté ponctuel : rien n'est bloqué. Une réussite débloque aussitôt.
const ECHEC_SPE = new Map();

function garderPausesSpe() {
  try {
    const o = {},
      now = Date.now();
    for (const [k, j] of PAUSE_SPE)
      if (j > now) {
        const e = ECHEC_SPE.get(k) || {};
        o[k] = { j, m: String(e.msg || "").slice(0, 160), n: e.niveau || "modele" };
      }
    S.s("pauses_spe", o);
  } catch {}
}

export const cleSpe = (p, f, m) => p.nom + "|" + f + "|" + m;

export function pauseActive(k) {
  const now = Date.now(),
    [n, f] = String(k).split("|");
  for (const x of [k, n + "|" + f + "|*", n + "|*|*"]) {
    const j = PAUSE_SPE.get(x) || 0;
    if (j > now) return { cle: x, jusqua: j, ...(ECHEC_SPE.get(x) || {}) };
  }
  return null;
}

// IA de création qui ont perdu la course après avoir tourné longtemps (journal : Flux.1-dev chez NVIDIA ne répond jamais) : en dernier 24 h
const LENTS_SPE = (() => {
  try {
    return S.g("lents_spe", {}) || {};
  } catch {
    return {};
  }
})();

export function noterLent(k) {
  LENTS_SPE[k] = Date.now() + 24 * 3600e3;
  try {
    S.s("lents_spe", LENTS_SPE);
  } catch {}
  JN.log("creation_lente", { cle: k });
}

const estLentSpe = (k) => (LENTS_SPE[k] || 0) > Date.now();

export function persoPour(fonction, tous = false, avecPauses = false) {
  const l = [];
  if (!peut("byok")) return l;
  for (const p of st.perso || []) {
    if (!p || p.actif === false || !p.apiKey || !p.url) continue;
    const ms = modelesParFonction([...(p.ids || []), ...catalogueSupplementaire(p.url)])[fonction] || [];
    for (const m of tous ? ms : ms.slice(0, 3)) {
      const k = cleSpe(p, fonction, m);
      if (!avecPauses && pauseActive(k)) continue;
      l.push({ p, m, k });
    }
  }
  return l
    .map((x, i) => [x, i])
    .sort(
      (a, b) =>
        (estLentSpe(a[0].k) ? 1 : 0) - (estLentSpe(b[0].k) ? 1 : 0) ||
        (scoreCrea(cleCrea(a[0].p.nom, a[0].m)) <= -2 ? 1 : 0) -
          (scoreCrea(cleCrea(b[0].p.nom, b[0].m)) <= -2 ? 1 : 0) ||
        a[1] - b[1],
    )
    .map((y) => y[0]);
}

export function pauseSpe(k, err) {
  const msg = String((err && err.message) || err || ""),
    s = (err && err.status) || 0,
    [n, f] = String(k).split("|"),
    now = Date.now();
  const poser = (cle, ms, niveau) => {
    PAUSE_SPE.set(cle, now + ms);
    ECHEC_SPE.set(cle, { msg: msg.slice(0, 200), niveau });
    garderPausesSpe();
    JN.log("creation_pause", { cle, niveau, min: Math.round(ms / 60e3), msg: msg.slice(0, 300) });
  };
  if (
    err &&
    (err.name === "AbortError" ||
      /abort|load failed|failed to fetch|network|injoignable|timeout|délai/i.test(msg)) &&
    !s
  )
    return; // lenteur ou réseau : rien n'est bloqué
  if (/concurrent/i.test(msg)) return poser(n + "|*|*", 60e3, "occupe"); // 3.6.2 : limite de demandes simultanées du compte (Pollinations : 5) : toute la clé souffle 1 min
  if (s === 401 || s === 403 || /clé refusée|invalid api key|unauthorized/i.test(msg))
    return poser(n + "|*|*", 6 * 3600e3, "cle");
  if (
    s === 402 ||
    (/insufficient|crédit|credit balance|out of credits|payment required|billing details/i.test(msg) &&
      !(err && err.retryMs) &&
      !(err && err.quotaZero) &&
      s !== 429)
  )
    return poser(n + "|*|*", 6 * 3600e3, "cle");
  if (err && err.quotaZero) return poser(n + "|" + f + "|*", 24 * 3600e3, "fonction");
  if ((err && err.horsCompte) || s === 404 || /not found for account|introuvable/i.test(msg))
    return poser(k, 24 * 3600e3, "modele");
  if (s === 429) return poser(k, err && err.retryMs ? Math.max(30e3, err.retryMs) : 10 * 60e3, "modele");
  if (
    /unsupported file|file extension|format (?:non|not) (?:pris|supported)|cannot be used|not supported for (?:this|audio)/i.test(
      msg,
    )
  )
    return poser(k, 24 * 3600e3, "modele"); // format ou modèle incompatible : inutile de réessayer aujourd'hui
  if (s === 422) return; // raté ponctuel sur cette demande
  if (s === 400) return poser(k, 10 * 60e3, "modele");
  if (s >= 500) return poser(k, 5 * 60e3, "modele");
  poser(k, 10 * 60e3, "modele");
}

export function reussiSpe(k) {
  const [n, f] = String(k).split("|");
  let ch = false;
  for (const x of [k, n + "|" + f + "|*"])
    if (PAUSE_SPE.delete(x)) {
      ECHEC_SPE.delete(x);
      ch = true;
    }
  if (ch) garderPausesSpe();
}

// Pourquoi une fonction n'a plus d'IA disponible alors qu'une clé sait la faire : le problème vient-il de la clé, du fournisseur ou du modèle ?
// 3.6.2 : message d'un fournisseur lisible (journal : « … head to: https://aistudio.g » coupé au milieu d'une adresse)
function msgPropre(s) {
  const t = String(s || "");
  if (/exceeded your current quota|quota exceeded|resource.?exhausted|free tier/i.test(t))
    return "quota gratuit épuisé";
  if (/concurrent/i.test(t)) return "trop de demandes en même temps";
  if (/authorization failed|unauthorized|invalid api key|incorrect api key/i.test(t)) return "clé refusée";
  let x = t
    .replace(/https?:\/\/\S+/g, "")
    .replace(
      /\s*(for more information|to monitor|please (check|try|visit|see)|head to|see https?)[\s\S]*$/i,
      "",
    )
    .replace(/\s+/g, " ")
    .trim();
  if (x.length > 110) {
    const p = x.slice(0, 110).lastIndexOf(" ");
    x = x.slice(0, p > 60 ? p : 110) + "…";
  }
  return x.replace(/[\s,:;(«]+$/, "");
}

export function raisonIndispo(fonction) {
  const l = persoPour(fonction, true, true).filter(
    (x) => fonction !== "musique" || MUSIQUE_OK.test(x.p.url || ""),
  );
  if (!l.length) return null;
  const ps = l.map((x) => ({ ...x, pa: pauseActive(x.k) })).filter((x) => x.pa);
  if (!ps.length) return null;
  const x = ps.sort((a, b) => a.pa.jusqua - b.pa.jusqua)[0],
    min = Math.max(1, Math.round((x.pa.jusqua - Date.now()) / 60e3)),
    qd = min >= 90 ? "dans environ " + Math.round(min / 60) + " h" : "dans " + min + " min";
  const mp = x.pa.msg ? msgPropre(x.pa.msg) : "",
    pq = mp ? " (" + mp + ")" : "";
  if (x.pa.niveau === "occupe")
    return "Ta clé **" + x.p.nom + "** a trop de demandes en cours. Onnaïa réessaiera " + qd + ".";
  if (x.pa.niveau === "cle")
    return (
      "Ta clé **" +
      x.p.nom +
      "** est refusée ou sans crédit chez le fournisseur" +
      pq +
      ". Vérifie-la dans Réglages → Connexions IA ; Onnaïa la réessaiera " +
      qd +
      "."
    );
  if (x.pa.niveau === "fonction")
    return (
      "Ta clé **" +
      x.p.nom +
      "** n'a pas droit à cette fonction avec ton offre actuelle" +
      pq +
      ". Onnaïa réessaiera " +
      qd +
      "."
    );
  return (
    "Le modèle **" +
    x.m +
    "** de ta clé **" +
    x.p.nom +
    "** a échoué récemment" +
    pq +
    ". Onnaïa le réessaiera " +
    qd +
    "."
  );
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherPausesIa() {
  // 3.6.1 : mises à l'écart gardées sur l'appareil (journal : SD3 « non ouvert pour ton compte » réessayé à chaque ouverture)
  try {
    const g = S.g("pauses_spe", {}) || {},
      now = Date.now();
    for (const [k, v] of Object.entries(g))
      if (v && v.j > now) {
        PAUSE_SPE.set(k, v.j);
        ECHEC_SPE.set(k, { msg: v.m || "", niveau: v.n || "modele" });
      }
  } catch {}
}
