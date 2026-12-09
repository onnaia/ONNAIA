// onnaia-corps.mjs — Le moteur d’Onnaïa (« corps »). Ce fichier ne contient plus de code : il réunit
// les modules du moteur et ré-exporte exactement les mêmes noms qu'avant (l'application et les
// tests l'importent toujours d'ici). Parcours d'une demande : lire -> sécurité (nez) -> comprendre
// (cerveau) -> répondre seul si possible (estomac, sacoche) -> sinon préparer le minimum utile
// (peau) -> appeler la moins coûteuse des IA capables (annuaire, bascule silencieuse) -> vérifier
// la livraison (immunitaire) -> voix unique Onnaïa (bouche). Règles : le code décide, jamais une IA
// ; une panne est dite honnêtement, jamais maquillée ; aucun nom de fournisseur n'est montré à
// l'utilisateur. Voir ARCHITECTURE.md.

export {
  INTENTS,
  CORPUS,
  SERVICE_PROFILES,
  ROUTER_VERSION,
  stripAccentsStrict,
  collapseDupLetters,
  sanitizeHygiene,
  separateInstructionAndPayload,
  analyzeMessageShape,
  detectInputKind,
  extractEntities,
  nettoyerPourNegation,
  extractNegativeConstraints,
  extractConstraints,
  expandAbbr,
  normalizeText,
  fuzzyMatch,
  lexicalSimilarity,
  routeRequest,
} from "./routeur-mots-cles.js";
export { VERSION_CORPS } from "./version-corps.js";
export { normTxt, estPetitePhrase, parleDeLui, normaliserOral } from "./utilitaires-texte.js";
export { informerFichier } from "./informateur-fichiers.js";
export {
  distanceLevenshteinCombien,
  corrigerFautesCombien,
  nettoyerFillersCombien,
  motsNombresEnChiffres,
  analyserCombien,
  estFactuel,
} from "./calcul-combien.js";
export {
  indiceSemantique,
  enleverPrefixeSituationNorm,
  detecterDocumentColle,
  analyserLongV17,
  comprendre,
} from "./comprendre.js";
export { memoirePertinente, construireCharge } from "./contexte-conversation.js";
export { voixOnnaia } from "./voix-onnaia.js";
export {
  texteErreur,
  estSurcharge,
  classifierErreur,
  FACTURATION,
  estFacturation,
  classifierLivraison,
  messagePanne,
} from "./erreurs-livraison.js";
export {
  ajouterMemoire,
  extraireMemoires,
  estDoublonHistorique,
  detecterCorrection,
  mettreAJourMemoire,
} from "./memoire-souvenirs.js";
export {
  nettoyerPourLocal,
  demandeComplexe,
  estSimpleLocal,
  deciderChemin,
  CacheSimple,
} from "./decision-locale.js";
export { recoller, estimerJetons, limiteEntree, appelerFonctionnalite } from "./transport-ia.js";
export {
  TABLES_CONVERSION,
  normaliserUnite,
  convertirUnite,
  calculerRegleDeTrois,
  nettoyerTexteBrut,
  statsTexte,
  extraireEmailsUrlsNombres,
  genererMotDePasse,
  tirerDe,
  pileOuFace,
  choixAleatoire,
  evaluerExpression,
  extraireCalcul,
  outilsLocauxPlus,
  factorielle,
  pgcd,
  ppcm,
  moyenneListe,
  medianeListe,
  parseDateFr,
  formaterDateFr,
  slugifier,
  sansAccents,
  estPalindrome,
  hexVersRgb,
  rgbVersHex,
  couleurComplementaire,
  genererUUID,
  base64Encode,
  base64Decode,
} from "./outils-locaux.js";
export { OnnaiaSacoche } from "./sacoche.js";
export {
  CATALOGUES,
  VITESSES,
  catalogueSupplementaire,
  catalogueSupplementaireTous,
} from "./catalogues-modeles.js";
export {
  niveauModele,
  choisirModeles,
  decrireModele,
  familleModele,
  preselectionner,
  EXAMEN,
} from "./niveaux-modeles.js";
export { fetchAdapte, adaptateurDe, appelPersoSimple } from "./adaptateurs.js";
export {
  modelesParFonction,
  modeleVideoGoogle,
  comprendreVideoPerso,
  genererImagePerso,
  retoucherImagePerso,
  genererVideoPerso,
  genererMusiquePerso,
  voixPerso,
  transcrirePerso,
} from "./fonctions-perso.js";
export { definirRelaisAdaptateurs, enrichirErreur } from "./aides-adaptateurs.js";
export { CATALOGUE_REPLICATE } from "./adaptateur-replicate.js";
export { CATALOGUE_NVIDIA_VISUEL, corrigerSelon422 } from "./adaptateur-nvidia.js";
export { CATALOGUE_FAL } from "./adaptateur-fal.js";
export { CATALOGUE_STABILITY } from "./adaptateur-stability.js";
export {
  examinerModeles,
  raisonEchecExamen,
  equipeDepuisExamen,
  equipeComplete,
  equipeSansExamen,
  raisonErreurFournisseur,
  listerModelesPerso,
  niveauxPour,
} from "./examen-modeles.js";
export {
  CONSIGNE_OUTILS,
  CONSIGNE_MEMOIRE,
  lireOutils,
  souvenirValable,
  masquerBalises,
  prochainsJours,
  promptSysteme,
  sansPensee,
} from "./consignes.js";
export { lireFlux } from "./flux-streaming.js";
export { OnnaiaCorps, OnnaiaCorpsV11 } from "./corps-base.js";
export {
  OnnaiaNerfs,
  validerFichierContrat,
  validerChargeContrat,
  validerMessagesContrat,
  validerReponseContrat,
  OnnaiaColonne,
  OnnaiaRate,
  effacerDonneesSensibles,
  detecterInjection,
  detecterFichierDangereux,
  detecterHumeur,
  adapterTon,
  capacitesHorsLigne,
  messageHorsLigne,
} from "./organes.js";
export { OnnaiaMains } from "./mains.js";
export { abregerReponse, OnnaiaCorpsV12 } from "./corps-v12.js";
