// moteur-ia.js — Le moteur Onnaïa (OnnaiaCorpsV12) créé une seule fois, avec son cache de réponses,
// sa recherche web, ses mémoires et le suivi des quotas.
import { OnnaiaCorpsV12, OnnaiaRate } from "./onnaia-corps.mjs";
import { WORKER_URL } from "./config.js";
import * as JN from "./journal.js";
import { audCompte } from "./audience.js";
import { needTools } from "./chargeur-outils.js";
import { S } from "./etat.js";
import { wait } from "./taches.js";

// ---------- Onnaïa : créé UNE seule fois ----------
export const nx = new OnnaiaCorpsV12();

let cacheT = 0;

export const entrees = () => [...nx.annuaire.entrees.values()];

const groupe = (e) => {
  const t = e.tags || [];
  return t.includes("perso")
    ? "perso"
    : t.includes("groq")
      ? "groq"
      : t.includes("openrouter")
        ? "openrouter"
        : t.includes("cloudflare")
          ? "cloudflare"
          : t.includes("puter")
            ? "puter"
            : "autre";
};

export const actifs = () => entrees().filter((e) => e.actif !== false);

export let puterOK = false,
  LASTVIA = null,
  cfV = 1,
  cfCaps = {};

// Journal de chaque appel d'IA (identifiant, durée, statut). Le transport d'origine est conservé tel quel (streaming compris).
export function enrober() {
  for (const en of nx.annuaire.entrees.values()) {
    if (en._w) continue;
    const o = en.transport,
      g = groupe(en);
    en.transport = async (arg) => {
      const t0 = Date.now(),
        test = !!(arg && arg.test);
      JN.log("ia_appel", {
        id: en.id,
        groupe: g,
        test,
        fonctionnalite: arg && arg.fonctionnalite,
        nb_messages: arg && arg.messages && arg.messages.length,
        taille: JSON.stringify((arg && arg.messages) || "").length,
        flux: !!(arg && arg.onToken && o.stream),
      });
      try {
        const r = await o(arg);
        JN.log("ia_ok", {
          id: en.id,
          ms: Date.now() - t0,
          texte: String((r && r.texte) || "").slice(0, 4000),
        });
        if (!test) LASTVIA = en.id;
        return r;
      } catch (e) {
        if (e && (e.kind === "annule" || e.name === "AbortError" || /abort/i.test(String(e.message || ""))))
          JN.log("ia_arretee", { id: en.id, ms: Date.now() - t0 });
        else
          JN.log("ia_erreur", {
            id: en.id,
            fournisseur: nx.annuaire.fournisseurDe(en),
            ms: Date.now() - t0,
            statut: e && e.status,
            type: e && e.kind,
            msg: String((e && (e.message || e.error?.message)) || e).slice(0, 300),
          });
        throw e;
      }
    };
    en.transport.stream = o.stream;
    en._w = 1;
  }
}

const NR = Object.values(nx).find((v) => v instanceof OnnaiaRate);

let nrT = "";

export function syncRate() {
  if (!NR) return;
  for (const e of (NR.entries || []).filter((x) => x.date > nrT)) {
    JN.log("corps_" + e.type, e);
    nrT = e.date;
  }
}

export function definirCfV(valeur) {
  return (cfV = valeur);
}

export function definirCfCaps(valeur) {
  return (cfCaps = valeur);
}

export function definirPuterOK(valeur) {
  return (puterOK = valeur);
}

export function definirLASTVIA(valeur) {
  return (LASTVIA = valeur);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherMoteurIa() {
  try {
    const m = S.g("memoires", []);
    if (Array.isArray(m)) {
      const propre = m.filter(
        (x) =>
          x &&
          x.texte &&
          !/\b(assistant|intelligence artificielle|chatbot|l['’]utilisateur|l utilisateur)\b|^(?:je suis (?:une? )?(?:ia|onna[iï]a))\b/i.test(
            x.texte,
          ),
      );
      nx.memoires = propre;
      if (propre.length !== m.length) S.s("memoires", propre);
    }
  } catch {}

  // Cache des réponses générales (sur l'appareil) : une question déjà posée ne coûte plus rien. 120 réponses gardées au plus.
  try {
    const c = S.g("cacherep", []);
    if (Array.isArray(c))
      nx.cacheReponses = new Map(
        c.filter((x) => Array.isArray(x) && x[1] && Date.now() - x[1].t < 7 * 864e5),
      );
  } catch {}

  nx.surCache = (c) => {
    clearTimeout(cacheT);
    cacheT = setTimeout(() => {
      S.s("cacherep", [...c.entries()].filter(([, v]) => v.texte.length <= 4000).slice(-120));
    }, 2000);
  };

  // Recherche web demandée par l'IA elle-même (« il me faut des informations récentes ») : faite par Onnaïa, puis réponse sourcée.
  nx.rechercheWeb = async (q) => {
    if (!navigator.onLine) return null;
    const T = await needTools();
    const w = await T.searchWeb(q, { timeout: 6000, workerUrl: WORKER_URL, workerWebOk: !!cfCaps.web });
    if (cfCaps.web) audCompte("web");
    JN.log("recherche_demandee", { q, trouve: !!w.found });
    return w.found ? { contexte: w.context, sources: w.sources } : null;
  };

  nx.surRecherche = (q) => wait("Onnaïa cherche sur Internet : " + String(q).slice(0, 60) + "…");
}
