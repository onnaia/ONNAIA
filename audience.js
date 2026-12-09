// audience.js — Mesure d'audience anonyme (compteurs seulement, désactivable).
import { WORKER_URL } from "./config.js";
import * as JN from "./journal.js";
import { S } from "./etat.js";
import { isStandalone, plat } from "./installation.js";
import { cfCaps, cfV } from "./moteur-ia.js";
import { deviceId } from "./rapport.js";

// ---- Mesure d'audience anonyme : seulement des compteurs, sans contenu ni identifiant conservé (désactivable dans Réglages → Confidentialité et données) ----
const AUD = { n: S.g("aud_n", {}) };

let audEnCours = false;

export const audActif = () => S.g("aud", true) !== false;

export function audCompte(k, n = 1) {
  if (!audActif()) return;
  AUD.n[k] = (AUD.n[k] || 0) + n;
  S.s("aud_n", AUD.n);
}

export async function audPing(ouverture = false) {
  if (!audActif() || !S.g("fr_ok", false) || audEnCours || !navigator.onLine || cfV < 4 || !cfCaps.audience)
    return;
  const n = { ...AUD.n },
    app = isStandalone(),
    inst = !S.g("inst_sent", false) && (app || S.g("inst_evt", false));
  if (!ouverture && !inst) {
    if (!Object.values(n).some((v) => v > 0)) return;
    if (Date.now() - S.g("aud_t", 0) < 600e3) return;
  }
  audEnCours = true;
  try {
    const r = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        action: "ping",
        device: deviceId(),
        plat: plat(),
        app,
        ouverture,
        installation: !!inst,
        n,
      }),
    });
    if (r.ok) {
      S.s("aud_t", Date.now());
      for (const k of Object.keys(n)) AUD.n[k] = Math.max(0, (AUD.n[k] || 0) - n[k]);
      S.s("aud_n", AUD.n);
      if (inst) S.s("inst_sent", true);
      JN.log("audience", { ok: true, ouverture });
    }
  } catch {
  } finally {
    audEnCours = false;
  }
}

export function audDemarrer() {
  if (Date.now() - S.g("aud_open_t", 0) > 6 * 3600e3) {
    S.s("aud_open_t", Date.now());
    audPing(true);
  } else audPing(false);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherAudience() {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") audPing(false);
  });
}
