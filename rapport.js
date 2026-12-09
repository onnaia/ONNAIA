// rapport.js — Rapport technique anonyme et avis envoyés au relais (avec l'accord de
// l'utilisateur).
import * as JN from "./journal.js";
import { WORKER_URL } from "./config.js";
import { $, S, V, toast } from "./etat.js";
import { isStandalone } from "./installation.js";
import { cfCaps, cfV } from "./moteur-ia.js";
import { limite } from "./puter.js";

// ---- Rapport technique anonyme (accord de l'utilisateur obligatoire) ----
export function deviceId() {
  let d = S.g("did", ""),
    t = S.g("did_t", 0);
  if (d && !t) {
    t = Date.now();
    S.s("did_t", t);
  }
  if (d && Date.now() - t > 365 * 864e5) d = "";
  if (!d) {
    d = crypto.randomUUID
      ? crypto.randomUUID()
      : "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    S.s("did", d);
    S.s("did_t", Date.now());
  }
  return d;
}

function envInfo() {
  const u = navigator.userAgent || "",
    os = /iPhone|iPad|iPod/.test(u)
      ? "iOS"
      : /Android/.test(u)
        ? "Android"
        : /Windows/.test(u)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(u)
            ? "macOS"
            : /Linux/.test(u)
              ? "Linux"
              : "?",
    ver = ((u.match(/(?:OS|Android|Windows NT|Mac OS X) ([\d._]+)/) || [])[1] || "")
      .replace(/_/g, ".")
      .split(".")
      .slice(0, 2)
      .join("."),
    nav = /EdgA?\/|EdgiOS/.test(u)
      ? "Edge"
      : /SamsungBrowser/.test(u)
        ? "Samsung"
        : /OPR\//.test(u)
          ? "Opera"
          : /Firefox|FxiOS/.test(u)
            ? "Firefox"
            : /CriOS|Chrome/.test(u)
              ? "Chrome"
              : /Safari/.test(u)
                ? "Safari"
                : "?",
    nv = (u.match(/(?:Version|CriOS|Chrome|Firefox|FxiOS|EdgA?|EdgiOS)\/(\d+)/) || [])[1] || "";
  return {
    os,
    os_v: ver,
    nav,
    nav_v: nv,
    ecran: [screen.width, screen.height, +(devicePixelRatio || 1).toFixed(2)],
    fenetre: [innerWidth, innerHeight],
    standalone: isStandalone(),
    langue: (navigator.language || "").slice(0, 5),
    mem: navigator.deviceMemory || null,
    v: V,
  };
}

let envoiEnCours = false;

export async function envoyerRapport() {
  if (envoiEnCours || S.g("tel", null) !== true || !navigator.onLine || cfV < 3 || !cfCaps.journal)
    return false;
  const jour = new Date().toISOString().slice(0, 10);
  if (S.g("tel_day", "") === jour) return false;
  envoiEnCours = true;
  try {
    const { entrees, dernier } = await JN.rapportAnonyme(S.g("tel_t", ""));
    if (!entrees.length) {
      S.s("tel_day", jour);
      return false;
    }
    const r = await limite(
      fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "journal", device: deviceId(), v: V, env: envInfo(), entrees }),
      }),
      15000,
    );
    if (r.ok) {
      S.s("tel_day", jour);
      S.s("tel_t", dernier);
      JN.log("rapport_envoye", { n: entrees.length });
      return true;
    }
    JN.log("rapport_echec", { statut: r.status });
  } catch (e) {
    JN.log("rapport_echec", { msg: String((e && e.message) || e).slice(0, 80) });
  } finally {
    envoiEnCours = false;
  }
  return false;
}

export async function envoyerAvis() {
  const msg = (($("#fb-msg") || {}).value || "").trim();
  if (msg.length < 3) return toast("Écris d'abord ton message");
  if (!navigator.onLine) return toast("Pas de connexion : réessaie plus tard");
  if (cfV < 3 || !cfCaps.journal) return toast("L'envoi n'est pas disponible pour le moment");
  const b = $("#fb-go");
  b.disabled = true;
  try {
    const r = await limite(
      fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "feedback",
          device: deviceId(),
          v: V,
          categorie: ($("#fb-cat") || {}).value || "autre",
          message: msg.slice(0, 2000),
          contact: (($("#fb-ct") || {}).value || "").trim().slice(0, 120),
        }),
      }),
      15000,
    );
    if (r.ok) {
      $("#fb-msg").value = "";
      toast("Merci ! Ton message a bien été envoyé.");
      JN.log("avis_envoye", { nom: ($("#fb-cat") || {}).value });
    } else
      toast(
        r.status === 429
          ? "Trop de messages envoyés : réessaie plus tard"
          : "Envoi impossible pour le moment",
      );
  } catch (e) {
    toast("Envoi impossible : vérifie ta connexion");
  } finally {
    b.disabled = false;
  }
}
