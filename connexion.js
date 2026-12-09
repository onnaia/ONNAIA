// connexion.js — État de la connexion (en ligne / hors ligne), ligne d'état, enregistrement du
// service worker.
import { majModeLocal } from "./demarrage-ia.js";
import { $, L, st } from "./etat.js";
import { pbadge } from "./puter.js";

export function upd() {
  pbadge();
  majModeLocal();
  // 3.9.1 : plus de « Prêt » sous le titre ; la ligne n'apparaît que pour prévenir (hors ligne, mode Local)
  const e = $("#stt"),
    t = !navigator.onLine ? "Hors ligne — fonctions locales seulement" : st.horsLigne ? "Mode Local (sans IA)" : "";
  e.textContent = t;
  e.hidden = !t;
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherConnexion() {
  addEventListener("online", upd);

  addEventListener("offline", upd);

  if ("serviceWorker" in navigator)
    addEventListener("load", () =>
      navigator.serviceWorker.register("./sw.js").catch((e) => L("sw_error", { msg: e.message })),
    );
}
