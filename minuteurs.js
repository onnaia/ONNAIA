// minuteurs.js — Minuteurs sur l'appareil : lecture de la durée, compte à rebours, sonnerie,
// vibration, notification.
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import { $, esc, toast } from "./etat.js";
import { nm } from "./memoire.js";
import { notifier } from "./notifications.js";

export const MINUTEUR_RE =
  /\b(minuteurs?|minuterie|minutteur|minuteru|minutur|minuter|minutreur|timer|timeur|compte a rebours?|decompte)\b|\b(rap+el+e?s?|rapel|previens|prevenir|alerte|reveil+e?|sonne)[- ]?moi (dans|d ici)\b/;

// ---------- Minuteurs (sur l'appareil) : alerte sonore, vibration et notification ----------
const MINUTEURS = new Map();

export function dureeTexte(t) {
  const n = String(t).replace(/,/g, ".");
  let s = 0,
    ok = false;
  const re =
    /(\d+(?:\.\d+)?)\s*(h(?:eures?)?|min(?:utes?)?|mn|m(?![a-z])|s(?:ec(?:ondes?)?)?)(?:\s*(\d{1,2})(?!\s*[a-z]))?/g;
  let x;
  while ((x = re.exec(n))) {
    ok = true;
    const v = +x[1],
      u = x[2][0];
    s += u === "h" ? v * 3600 : u === "m" ? v * 60 : v;
    if (x[3]) s += u === "h" ? +x[3] * 60 : u === "m" ? +x[3] : 0;
  }
  if (!ok && /\b(une|un) (minute|heure)\b/.test(n)) {
    ok = true;
    s = /heure/.test(n) ? 3600 : 60;
  }
  if (!ok && /\bune demi[- ]heure\b/.test(n)) {
    ok = true;
    s = 1800;
  }
  return ok ? Math.round(s) : 0;
}

const hms = (s) => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return ((h ? h + " h " : "") + (m ? m + " min " : "") + (x || (!h && !m) ? x + " s" : "")).trim();
};

export function minuteur(arg, raw) {
  // Plusieurs durées dans la phrase = plusieurs minuteurs (« un de 10 s et un de 20 s », « deux minuteurs, 5 et 10 min »…).
  // Seule exception : une durée composée (« 1 h et 30 min », « 2 min 30 », « 5 min et 30 s ») = un seul minuteur.
  {
    const re =
        /(\d+(?:[.,]\d+)?)\s*(h(?:eures?)?|min(?:utes?)?|mn|m(?![a-z])|s(?:ec(?:onde)?s?)?)(?:\s*(\d{1,2})(?!\s*[a-z]))?/gi,
      l = [];
    let x;
    const t = String(arg).replace(
      /(\d+(?:[.,]\d+)?)\s*(et|,|ou|puis)\s*(\d+(?:[.,]\d+)?)\s*(h(?:eures?)?|min(?:utes?)?|mn|s(?:ec(?:onde)?s?)?)\b/gi,
      "$1 $4 $2 $3 $4",
    );
    while ((x = re.exec(t))) l.push({ i: x.index, f: re.lastIndex, u: x[2][0].toLowerCase(), txt: x[0] });
    const rang = { h: 3, m: 2, s: 1 },
      plusieurs =
        /\b(deux|trois|quatre|plusieurs|2|3|4)\s+(minuteurs|minuteries|timers|comptes?)\b|\bminuteurs\b|\bun autre\b|\bune autre\b|\bsecond\b|\bdeuxieme\b/i.test(
          nm(raw) + " " + nm(t),
        );
    const compose =
      l.length === 2 &&
      !plusieurs &&
      rang[l[0].u] > rang[l[1].u] &&
      /^\s*(et)?\s*$/i.test(t.slice(l[0].f, l[1].i));
    if (l.length > 1 && l.length <= 5 && !compose) {
      const r = l.map((d) => lancerMinuteur(dureeTexte(d.txt), ""));
      if (r.every(Boolean)) return r.join("\n\n");
    }
  }
  const s = dureeTexte(arg);
  if (!s)
    return /^\s*$/.test(arg) ? "⏱️ Pour combien de temps ? Écris par exemple « minuteur 10 minutes »." : null;
  const apres = String(raw).replace(
      /^.*?(?:\d+(?:[.,]\d+)?\s*(?:h(?:eures?)?|min(?:utes?)?|mn|s(?:ec(?:ondes?)?)?)\b\s*(?:\d{1,2}\b)?\s*(?:et\s+(?=\d))?)+/i,
      "",
    ),
    lib =
      apres === String(raw)
        ? ""
        : apres
            .replace(/^(?:pour|de|d'|:|-)\s*/i, "")
            .replace(/[.!?]+$/, "")
            .slice(0, 40);
  return lancerMinuteur(s, lib);
}

export function lancerMinuteur(s, lib) {
  s = Math.round(+s || 0);
  lib = String(lib || "").slice(0, 40);
  if (s <= 0) return null;
  if (s > 86400) return "⏱️ Un minuteur dure au plus 24 heures.";
  const id = Date.now() + Math.random(),
    fin = Date.now() + s * 1000;
  try {
    if ("Notification" in window && Notification.permission === "default")
      Notification.requestPermission().catch(() => {});
  } catch {}
  MINUTEURS.set(id, { fin, lib, t: setTimeout(() => sonner(id), s * 1000) });
  majMinuteurs();
  JN.log("minuteur", { s });
  return (
    "⏱️ Minuteur lancé : **" +
    hms(s) +
    "**" +
    (lib ? " (" + lib.trim() + ")" : "") +
    " — fin à **" +
    new Date(fin).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      second: s < 120 ? "2-digit" : undefined,
    }) +
    "**. Garde Onnaïa ouverte : je te préviens par un son" +
    ("vibrate" in navigator ? ", une vibration" : "") +
    " et une notification."
  );
}

function bip() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext,
      ac = new AC();
    [0, 0.35, 0.7, 1.4, 1.75, 2.1].forEach((t) => {
      const o = ac.createOscillator(),
        g = ac.createGain();
      o.frequency.value = 880;
      o.connect(g);
      g.connect(ac.destination);
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.4, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.28);
      o.start(ac.currentTime + t);
      o.stop(ac.currentTime + t + 0.3);
    });
    setTimeout(() => {
      try {
        ac.close();
      } catch {}
    }, 3000);
  } catch {}
}

function sonner(id) {
  const x = MINUTEURS.get(id);
  if (!x) return;
  MINUTEURS.delete(id);
  majMinuteurs();
  bip();
  try {
    navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]);
  } catch {}
  const msg = "⏰ Minuteur terminé" + (x.lib ? " : " + x.lib.trim() : " !");
  toast(msg);
  notifier("Onnaïa", msg);
}

function majMinuteurs() {
  let e = $("#minuteurs");
  if (!MINUTEURS.size) {
    if (e) e.remove();
    clearInterval(majMinuteurs.t);
    majMinuteurs.t = 0;
    return;
  }
  if (!e) {
    e = document.createElement("div");
    e.id = "minuteurs";
    e.setAttribute("aria-live", "off");
    document.body.appendChild(e);
    e.onclick = (ev) => {
      const b = ev.target.closest("[data-min]");
      if (!b) return;
      const x = [...MINUTEURS].find(([k]) => String(k) === b.dataset.min);
      if (x) {
        clearTimeout(x[1].t);
        MINUTEURS.delete(x[0]);
        majMinuteurs();
        toast("Minuteur annulé");
      }
    };
  }
  e.innerHTML = [...MINUTEURS]
    .map(
      ([k, x]) =>
        "<span>" +
        ic("minuteur", 15) +
        " " +
        hms((x.fin - Date.now()) / 1000) +
        (x.lib ? " · " + esc(x.lib.trim()) : "") +
        '<button type="button" data-min="' +
        k +
        '" aria-label="Annuler ce minuteur">' +
        ic("fermer", 14) +
        "</button></span>",
    )
    .join("");
  if (!majMinuteurs.t) majMinuteurs.t = setInterval(majMinuteurs, 1000);
}
