// forcer-ia.js — Forcer une IA précise (« /nvidia … ») ou revenir en automatique.
import * as JN from "./journal.js";
import { render } from "./affichage-messages.js";
import { assistantCourant } from "./assistants-ui.js";
import { st, toast } from "./etat.js";
import { majModes } from "./modes.js";
import { nx } from "./moteur-ia.js";
import { persoId } from "./reglages.js";
import { cur0, save } from "./sauvegarde-conversations.js";

// ---------- FORCER UNE IA : « /nvidia ta question » (ce message), « /nvidia » seul (toute la conversation), « /auto » ----------
export const FAMILLES_IA = [
  "groq",
  "openrouter",
  "cloudflare",
  "puter",
  "nvidia",
  "openai",
  "mistral",
  "gemini",
  "google",
  "deepseek",
  "xai",
  "grok",
  "together",
  "cerebras",
  "fireworks",
  "anthropic",
  "claude",
  "perplexity",
  "ovhcloud",
  "ovh",
  "kilo",
  "ollama",
  "sambanova",
  "cohere",
  "pollinations",
  "huggingface",
  "hf",
  "deepinfra",
  "hyperbolic",
  "scaleway",
  "moonshot",
  "kimi",
  "nebius",
  "github",
];

const NOMS_IA = { groq: "Groq", openrouter: "OpenRouter", cloudflare: "Cloudflare", puter: "Puter" };

export function iasForcables() {
  const m = new Map();
  for (const e of nx.annuaire.entrees.values()) {
    if (!e.actif || e.horsCatalogue || (e.fonctionnalites || []).every((f) => f === "vision")) continue;
    const k = nx.annuaire.nomForcable(e);
    if (!m.has(k))
      m.set(k, {
        nom: NOMS_IA[k] || (st.perso.find((p) => persoId(p) === "perso-" + k) || {}).nom || k,
        n: 0,
        perso: k !== nx.annuaire.fournisseurDe(e) || /^perso-/.test(nx.annuaire.fournisseurDe(e)),
      });
    m.get(k).n++;
  }
  return m;
}

export function resoudreIA(nom) {
  const n = String(nom || "")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, ""),
    l = iasForcables();
  if (!n) return null;
  if (l.has(n)) return n;
  const sn = n.replace(/-/g, ""),
    alias = { hf: "hugging", ovh: "ovhcloud", kimi: "moonshot", github: "github" }[sn] || sn;
  const c = [...l.keys()].filter(
    (k) =>
      k.replace(/-/g, "").includes(alias) ||
      (n === "google" && k.includes("gemini")) ||
      (n === "grok" && k.includes("xai")) ||
      (n === "claude" && k.includes("anthropic")),
  );
  return c.length === 1 ? c[0] : null;
}

export const nomIAForcee = (k) => {
  const x = iasForcables().get(k);
  return x ? x.nom : k;
};

export function listeIAs() {
  const l = [...iasForcables().entries()];
  return l.length
    ? l
        .map(
          ([k, x]) =>
            "• **/" +
            k +
            "** : " +
            x.nom +
            (x.perso ? " (ta clé)" : "") +
            " · " +
            x.n +
            " modèle" +
            (x.n > 1 ? "s" : ""),
        )
        .join("\n")
    : "Aucune IA disponible pour le moment.";
}

export function changerAssistant(id) {
  const c = cur0();
  if (c && c.m.length) c.assistant = id === "general" ? undefined : id;
  else st.assistantSuivant = id === "general" ? null : id;
  save();
  majModes();
  render();
  const a = assistantCourant();
  toast(a.id === "general" ? "Assistant : Onnaïa" : "Assistant : " + (a.ic || !a.e ? "" : a.e + " ") + a.nom);
  JN.log("assistant", { id: a.id.slice(0, 20) });
}
