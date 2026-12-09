// aides-adaptateurs.js — Aides communes aux adaptateurs : passage par le relais, lecture et
// enrichissement des erreurs, conversion en data URL, attente.
import { raisonErreurFournisseur } from "./examen-modeles.js";

// ---- Adaptateur REPLICATE : des milliers de modèles (images, vidéo, musique, voix, retouche) avec une seule clé ----
// Replicate refuse les appels venant d'un navigateur : tout passe par la transmission sécurisée du relais (v17).
export let RELAIS_ADAPTATEURS = "";

export const definirRelaisAdaptateurs = (u) => {
  RELAIS_ADAPTATEURS = String(u || "");
};

export async function viaRelais(
  ff,
  {
    url,
    key,
    methode = "POST",
    corps = null,
    auth = "bearer",
    prefer = "",
    formulaire = null,
    accept = "",
    signal = null,
  },
) {
  if (!RELAIS_ADAPTATEURS)
    throw Object.assign(new Error("le relais Onnaïa n'est pas joignable"), { status: 0 });
  // signal : une création arrêtée (bouton stop, course perdue) coupe aussi l'appel qui passe par le relais (journal 3.5.1 : 90 s pour rien)
  const r = await ff(RELAIS_ADAPTATEURS, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "persohttp",
      url,
      key,
      methode,
      auth,
      ...(corps ? { corps: JSON.stringify(corps) } : {}),
      ...(formulaire ? { formulaire } : {}),
      ...(prefer ? { prefer } : {}),
      ...(accept ? { accept } : {}),
    }),
    ...(signal ? { signal } : {}),
  });
  return r;
}

export const versDataUrl = async (blob) => {
  const b = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return "data:" + (blob.type || "application/octet-stream") + ";base64," + btoa(s);
};

export const attendre = (ms, signal) =>
  new Promise((ok, ko) => {
    const t = setTimeout(ok, ms);
    if (signal)
      signal.addEventListener(
        "abort",
        () => {
          clearTimeout(t);
          ko(Object.assign(new Error("annulé"), { kind: "annule" }));
        },
        { once: true },
      );
  });

export async function lireErreur(r) {
  let brut = "";
  try {
    brut = typeof r.text === "function" ? await r.text() : JSON.stringify(await r.json());
  } catch {}
  let d = {};
  try {
    d = JSON.parse(brut);
  } catch {}
  let m = raisonErreurFournisseur(d, r.status);
  if (/^(erreur \d+|adresse ou modèle introuvable)$/.test(m) && brut && !/^\s*\{/.test(brut))
    m =
      brut
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 200) || m;
  const e = new Error(m);
  e.status = r.status;
  enrichirErreur(e, d, brut, r);
  return e;
}

/** Ajoute à une erreur ce que dit le fournisseur : délai à attendre (retryMs), quota à zéro (l'offre n'y donne pas droit),
 *  modèle non ouvert pour ce compte. Sert à la mémoire des échecs : on ne bloque que ce qui est vraiment bloqué, et le temps qu'il faut. */
export function enrichirErreur(e, d = {}, brut = "", r = null) {
  let dj = "";
  try {
    dj = d && typeof d === "object" ? JSON.stringify(d) : "";
  } catch {}
  const s = String(brut || "") + " " + dj + " " + String((e && e.message) || "");
  let ms = 0;
  try {
    const ra = r && r.headers && r.headers.get && r.headers.get("retry-after");
    if (ra && +ra > 0) ms = +ra * 1000;
  } catch {}
  for (const x of d && d.error && Array.isArray(d.error.details) ? d.error.details : []) {
    const v = x && x.retryDelay;
    if (v) {
      const n = parseFloat(v);
      if (n > 0) ms = Math.max(ms, n * 1000);
    }
  }
  {
    const m = s.match(
      /(?:retry|try again|réessa\w*)[^0-9]{0,20}(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?|m|min)\b/i,
    );
    if (m && !ms) ms = parseFloat(m[1]) * (/^m(in)?$/i.test(m[2]) ? 60000 : /^ms$/i.test(m[2]) ? 1 : 1000);
  }
  if (ms) e.retryMs = Math.min(Math.round(ms), 24 * 3600e3);
  if (
    /limit:\s*0\b|"quotaValue"\s*:\s*"0"|free.?tier[^.]{0,80}(not|no)\s+(available|access|supported)/i.test(s)
  )
    e.quotaZero = true;
  if (
    /not found for account|not available (?:for|to) (?:your|this) (?:account|plan|key)|does not have access|no access to (?:this )?model|not enabled for|requires (?:a )?(?:paid|upgrade)|is not supported for (?:this|your)/i.test(
      s,
    )
  )
    e.horsCompte = true;
  return e;
}
