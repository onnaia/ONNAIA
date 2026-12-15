// ONNAÏA 3.7 — MÉTIERS (assistants), SKILLS (leurs outils) et choix automatique.
// Principe décidé avec l'éditeur : ASSISTANTS = les métiers ; SKILLS = les outils des métiers ; ARTEFACTS = le registre de ce
// qu'ils produisent (voir creations.js). Tout est automatique par défaut ; un assistant choisi par l'utilisateur (@ ou assistant
// de la conversation) reste TOUJOURS prioritaire ; le mode expert permet de désactiver des métiers et des outils.
// Les consignes d'un skill ne partent vers l'IA QUE quand il est utile (jamais pour une petite phrase) : moins de jetons.

import { estPetitePhrase, normTxt } from "./onnaia-corps.mjs";

// Métiers de l'équipe au lancement (l'essentiel) : identifiants des assistants (assistants.js).
export const METIERS_EQUIPE = ["redacteur", "dev", "traducteur", "prof", "pro", "analyste", "da"];
// « par le Rédacteur », « par l'Analyste »… (affichage discret sous la réponse)
export const PAR = { redacteur: "le Rédacteur", dev: "le Développeur", traducteur: "le Traducteur", prof: "le Prof particulier", pro: "l'Assistant pro", analyste: "l'Analyste", da: "le Directeur artistique", cuisine: "le Chef cuisinier", correcteur: "le Correcteur" };
export const parQui = (a) => (a ? PAR[a.id] || (a.nom ? "« " + a.nom + " »" : "Onnaïa") : "Onnaïa");

// Verbes de production : sans eux, une phrase qui cite « CV » ou « tableau » est souvent une simple question (« c'est quoi un CV ? »).
const FAIRE = "(?:fais|fait|faites|faire|ecris|ecrire|ecrit|redige|rediger|redigez|cree|creer|creez|prepare|preparer|preparez|genere|generer|donne|donne moi|propose|proposer|elabore|elaborer|monte|monter|construis|construire|realise|realiser|etablis|etablir|dresse|dresser|mets|mettre|transforme|ameliore|ameliorer|refais|adapte|aide moi a|peux tu|pourrais tu|tu peux|j ai besoin|il me faut|je veux|je voudrais|j aimerais|besoin d)";
const AVEC_VERBE = (motif) => new RegExp("\\b" + FAIRE + "\\b[^.?!]{0,80}" + motif + "|" + motif + "[^.?!]{0,40}\\b(?:a faire|a rediger|a preparer|stp|s il te plait|svp|pour moi)\\b");

// 3.7.2 : une demande sans verbe (« cv de boulanger », « Un CV pour un poste de caissier », « mon cv ») vise aussi l'outil,
// sauf si c'est une question sur le sujet (« c'est quoi un CV ? », « comment faire un bon CV ? »).
const QUESTION = /^(?:c est quoi|qu est ce|quest ce|comment|pourquoi|quel|quelle|quels|quelles|est ce que|combien|ou |a quoi|faut il|dois je|quand)\b/;
const SANS_VERBE = (motif) => new RegExp("^(?:et |alors |bon |ok |stp |svp )?(?:un |une |mon |ma |mes |le |la |les |nouveau |nouvelle |petit |petite |beau |belle )*" + motif);
const DEMANDE = (motif) => (n, o = {}) => !QUESTION.test(n) && (AVEC_VERBE(motif).test(n) || (!o.question && n.includes(" ") && SANS_VERBE(motif).test(n)));

/**
 * Les skills d’Onnaïa (uniquement les nôtres au lancement). Chacun : consignes précises + format attendu + exemple court.
 * metiers : métiers qui savent s'en servir (le premier actif est choisi) ; artefact : le résultat s'ouvre dans le panneau.
 */
export const SKILLS = [
  { id: "cv", nom: "CV", metiers: ["redacteur", "pro"], artefact: "document", test: (n, o) => /\b(?:cv|curriculum)\b/.test(n) && (DEMANDE("\\b(?:cv|curriculum(?: vitae)?)\\b")(n, o) || /\b(?:cv|curriculum(?: vitae)?) (?:de|d|pour|en tant que|comme)\b/.test(n) && !QUESTION.test(n)),
    consignes: "Rédige directement le document complet, sans poser de questions avant (ce qui manque va entre [crochets] et tu le signales en une ligne à la fin). Rédige un CV français moderne d'une page. Format : nom et titre du poste visé ; coordonnées (laisse des [crochets] pour ce qui manque) ; « Profil » en 2-3 lignes ; « Expériences » de la plus récente à la plus ancienne (poste, entreprise, dates, 2-4 réalisations avec des verbes d'action et des chiffres quand c'est possible) ; « Formation » ; « Compétences » ; « Langues » ; « Centres d'intérêt » s'ils servent la candidature. N'invente aucune expérience ni diplôme : utilise ce que la personne a dit et laisse des [à compléter]. Titres Markdown (##), listes à puces, aucune phrase d'introduction. Exemple de ligne : « - Augmentation de 15 % des ventes du rayon en 6 mois »." },
  { id: "lettre", nom: "Lettre de motivation", metiers: ["redacteur", "pro"], artefact: "document", test: (n) => /\blettre de motivation\b|\bcandidature spontanee\b/.test(n) && !/^(?:c est quoi|qu est ce)/.test(n),
    consignes: "Rédige directement le document complet, sans poser de questions avant (ce qui manque va entre [crochets] et tu le signales en une ligne à la fin). Rédige une lettre de motivation française d'une page. Format : coordonnées de l'expéditeur et du destinataire (entre [crochets] si inconnues), lieu et date, objet « Candidature au poste de … », formule d'appel, 3 paragraphes (vous : ce qui attire dans l'entreprise ; moi : expériences et compétences utiles, avec un exemple concret ; nous : ce que j'apporterai et demande d'entretien), formule de politesse complète, signature. Ton sincère et précis, sans phrases toutes faites. N'invente aucun fait ; laisse des [à compléter]. Exemple d'objet : « Candidature au poste de vendeur en boulangerie »." },
  { id: "mail_pro", nom: "Mail professionnel", metiers: ["redacteur", "pro"], artefact: "document", test: (n) => AVEC_VERBE("\\b(?:mail|e mail|email|courriel)\\b").test(n) && /\b(?:pro|professionnel|client|patron|manager|chef|collegue|rh|recruteur|entreprise|fournisseur|reunion|formel|poli|relance|candidature|devis|facture|rendez vous)\b/.test(n),
    consignes: "Rédige directement le document complet, sans poser de questions avant (ce qui manque va entre [crochets] et tu le signales en une ligne à la fin). Rédige un mail professionnel français. Format : « Objet : » court et précis ; formule d'appel adaptée ; message en 2 à 4 paragraphes courts (contexte, demande ou information, prochaine étape avec une date si utile) ; formule de politesse ; signature [Prénom Nom]. Ton courtois et direct, sans jargon. Exemple d'objet : « Report de notre réunion du 12 mars »." },
  { id: "courrier", nom: "Courrier administratif", metiers: ["redacteur", "pro"], artefact: "document", test: (n) => /\b(?:resiliation|resilier|reclamation|contestation|contester|mise en demeure)\b/.test(n) || (/\b(?:courrier|lettre)\b/.test(n) && /\b(?:administration|mairie|caf|impots|assurance|bailleur|proprietaire|recommande|banque|operateur|employeur|syndic|prefecture)\b/.test(n)),
    consignes: "Rédige directement le document complet, sans poser de questions avant (ce qui manque va entre [crochets] et tu le signales en une ligne à la fin). Rédige un courrier administratif français. Format : expéditeur (nom, adresse, références client entre [crochets]) en haut à gauche ; destinataire à droite ; lieu et date ; « Objet : » précis ; si utile « Lettre recommandée avec accusé de réception » et les références (n° de contrat, de dossier) ; corps clair : faits datés, demande précise, base légale seulement si tu es sûr de l'article ; délai de réponse demandé ; formule de politesse complète ; signature. N'invente ni article de loi ni montant. Exemple d'objet : « Résiliation de mon contrat n° [référence] »." },
  { id: "facture", nom: "Facture ou devis", metiers: ["pro", "analyste"], artefact: "tableau", test: (n) => /\b(?:facture|devis)\b/.test(n) && (AVEC_VERBE("\\b(?:facture|devis)\\b").test(n) || /\b(?:ht|ttc|tva)\b/.test(n)),
    consignes: "Produis une facture ou un devis français. Format : émetteur et client (entre [crochets] si inconnus, avec SIRET), numéro et date, (devis : durée de validité), tableau Markdown | Désignation | Quantité | Prix unitaire HT | Total HT |, puis Total HT, TVA (taux indiqué, 20 % par défaut sauf mention contraire, ou « TVA non applicable, art. 293 B du CGI » pour une micro-entreprise qui le précise), Total TTC, conditions et date de paiement. Vérifie chaque calcul ligne par ligne : les totaux doivent être exacts au centime. Exemple de ligne : | Peinture salon | 3 jours | 250,00 € | 750,00 € |." },
  { id: "fiche", nom: "Fiche de révision", metiers: ["prof"], artefact: "document", test: (n) => /\bfiches? de revision\b|\bfiche (?:de cours|memo|recap)\b/.test(n) || (/\b(?:reviser|revision)\b/.test(n) && AVEC_VERBE("\\b(?:fiche|resume|synthese)\\b").test(n)),
    consignes: "Fais une fiche de révision claire et complète. Format : titre ; « L'essentiel » en 3 lignes ; notions clés avec définitions courtes en gras ; dates, formules ou règles importantes dans une liste ; un exemple concret ; « Pièges à éviter » ; 3 questions d'auto-évaluation avec leurs réponses à la fin. Niveau adapté à l'élève, phrases courtes, aucune information inventée. Exemple de notion : « **Dénominateur** : le nombre sous la barre de fraction »." },
  { id: "resume", nom: "Résumé structuré", metiers: ["pro", "prof"], artefact: null, test: (n) => /^(?:resume|resumes|resumer|synthetise|fais (?:moi )?(?:un |une )?(?:resume|synthese))\b/.test(n) || AVEC_VERBE("\\b(?:resume|synthese)\\b").test(n),
    consignes: "Résume de façon structurée. Format : une phrase qui dit l'essentiel ; puis les points clés en liste (5 au plus, un fait par point) ; puis, si utile, « À retenir » ou « Ce qu'il faut faire ». Respecte le nombre de points ou la longueur demandés. Garde les chiffres, noms et dates exacts ; n'ajoute rien qui n'est pas dans la source. Exemple de première phrase : « Le télétravail fait gagner du temps mais isole. »" },
  { id: "planning", nom: "Planning", metiers: ["pro"], artefact: "document", test: (n) => /\b(?:planning|retroplanning|emploi du temps|programme de la semaine|plan d action|plan de (?:revision|travail|la semaine|projet|bataille)|organiser? (?:ma|mon|la|le|mes|une|un|mes) (?:semaine|journee|mois|week end|revisions?|planning|emploi du temps|demenagement|voyage|vacances|examens?|projet|agenda))\b/.test(n) && !/\b(?:ajoute|ajouter|mets|mettre|note|noter)\b[^.?!]{0,30}\b(?:agenda|calendrier)\b/.test(n),
    consignes: "Construis un planning concret et réaliste. Format : un tableau Markdown | Jour / Date | Tâches | Durée | Astuce | ou une liste par jour ; les tâches dans l'ordre logique (ce qui bloque d'abord), avec des durées réalistes et une marge ; puis « Points de vigilance » en 2-3 puces. Utilise les vraies dates à partir d'aujourd'hui quand c'est utile. Exemple de ligne : | Lundi | Trier les placards de la cuisine | 2 h | Un carton par pièce |." },
  { id: "tableau", nom: "Tableau de données", metiers: ["analyste"], artefact: "tableau", test: (n, o) => DEMANDE("\\b(?:tableau|tableur|comparatif|grille)\\b")(n, o),
    consignes: "Présente les données dans un tableau Markdown propre. Format : en-têtes clairs avec les unités, une ligne par élément, des valeurs alignées et cohérentes, une ligne de total ou de moyenne si utile (calculs vérifiés). Sous le tableau, 2 à 3 phrases : ce qu'il faut en retenir. Si des valeurs sont inconnues, écris « à compléter » plutôt que d'inventer. Exemple d'en-têtes : | Poste | Budget (€) | Dépensé (€) | Reste (€) |." },
  { id: "recette", nom: "Recette", metiers: ["cuisine"], artefact: null, test: (n) => /\b(?:recette|que cuisiner|quoi cuisiner|que faire a manger|idee de (?:plat|repas|dessert)|avec ce que j ai|dans mon frigo|dans le frigo)\b/.test(n),
    consignes: "Propose une recette réalisable avec ce que la personne a. Format : nom du plat ; temps (préparation, cuisson) et nombre de personnes ; « Ingrédients » avec quantités ; « Étapes » numérotées et courtes ; une astuce ou une variante ; si un ingrédient manque, une solution de remplacement. Précise les températures et les durées. Exemple d'étape : « 2. Faites revenir les courgettes 5 min à feu vif »." },
  { id: "traduction", nom: "Traduction fidèle", metiers: ["traducteur"], artefact: null, test: (n) => /^(?:traduis|traduire|traduit|traduction|translate)\b|\b(?:peux tu|pourrais tu|tu peux|aide moi a) tradui|\btradui(?:s|re|t) (?:ce|cette|ces|le|la|les|mon|ma|mes|en)\b/.test(n),
    consignes: "Traduis fidèlement et naturellement, dans le registre du texte d'origine (formel, familier). Donne d'abord la traduction seule ; puis, seulement si c'est utile, une courte note sur un mot ou une expression difficile. Garde la mise en forme (listes, titres), les noms propres et les chiffres. Format : la traduction, puis une note facultative. Exemple : « I'm late for my class. »" },
  { id: "correction", nom: "Correction de texte", metiers: ["redacteur"], artefact: null, test: (n) => /^(?:corrige|corriger|relis|relire)\b|\b(?:peux tu|pourrais tu|tu peux) (?:corriger|relire)\b|\bcorrige (?:ce|cette|mon|ma|mes|le|la|les)\b|\bcorrige les fautes\b/.test(n) && !/\b(?:code|bug|erreur de compilation)\b/.test(n),
    consignes: "Corrige le texte (orthographe, grammaire, accords, ponctuation, typographie française) sans changer le style ni le sens. Format : le texte corrigé en entier d'abord ; puis la liste des corrections importantes (« avant → après » avec la règle en quelques mots). Si le texte est déjà correct, dis-le simplement. Exemple : « les enfant joue → les enfants jouent (accord du nom et du verbe au pluriel) »." },
  { id: "explication", nom: "Explication pas à pas", metiers: ["prof"], artefact: null, test: (n) => /^(?:explique|expliques|expliquez|explique moi)\b|\b(?:peux tu|pourrais tu|tu peux) m expliquer\b|\bpas a pas\b|\bje (?:ne )?comprends pas\b/.test(n),
    consignes: "Explique pas à pas, du plus simple au plus précis. Format : l'idée principale en une phrase simple ; puis les étapes ou les notions numérotées, chacune avec un exemple concret de la vie courante ; puis un résumé en 2 lignes ; termine par une question courte pour vérifier la compréhension. Adapte le niveau à la personne. Exemple d'étape : « 1. La plante capte la lumière, comme un panneau solaire »." },
  { id: "code", nom: "Code complet commenté", metiers: ["dev"], artefact: "code", test: (n) => AVEC_VERBE("\\b(?:code|fonction|script|programme|algorithme|requete sql|composant|classe|api|page web|site web)\\b").test(n) || /\b(?:en|du|un) (?:python|javascript|typescript|java|php|sql|html|css|c\+\+|rust|go|bash)\b/.test(n) && /\b(?:ecris|code|cree|fais|genere|developpe|programme)\b/.test(n),
    consignes: "Donne un code complet, correct et prêt à l'emploi. Format : une phrase sur ce que fait le code ; le code entier dans un bloc avec le langage indiqué, commenté aux endroits utiles, avec les imports nécessaires ; puis « Utilisation » (comment l'exécuter, un exemple d'entrée et de sortie) ; puis les cas limites gérés. Pas de pseudo-code, pas de « … » dans le code. Exemple de phrase d'introduction : « Cette fonction renvoie la chaîne à l'envers. »" },
  { id: "description_image", nom: "Description d'image", metiers: ["da"], artefact: null, test: (n, o) => !!o.image && /\b(?:decris|decrire|description|que vois tu|qu y a t il|qu est ce qu il y a|analyse)\b/.test(n),
    consignes: "Décris l'image avec précision : d'abord le sujet principal en une phrase, puis la composition (premier plan, arrière-plan), les couleurs et la lumière, le style, les textes visibles (recopiés exactement), et ce qui est remarquable. Ne devine pas ce qui n'est pas visible ; dis-le si un détail est incertain. Format : un paragraphe par partie. Exemple de début : « Un chat roux dort sur un rebord de fenêtre ensoleillé. »" },
];
export const skillParId = (id) => SKILLS.find((s) => s.id === id) || null;

/** Réglages de l'équipe (mode expert) : { metiers: { id: false }, skills: { id: false } } — absent = actif. */
export const metierActif = (id, r = {}) => !(r && r.metiers && r.metiers[id] === false);
export const skillActif = (id, r = {}) => !(r && r.skills && r.skills[id] === false);

// 3.9.5 — Relance qui prolonge le MÊME travail (« en anglais », « plus court », « refais », « adapte »…) :
// l'outil et le métier déjà actifs sont gardés, même si le message est court. Jamais sur une simple politesse.
const POLITESSE = /^(?:merci|ok|d accord|super|parfait|genial|nickel|top|cool|tres bien|c est (?:bon|parfait|super|clair)|ca marche|oui|non|au revoir|bonne (?:journee|soiree)|a plus|bonjour|bonsoir|salut|coucou)\b/;
const SUITE =
  /^(?:(?:et |alors )?en (?:anglais|espagnol|allemand|italien|portugais|francais|version \w+)\b|(?:et |un peu )?(?:plus|moins) (?:court|long|detaille|simple|clair|formel|precis|concis|serieux|poli)\b|refais|refaire|recommence|(?:une )?autre version|adapte|reformule|reecris|autrement|differemment|change (?:le|la|ca|moi|juste|plutot)|modifie|ajoute(?:s|r|z)? (?:y |lui |aussi |encore )|rallonge|raccourci|resume (?:le|ca)|continue)\b/;
const estSuite = (n) => n.split(" ").length <= 14 && SUITE.test(n);

/**
 * Choix automatique de l'équipe pour une demande.
 * o = { assistant (assistant choisi par l'utilisateur, ou null), assistants (liste de tous les assistants), reglages,
 *       image (photo jointe), precedent ({ skillId, metierId, parUtilisateur }) = équipe du tour précédent }
 * -> null (rien de spécial : Onnaïa répond comme d'habitude) ou { skill, metier, parUtilisateur, suite? }
 */
export function choisirEquipe(texte, o = {}) {
  const t = String(texte || "").trim();
  if (!t || t.length > 4000) return null;
  const petite = estPetitePhrase(t);
  const n = normTxt(t).replace(/[^a-z0-9+ ]+/g, " ").replace(/\s+/g, " ").trim();
  const r = o.reglages || {}, tous = o.assistants || [];
  const q = { ...o, question: /\?\s*$/.test(t) };
  const asChoisi = o.assistant && o.assistant.id && o.assistant.id !== "general" ? o.assistant : null;
  // 1) La demande elle-même désigne un outil (jamais pour une petite phrase).
  if (!petite)
    for (const s of SKILLS) {
      if (!skillActif(s.id, r)) continue;                                  // outil désactivé : jamais choisi
      let ok = false; try { ok = !!s.test(n, q); } catch { ok = false; }
      if (!ok) continue;
      if (asChoisi) return { skill: s, metier: asChoisi, parUtilisateur: true }; // l'assistant choisi reste prioritaire
      const mid = s.metiers.find((id) => metierActif(id, r)); if (!mid) continue; // aucun métier actif ne sait s'en servir
      const metier = tous.find((a) => a.id === mid) || null; if (!metier) continue;
      return { skill: s, metier, parUtilisateur: false };
    }
  // 2) Suite de conversation : prolonger l'outil et le métier déjà actifs (relance « en anglais », « plus court »…).
  const p = o.precedent;
  if (p && p.skillId && !POLITESSE.test(n) && estSuite(n)) {
    const skill = skillParId(p.skillId);
    if (skill && skillActif(skill.id, r)) {
      let metier = asChoisi || tous.find((a) => a.id === p.metierId) || null;
      if (!metier) { const mid = skill.metiers.find((id) => metierActif(id, r)); metier = mid ? tous.find((a) => a.id === mid) || null : null; }
      if (metier && (asChoisi || p.parUtilisateur || metierActif(metier.id, r)))
        return { skill, metier, parUtilisateur: !!asChoisi || !!p.parUtilisateur, suite: true };
    }
  }
  return null;
}
/** Consignes envoyées à l'IA pour ce skill (seulement quand il est choisi). */
export const consigneSkill = (s) => (s ? "Outil « " + s.nom + " » (méthode à suivre pour cette demande) : " + s.consignes : "");
