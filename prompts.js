// ONNAÏA — bibliothèque de prompts : des débuts de demande éprouvés, classés par catégorie. Toucher un prompt le place dans
// la zone de saisie (on peut le compléter avant d'envoyer) ; Onnaïa choisit ensuite la meilleure IA pour ce type de demande.
// « : » à la fin = colle ou écris ton contenu après. L'utilisateur peut aussi enregistrer ses propres prompts (sur son appareil).
export const PROMPTS = [
  // Rédaction
  { c: "Rédaction", t: "Réécrire plus clair", p: "Réécris ce texte de façon plus claire et plus courte, sans changer le sens, puis liste tes choix :\n" },
  { c: "Rédaction", t: "Mail professionnel", p: "Rédige un mail professionnel, poli et direct, avec objet, contexte, demande et prochaine étape. Il s'agit de : " },
  { c: "Rédaction", t: "Post LinkedIn", p: "Écris un post LinkedIn engageant avec une accroche, une histoire courte, une leçon et une question finale, sur : " },
  { c: "Rédaction", t: "Histoire courte", p: "Transforme cette idée en histoire courte avec un personnage, un obstacle et une transformation : " },
  { c: "Rédaction", t: "Titres accrocheurs", p: "Propose 10 titres accrocheurs, puis choisis le meilleur et explique pourquoi, pour : " },
  { c: "Rédaction", t: "Newsletter", p: "Écris une newsletter avec une accroche, 3 sections utiles, un appel à l'action et un objet de 40 caractères maximum, sur : " },
  { c: "Rédaction", t: "Lettre de motivation", p: "Rédige une lettre de motivation sincère et concrète (sans formules creuses) pour ce poste : " },
  // Études
  { c: "Études", t: "Fiche de révision", p: "Transforme ce cours en fiche de révision : définitions, exemples, erreurs fréquentes et 5 questions pour vérifier :\n" },
  { c: "Études", t: "Expliquer simplement", p: "Explique-moi ce concept comme si j'avais 12 ans, avec une image mentale et un exemple concret : " },
  { c: "Études", t: "Quiz de révision", p: "Crée une mini-appli de quiz de 10 questions, de facile à difficile, avec l'explication de chaque réponse, sur : " },
  { c: "Études", t: "Plan de dissertation", p: "Propose un plan de dissertation en 3 parties, avec problématique, arguments et exemples, sur le sujet : " },
  { c: "Études", t: "Mémoriser un chapitre", p: "Aide-moi à mémoriser ce chapitre : 3 images mentales, 3 associations et un mini-quiz :\n" },
  // Code
  { c: "Code", t: "Expliquer un code", p: "Explique ce code ligne par ligne, puis propose une version plus simple et un test :\n" },
  { c: "Code", t: "Corriger un bug", p: "Voici mon erreur et mon code. Trouve la cause exacte, corrige le code, puis explique comment éviter ce bug :\n" },
  { c: "Code", t: "Revue de code", p: "Fais une revue de ce code : sécurité, lisibilité, performance. Propose 5 améliorations, par ordre de priorité :\n" },
  { c: "Code", t: "Refactoriser", p: "Refactorise ce code sans changer son comportement. Explique chaque changement et ce qu'il apporte :\n" },
  { c: "Code", t: "Tester une API", p: "Écris un plan de test pour cette API : cas normaux, erreurs, limites, puis 3 exemples de requêtes :\n" },
  { c: "Code", t: "Créer un mini-jeu", p: "Crée une mini-appli de jeu jouable au doigt et au clavier, avec score, niveaux et écran de fin : " },
  { c: "Code", t: "Page web complète", p: "Crée une mini-appli de page de présentation : accroche, bénéfices, preuves, prix et appel à l'action, pour : " },
  // Travail
  { c: "Travail", t: "Idées d'entreprise", p: "Propose 5 idées d'entreprise réalisables avec moins de 500 €, avec le client visé, l'offre et le premier pas, dans le domaine : " },
  { c: "Travail", t: "Pitch de 30 secondes", p: "Écris un pitch clair de 30 secondes (problème, solution, appel à l'action) pour : " },
  { c: "Travail", t: "Plan d'action sur 7 jours", p: "Transforme cet objectif en plan d'action sur 7 jours, avec une tâche principale par jour : " },
  { c: "Travail", t: "Analyse de concurrents", p: "Compare 3 concurrents (offre, prix, forces, faiblesses), puis propose un angle pour se démarquer, pour : " },
  { c: "Travail", t: "Grille de prix", p: "Propose 3 niveaux de prix avec ce qui est inclus et pourquoi on choisirait chacun, puis recommande-en un, pour : " },
  { c: "Travail", t: "Compte rendu de réunion", p: "Transforme ces notes en compte rendu clair : décisions, actions (qui, quoi, quand) et points en suspens :\n" },
  // Marketing
  { c: "Marketing", t: "Description de produit", p: "Écris une description de produit convaincante : bénéfice principal, 3 preuves, objection levée, appel à l'action, pour : " },
  { c: "Marketing", t: "Calendrier de contenu", p: "Crée un calendrier de contenu sur 7 jours (format, sujet, accroche, objectif) pour : " },
  { c: "Marketing", t: "Portrait du client idéal", p: "Décris le client idéal : âge, situation, frustrations, objectifs, objections et où le toucher, pour : " },
  { c: "Marketing", t: "Script vidéo de 60 s", p: "Écris un script vidéo de 60 secondes : accroche en 3 secondes, démonstration, preuve, appel à l'action, sur : " },
  // Vie quotidienne
  { c: "Vie quotidienne", t: "Organiser ma journée", p: "Organise ma journée en 3 priorités, avec des créneaux, des pauses et une tâche à déléguer ou supprimer. Voici ce que j'ai à faire : " },
  { c: "Vie quotidienne", t: "Menu de la semaine", p: "Propose un menu simple et équilibré pour 7 jours, avec la liste de courses regroupée par rayon. Contraintes : " },
  { c: "Vie quotidienne", t: "Préparer un voyage", p: "Prépare ce voyage : budget, itinéraire jour par jour, bagages et 3 astuces locales. Destination et dates : " },
  { c: "Vie quotidienne", t: "Décision difficile", p: "Aide-moi à décider : liste les options, leurs avantages, inconvénients et risques, puis recommande-en une. Ma situation : " },
  { c: "Vie quotidienne", t: "Routine du matin", p: "Crée une routine du matin réaliste de 30 minutes, pour avoir de l'énergie, de la concentration et un moment calme. Je me lève à " },
  // Créativité
  { c: "Créativité", t: "Noms de marque", p: "Propose 20 noms de marque courts et faciles à retenir, puis choisis-en 3 en expliquant pourquoi, pour : " },
  { c: "Créativité", t: "Idées de contenu", p: "Propose 10 idées de contenu originales, avec le format, l'accroche et pourquoi elles peuvent plaire, sur : " },
  { c: "Créativité", t: "Créer une image", p: "Génère une image de " },
  // Santé
  { c: "Santé", t: "Séance douce", p: "Propose une séance douce de 20 minutes : échauffement, mouvements, respiration et récupération (sans diagnostic). Mon niveau : " },
  { c: "Santé", t: "Comprendre un résultat", p: "Explique en mots simples ce que signifie ce résultat, puis liste les questions à poser à un professionnel de santé :\n" },
  // Langues
  { c: "Langues", t: "Conversation en anglais", p: "Let's talk in English. After each of my answers, correct my mistakes and suggest a more natural sentence. Let's start with this topic: " },
  { c: "Langues", t: "Traduction nuancée", p: "Traduis ce texte en gardant le ton, puis propose une version plus formelle et une plus familière :\n" },
];
export const CATEGORIES = [...new Set(PROMPTS.map((x) => x.c))];
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Recherche (sans accents) dans les titres, catégories et textes. */
export function chercherPrompts(q, liste = PROMPTS) { const n = norm(q).trim(); if (!n) return liste; const mots = n.split(/\s+/); return liste.filter((x) => { const h = norm(x.c + " " + x.t + " " + x.p); return mots.every((m) => h.includes(m)); }); }
