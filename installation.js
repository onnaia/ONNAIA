// installation.js — Installation de l'appli sur l'écran d'accueil.
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import { audPing } from "./audience.js";
import { S } from "./etat.js";

// ---- Installation sur l'écran d'accueil ----
export const isStandalone = () => {
  try {
    return (
      matchMedia("(display-mode: standalone)").matches ||
      matchMedia("(display-mode: fullscreen)").matches ||
      matchMedia("(display-mode: minimal-ui)").matches ||
      navigator.standalone === true
    );
  } catch {
    return false;
  }
};

export const plat = () => {
  const u = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(u)) return "android";
  return "autre";
};

export let promptInstall = null;

export function installHtml() {
  const u = navigator.userAgent || "",
    p = plat();
  if (p === "ios") {
    const safari = !/CriOS|FxiOS|EdgiOS|OPiOS/.test(u);
    return (
      '<ol class="steps"><li>Touche le bouton <b>Partager</b> <span class="ico">⬆️</span> (le carré avec une flèche vers le haut), en bas de l\'écran' +
      (/iPad/.test(u) ? " ou en haut" : "") +
      ".</li><li>Fais défiler le menu et touche <b>« Sur l'écran d'accueil »</b>.</li><li>Touche <b>Ajouter</b>. Onnaïa apparaît alors comme une application : ouvre-le depuis son icône.</li></ol>" +
      (safari
        ? ""
        : "<p class=\"note\">Tu utilises un autre navigateur que Safari : si « Sur l'écran d'accueil » n'apparaît pas, ouvre cette page dans <b>Safari</b> et recommence.</p>")
    );
  }
  return (
    (promptInstall
      ? '<button class="b2 pri" data-a="instnow">' +
        ic("installer", 16) +
        ' Installer Onnaïa maintenant</button><p class="note">ou à la main :</p>'
      : "") +
    '<ol class="steps"><li>Touche le menu du navigateur <b>⋮</b> (trois points, en haut à droite' +
    (/SamsungBrowser/.test(u) ? " ; sur Samsung Internet : le menu ≡ en bas" : "") +
    ").</li><li>Touche <b>« Installer l'application »</b> (ou <b>« Ajouter à l'écran d'accueil »</b>).</li><li>Confirme. Onnaïa apparaît sur ton écran d'accueil : ouvre-le depuis son icône.</li></ol>"
  );
}

export function definirPromptInstall(valeur) {
  return (promptInstall = valeur);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherInstallation() {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptInstall = e;
    JN.log("install_possible", {});
  });

  addEventListener("appinstalled", () => {
    promptInstall = null;
    S.s("inst_off", true);
    S.s("inst_evt", true);
    JN.log("app_installee", {});
    audPing(false);
  });
}
