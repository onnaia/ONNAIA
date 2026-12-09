// taches.js — Plusieurs demandes en même temps : suivi des tâches en cours (une par conversation),
// bouton Stop, texte d'attente affiché.
import * as JN from "./journal.js";
import { render, say } from "./affichage-messages.js";
import { IC_SEND, updSb } from "./barre-ecriture.js";
import { $, st, toast } from "./etat.js";
import { rhistSiVisible } from "./historique.js";
import { notifier } from "./notifications.js";
import { cur0, save } from "./sauvegarde-conversations.js";

export function wait(m, tok) {
  const k = tok && TACHES.has(tok) ? tok : tacheAffichee(),
    t = k && TACHES.get(k);
  if (!t) return;
  t.msg = m;
  if (t.flux || t.c !== st.cur) return;
  const e = document.getElementById("typ");
  if (e) e.textContent = m;
}

// PLUSIEURS TÂCHES EN MÊME TEMPS : chaque demande a un numéro et appartient à UNE conversation. Pendant qu'une conversation
// travaille, on peut en ouvrir une autre et y écrire. « Stop » n'arrête que la tâche de la conversation affichée.
export const TACHES = new Map(); // numéro -> { c: id de la conversation, msg, flux, mention, t0 }

export const MAX_TACHES = 4;

export const tacheAffichee = () => {
  for (const [k, t] of TACHES) if (t.c === st.cur) return k;
  return 0;
};

export const vivant = (tok) => TACHES.has(tok) && !TACHES.get(tok).stop;

export let MENTION_ATTENTE = null; // « @prof » lu avant que la tâche ne démarre

// 3.9.0 : numéro unique de chaque demande pour le relais (préfixe propre à ce chargement de page)
const SESSION = Math.random().toString(36).slice(2, 8);

export function demarrerTache(c, msg) {
  const tok = (st.req = (st.req || 0) + 1);
  st.tacheRelais = SESSION + "-" + tok;
  TACHES.set(tok, {
    relais: st.tacheRelais,
    c: c.id,
    msg: msg || "Onnaïa réfléchit...",
    flux: "",
    mention: MENTION_ATTENTE,
    t0: Date.now(),
  });
  MENTION_ATTENTE = null;
  try {
    rhistSiVisible();
  } catch {}
  return tok;
}

/** 3.9.3 : sorte de la demande (recherche, mission, comparaison, battle) : le relais la compte une fois, au coût réglé dans /admin. */
export function genreTache(tok, genre) {
  const t = TACHES.get(tok);
  if (t) st.genres[t.relais] = genre;
}

export function finirTache(tok) {
  const t = TACHES.get(tok);
  if (!t) return;
  TACHES.delete(tok);
  delete st.genres[t.relais];
  // La demande suivante encore en cours (s'il y en a une) reprend son numéro ; sinon plus aucun numéro n'est envoyé.
  st.tacheRelais = [...TACHES.values()].map((x) => x.relais).pop() || "";
  try {
    rhistSiVisible();
  } catch {}
  // terminée dans une autre conversation que celle affichée : on le signale (toast + point dans l'historique)
  if (t.c !== st.cur) {
    const c = st.convs.find((x) => x.id === t.c);
    if (c && !t.stop) {
      c.nonLu = 1;
      save();
      toast("Réponse prête dans « " + String(c.t || "une conversation").slice(0, 40) + " »");
      notifier("Onnaïa a terminé", String(c.t || "").slice(0, 60));
    }
  }
}

export function arreter() {
  const k = tacheAffichee();
  const partiel = k ? TACHES.get(k).flux : "";
  if (k) {
    TACHES.get(k).stop = 1;
    TACHES.delete(k);
    try {
      rhistSiVisible();
    } catch {}
  }
  const b = $("#sb");
  if (b) b.innerHTML = IC_SEND;
  updSb();
  const c = cur0();
  if (c && c.m.length && c.m[c.m.length - 1].r === "user")
    say(
      c,
      partiel
        ? { p: "onnaia", c: partiel + "\n\n_⏹️ Réponse arrêtée._" }
        : { p: "local", err: 1, c: "⏹️ Réponse arrêtée." },
    );
  else render();
  JN.log("arret_demande", {});
}

export function definirMENTION_ATTENTE(valeur) {
  return (MENTION_ATTENTE = valeur);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherTaches() {
  // st.busy / st.msg / st.flux : ceux de la conversation AFFICHÉE (l'interface ne bloque que celle-là)
  Object.defineProperty(st, "busy", {
    configurable: true,
    get() {
      return tacheAffichee() ? 1 : 0;
    },
    set(v) {
      if (!v) {
        const k = tacheAffichee();
        if (k) TACHES.delete(k);
      }
    },
  });

  Object.defineProperty(st, "msg", {
    configurable: true,
    get() {
      const k = tacheAffichee();
      return k ? TACHES.get(k).msg : "";
    },
    set(v) {
      const k = tacheAffichee();
      if (k) TACHES.get(k).msg = v;
    },
  });

  Object.defineProperty(st, "flux", {
    configurable: true,
    get() {
      const k = tacheAffichee();
      return k ? TACHES.get(k).flux : "";
    },
    set(v) {
      const k = tacheAffichee();
      if (k) TACHES.get(k).flux = v;
    },
  });

  Object.defineProperty(st, "mention", {
    configurable: true,
    get() {
      const k = tacheAffichee();
      return k ? TACHES.get(k).mention : null;
    },
    set(v) {
      const k = tacheAffichee();
      if (k) TACHES.get(k).mention = v;
      else MENTION_ATTENTE = v;
    },
  });
}
