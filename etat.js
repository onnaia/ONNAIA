// etat.js — État partagé et petits outils de base : réglages sauvegardés (S), état de l'appli (st),
// journal (L), échappement HTML, notification courte (toast). Tous les autres fichiers s'appuient
// dessus.
import { VERSION } from "./config.js";
import * as JN from "./journal.js";
import { signalerPlein } from "./espace.js";

export const $ = (s) => document.querySelector(s),
  V = VERSION;

export const S = {
  g(k, d) {
    try {
      const v = localStorage.getItem("onnaia_" + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  s(k, v) {
    try {
      localStorage.setItem("onnaia_" + k, JSON.stringify(v));
      return true;
    } catch (e) {
      signalerPlein("local:" + k); // 3.9.0 : rien n'est effacé, l'utilisateur est prévenu
      return false;
    }
  },
};

export const st = {
  acc: {},
  perso: S.g("perso", []),
  legal: null,
  card: null,
  on: S.g("on", {}),
  convs: S.g("convs", []),
  cur: S.g("cur", null),
  saved: S.g("saved", []),
  horsLigne: S.g("horsligne", false),
  busy: 0,
  tests: [],
  sug: null,
  msg: "",
  tacheRelais: "", // 3.9.0 : numéro de la demande en cours, envoyé au relais (une demande = un seul décompte)
  genres: {}, // 3.9.3 : numéro de demande → sorte de demande (recherche, mission, comparaison…) : son coût est réglé dans /admin
};

export let pf = null;

export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

export const norm = (t) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export const num = (s) => parseFloat(String(s).replace(",", ".")),
  fx = (x) => +x.toFixed(4);

export function toast(m) {
  const e = $("#ts");
  e.textContent = m;
  e.style.display = "block";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (e.style.display = "none"), 2800);
}

let dernierL = null;

export function L(type, d = {}) {
  if (
    (type === "js_rejection" || type === "js_error") &&
    dernierL &&
    dernierL.type === type &&
    dernierL.msg === d.msg &&
    dernierL.at === (d.at || "") &&
    Date.now() - dernierL.t < 30000
  )
    return;
  dernierL = { type, msg: d.msg, at: d.at || "", t: Date.now() };
  JN.log(type, d);
}

export const g = (id) => document.getElementById(id);

// Mode normal = routeur : chaque réponse est écrite par la meilleure IA disponible. « Hors ligne » (choisi, ou sans connexion) = fonctions locales seulement.
export const horsLigne = () => !!st.horsLigne || !navigator.onLine;

// Mode Expert : sous chaque réponse, la trace du routage (IA choisie, temps, IA écartées). Mode Simple (par défaut) : interface épurée.
export const expert = () => !!S.g("expert", false);

export function definirPf(valeur) {
  return (pf = valeur);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherEtat() {
  addEventListener("error", (e) =>
    L("js_error", { msg: e.message, at: (e.filename || "").split("/").pop() + ":" + e.lineno }),
  );

  addEventListener("unhandledrejection", (e) => {
    const msg = String((e.reason && e.reason.message) || e.reason).slice(0, 200);
    L("js_rejection", { msg });
    if (/popErrorScope|device.*lost/i.test(msg)) JN.log("webgpu_perdu", { msg: msg.slice(0, 100) });
  });
}
