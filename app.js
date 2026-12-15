// app.js — Chef d'orchestre d’ONNAÏA. Il ne contient plus de logique : il charge chaque module
// puis lance leurs branchements (écouteurs, réglages initiaux) dans l'ordre d'origine. Pour savoir
// où se trouve quoi, voir ARCHITECTURE.md.

import { brancherEtat } from "./etat.js";
import { brancherCompte } from "./compte.js";
import { brancherAccueil } from "./accueil.js";
import { brancherTaches } from "./taches.js";
import { brancherSauvegardeConversations } from "./sauvegarde-conversations.js";
import { brancherPanneauCreations } from "./panneau-creations.js";
import { brancherEquipeIa } from "./equipe-ia.js";
import { brancherAffichageMessages } from "./affichage-messages.js";
import { brancherMoteurIa } from "./moteur-ia.js";
import { brancherPuter } from "./puter.js";
import { brancherRelaisAnnuaire } from "./relais-annuaire.js";
import { brancherDemarrageIa } from "./demarrage-ia.js";
import { brancherPausesIa } from "./pauses-ia.js";
import { brancherApplisAuDemarrage } from "./applis.js";
import { brancherNotifications } from "./notifications.js";
import { brancherApparence } from "./apparence.js";
import { brancherAudience } from "./audience.js";
import { brancherInstallation } from "./installation.js";
import { brancherReglages } from "./reglages.js";
import { brancherNavigation } from "./navigation.js";
import { brancherEnvoi } from "./envoi.js";
import { brancherMenus } from "./menus.js";
import { brancherProjets } from "./projets.js";
import { brancherActionsMessage } from "./actions-message.js";
import { brancherRaccourcis } from "./raccourcis.js";
import { brancherAssistantsUi } from "./assistants-ui.js";
import { brancherTransfertUi } from "./transfert-ui.js";
import { brancherModes } from "./modes.js";
import { brancherHistorique } from "./historique.js";
import { brancherBarreEcriture } from "./barre-ecriture.js";
import { brancherPiecesJointes } from "./pieces-jointes.js";
import { brancherDictee } from "./dictee.js";
import { brancherVoix } from "./voix.js";
import { brancherClicsMessages } from "./clics-messages.js";
import { brancherConnexion } from "./connexion.js";
import { brancherMiseEnPage } from "./mise-en-page.js";
import { brancherConsentement } from "./consentement.js";
import { brancherDemarrage } from "./demarrage.js";

// Démarrage fiable (#152) : si on arrive ici, TOUS les fichiers de l'appli se sont bien chargés (aucun import manquant).
// Chaque branchement est ensuite isolé : si l'un échoue (bug ponctuel d'un module), on le note dans la console mais on
// ne gèle pas tout — l'interface reste utilisable. L'écran « Réessayer » n'est retiré qu'une fois l'interface armée.
const BRANCHEMENTS = [
  brancherEtat, brancherCompte, brancherAccueil, brancherTaches, brancherSauvegardeConversations,
  brancherPanneauCreations, brancherEquipeIa, brancherAffichageMessages, brancherMoteurIa, brancherPuter,
  brancherRelaisAnnuaire, brancherDemarrageIa, brancherPausesIa, brancherApplisAuDemarrage, brancherNotifications,
  brancherApparence, brancherAudience, brancherInstallation, brancherReglages, brancherNavigation,
  brancherEnvoi, brancherMenus, brancherProjets, brancherActionsMessage, brancherRaccourcis,
  brancherAssistantsUi, brancherTransfertUi, brancherModes, brancherHistorique, brancherBarreEcriture,
  brancherPiecesJointes, brancherDictee, brancherVoix, brancherClicsMessages, brancherConnexion,
  brancherMiseEnPage, brancherConsentement, brancherDemarrage,
];
for (const fn of BRANCHEMENTS) {
  try { fn(); } catch (e) { try { console.error("ONNAÏA — démarrage : « " + (fn && fn.name) + " » a échoué", e); } catch {} }
}
try {
  if (typeof window !== "undefined" && window.__onnaiaPret) window.__onnaiaPret();
} catch {}
