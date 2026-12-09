// demarrage.js — Dernières étapes du démarrage : lecture des liens, première conversation affichée,
// minuteries de fond, journal.
import * as JN from "./journal.js";
import { render } from "./affichage-messages.js";
import { lireLienAssistant } from "./assistants-ui.js";
import { invite } from "./barre-ecriture.js";
import { upd } from "./connexion.js";
import { frEtape } from "./consentement.js";
import { pret } from "./demarrage-ia.js";
import { $, L, V } from "./etat.js";
import { isStandalone } from "./installation.js";
import { viewportDiag } from "./mise-en-page.js";
import { nx } from "./moteur-ia.js";
import { view } from "./navigation.js";
import { pbadge } from "./puter.js";
import { envoyerRapport } from "./rapport.js";
import { cur0, paires, rehydrater } from "./sauvegarde-conversations.js";
import { lireLienTransfert } from "./transfert-ui.js";

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherDemarrage() {
  // L'écran d'accueil (information + consentement) s'affiche immédiatement, sans attendre la connexion aux IA.
  frEtape();

  lireLienAssistant();

  lireLienTransfert();

  pret.then(() => {
    pbadge();
    setTimeout(envoyerRapport, 6000);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) envoyerRapport();
  });

  nx.chargerConversation(paires(cur0()));

  $("#in").placeholder = invite();

  render();

  rehydrater(cur0());

  upd();

  view("chat");

  viewportDiag("start");

  setTimeout(() => viewportDiag("1s"), 1000);

  addEventListener("resize", () => viewportDiag("resize"));

  addEventListener("pageshow", () => view("chat"));

  setTimeout(upd, 1500);

  setInterval(() => {
    upd();
    pbadge();
  }, 60000);

  JN.instrumenter({ version: V, standalone: isStandalone() });

  L("start", { v: V });
}
