# ONNAÏA 3.9.3

Relais : `worker.js` **version 22 — à redéployer** sous le nom `onnaia-relais` (aucun nouveau secret).

- **Nouveau nom (3.9.3)** : NEXUS AI devient **Onnaïa**. Adresse de l'appli : `https://onnaia.github.io/ONNAIA/` ; relais : `https://onnaia-relais.onnaia.workers.dev/`.
- **Quotas plus justes (3.9.3, relais v22)** : une demande refusée ne compte plus ; tant que les comptes sont fermés, les invités ont le quota des comptes ; la recherche approfondie et les missions comptent comme le mode Approfondi (4), Comparer 3 et la Battle 2, le compte rendu de réunion 1 (tout est réglable dans /admin → Quotas → « Ce que coûte chaque fonction ») ; les petites tâches internes (choix de l'IA, mots de recherche, traduction) ne sont plus retirées des messages, mais restent plafonnées.
- **Minutes de transcription (3.9.3, relais v22)** : dictée par le relais, fichiers audio et réunions : 60 minutes par jour pour les comptes, 0 pour les invités, et une réserve commune de 8 h par jour (jauge dans /admin).
- **Modèles en panne (relais v22)** : un modèle qui échoue sans arrêt (5 échecs sans aucune réussite dans la journée) est mis de côté jusqu'au lendemain ; ses dernières erreurs apparaissent dans /admin et dans le rapport. Les modèles à licence non commerciale (Flux 2 dev, Flux 2 Klein 9B) ou interdits en Europe (Llama multimodal) sont refusés d'office ; les filtres (Llama Guard…) ne servent jamais à répondre. Les plafonds par adresse IP ne s'appliquent plus qu'aux invités.
- **Retouche photo (3.9.3)** : par Flux 2 Klein (Cloudflare) : la photo est vraiment modifiée, en gardant ses proportions.

- **Tous les modèles, partout (3.9.2)** : avec Puter ou ta propre clé, Onnaïa garde TOUS les modèles de conversation du fournisseur (liste lue gratuitement, avec les prix quand ils sont donnés), relue une fois par mois. Plus d'« examen » qui consommait ta clé : le niveau de départ est estimé, puis corrigé par les vraies réponses.
- **Choix équilibré (3.9.2)** : pour chaque demande, Onnaïa prend le modèle qui a le niveau demandé avec le meilleur compromis entre qualité, prix et vitesse (ni le plus cher, ni le moins cher qui répond mal, ni le plus lent). Le raisonnement long des modèles n'est utilisé qu'en mode Approfondi.
- **Puter mis en avant (3.9.2)** : juste après la création du compte, Onnaïa propose (sans obligation) de connecter Puter, gratuit, pour avoir beaucoup plus de messages. La limite du jour propose aussi Puter. La réserve Puter du mois est affichée dans Réglages → Connexions IA.
- **Tous les modèles légaux utilisés (relais v21)** : chaque jour, le relais repère tous les modèles de Groq, Cloudflare et OpenRouter (gratuits) qu'il n'utilise pas encore et les range par fonction (conversation, transcription, images, retouche, description d'image). Ils servent en relais des modèles habituels : même qualité d'abord, plus de réserve ensuite (chez Groq, chaque modèle a sa propre limite). Seules les préversions et bêta sont écartées (interdites en production). Cloudflare et OpenRouter : ajoutés tout seuls. Groq : son API ne dit pas si un modèle est autorisé en production, donc ses nouveaux modèles attendent ton accord dans /admin → « Modèles repérés ».
- **Documents mieux compris (3.9.2, relais v21)** : pour les documents d'un assistant, un petit modèle de tri remet les passages dans le bon ordre selon le sens de la question (pas seulement ses mots). Coût très faible ; plafonné à 300 tris par jour (variable facultative RECLASSER_PAR_JOUR du relais) et coupé tout seul quand la réserve Cloudflare est atteinte : la recherche par mots reprend alors, comme avant.
- **Quotas de la bêta (3.9.2, relais v21)** : remplis d'avance et modifiables dans /admin → « Comptes, places et quotas ». Par jour : invités 5 messages et 1 image (pas de vidéo ni de musique) ; comptes 30 messages, 3 images, 1 vidéo, 2 musiques. Case vide = sans limite, 0 = pas autorisé. Le mode Approfondi compte pour 4 messages (sauf avec Puter). Puter et les clés perso ne sont jamais comptés.
- **Réserves du mois réparties par jour (relais v21)** : le crédit Modal du mois (vidéos, musiques ; 30 $ par défaut) et les recherches web du mois (1 000) sont divisés par 30 : une part chaque jour, jamais de réserve vidée avant la fin du mois. Le coût d'une vidéo ou d'une musique est mesuré à sa vraie durée de calcul (prix de la minute réglable). Part du jour atteinte : vidéos et musiques refusées jusqu'au lendemain ; recherche web limitée à Wikipédia et DuckDuckGo. /admin affiche l'usage du jour et le nombre de comptes avec Puter.
- **Curseur (3.9.2)** : sur iPhone, le curseur ne reste plus dessiné dans une bulle quand la barre bouge avec le clavier ou après l'envoi.
- **Accueil (3.9.1)** : l'avatar et la salutation au milieu, les 4 suggestions en bas juste au-dessus de la barre (elles descendent quand Puter est connecté, et s'effacent pendant la saisie sur téléphone). « + », champ et envoi à la même hauteur. Clair/sombre seulement dans Réglages → Apparence ; plus de « Prêt » sous le titre (la ligne n'apparaît que hors ligne ou en mode Local).
- **Limite du jour atteinte (3.9.1)** : au lieu de s'arrêter, Onnaïa passe toute seule en mode Local (sans IA) et le dit dans sa réponse. Le mode IA revient tout seul le lendemain, ou dès qu'un compte est ouvert ou que Puter est connecté. Un mode Local choisi à la main n'est jamais coupé.
- **Vidéo avec son (3.9.1)** : les vidéos créées par Onnaïa arrivent avec leur bande son (voix, bruitages, ambiance, paroles en français si demandé), par LTX-2.5 de Lightricks, à la place de Wan (plus cher, sans son). Un seul niveau ; jusqu'à 60 s (plans de 10 s enchaînés depuis la dernière image) ; photo animée avec du son ; option « Son » dans les réglages avancés du Studio, ou « sans son » dans la phrase. Volume du son mis à niveau automatiquement.
- **Ajouter le son (3.9.1)** : joindre une vidéo (20 s, 20 Mo au plus) et écrire « ajoute le bruit de la pluie » : même image, nouvelle bande son. Aussi depuis une vidéo de Mes créations.
- **Monter mes vidéos (3.9.1)** : dans Mes créations, toucher les vidéos dans l'ordre puis « Monter » : un seul film avec fondu image et son (5 min et 150 Mo au plus pour la bêta), vidéos d'origine gardées. Relais v20 nécessaire (dépôt des vidéos par morceaux de 8 Mo).
- **Corrections de la grande simulation (3.9.1)** : « anime cette photo » crée bien une vidéo ; « comment envoyer un mail ? » explique au lieu d'ouvrir la messagerie ; une chanson avec paroles part bien en musique ; devoirs et dissertations faits vraiment ; nombre ou longueur demandés respectés ; l'heure comprise avec « et maintenant ? » ; note claire quand une vidéo demandée dépasse 60 s ; « Yeah » et bruits de micro ignorés par la dictée ; Groq passe avant les modèles moyens de Cloudflare pour les tâches rapides (réserve gratuite mieux répartie).
- **Lucid Origin au choix (relais v20)** : les images passent par Flux (30 fois moins cher). Lucid Origin, plus beau mais coûteux, ne sert que si `LUCID_PAR_JOUR` est posé sur le relais (nombre d'images Lucid par jour, 0 ou absent = jamais).
- **Lecture des photos (3.9.1)** : Gemma 4 décrit les images en premier (juste et bien moins cher sur la réserve partagée) ; Qwen, plus détaillé, prend le relais s'il échoue. Relais v20 : même ordre quand Moondream répond vide.
- **Plus simple par défaut** : un seul interrupteur « Mode expert » (Réglages → Apparence) fait réapparaître les modes, le choix des modèles, Rapide/Qualité et les options du Studio.
- **Barre d'écriture** : « + | Message… micro | envoi ». Le menu « + » regroupe nouvelle conversation, photo ou fichier, assistant et mode Local.
- **Créations dans la réponse** : aperçu directement dans le chat ; un appui l'ouvre en grand (télécharger, copier, versions, exécuter) avec « Retour ». Plus de panneau latéral qui s'ouvre tout seul.
- **Créations protégées** : Onnaïa n'efface plus jamais rien toute seule ; stockage protégé demandé au navigateur ; message clair quand l'espace est presque plein ; « Mes créations » avec un bouton « Trier ».
- **Modèles** : liste vérifiée, mise à jour une fois par mois ; un nouveau modèle gratuit d'OpenRouter est ajouté et utilisé tout seul ; un modèle en panne n'est mis de côté que quelques minutes.
- **Réglages** : « Mon équipe » et « Personnalisation » rangés dans « Avancé ».
- **Comptes et bêta** (actifs dès que `MAIL_URL` et `MAIL_SECRET` sont posés sur le relais) :
  - connexion sans mot de passe (code à 6 chiffres par mail, envoyé par un script Google Apps Script) ;
  - écran « Créer mon compte / Continuer en invité » ; « Mon compte » dans les Réglages (déconnexion, suppression) ;
  - places limitées avec liste d'attente automatique, rappel après 30 jours sans activité, place libérée 3 jours plus tard ;
  - deux quotas séparés (invités / comptes), réglables dans /admin, 0 = illimité (valeur de départ) ; Puter et clés perso hors quota ;
  - compte de l'éditeur (`ADMIN_EMAIL`) illimité, sans place prise.

---

# ONNAÏA 3.0

L'application complète d'Onnaïa (toutes les fonctions de la 2.7), avec le nouveau moteur :

- **Mode IA / Local** : interrupteur à gauche de la zone de texte.
  - En mode IA, les fonctions de l'appareil ne répondent plus et ne glissent plus rien dans les demandes : elles ne faussent jamais les IA.
  - Seules exceptions : les données en ligne vérifiées (météo Open-Meteo, taux du jour), comme une recherche web, et le minuteur demandé quand aucune IA ne répond.
  - En mode Local, Onnaïa répond seule, sans IA.
- **Registre des modèles** (`noyau.js`) :
  - chaque modèle, d'où qu'il vienne, est rangé par fonction (conversation, vision, images, transcription, voix, embeddings, tri) sous un nom unique ;
  - ses mesures anonymes sont partagées par le relais (action `registre`) et servent au classement.
- **Clés personnelles** : tous les modèles de conversation utilisables sont gardés, plus seulement 6.
  - Ceux qui sont examinés sont mesurés ; les autres sont classés par niveau.
  - Les payants non examinés sont exclus.
- **Markdown local** : tout ce qui part vers les IA est converti en Markdown propre sur l'appareil. Le code n'est jamais modifié.
- **Recherche web** :
  - requêtes reformulées par une IA, résultats fusionnés ;
  - les 3 meilleures pages sont lues en entier, et seuls leurs passages utiles sont envoyés.
- **Longues réponses** (mini-applis) : les IA qui écrivent le plus vite passent d'abord (débit mesuré).
- **Droits** (`droits.js`) : le seul endroit qui décide ce que chaque offre permet. Aujourd'hui, l'offre est « Fondateur » et tout est ouvert.
  - Gratuit : IA partagées, quotas limités, publicité, pas de clé perso.
  - Pro : sans publicité, quotas plus élevés, clé perso.
  - Ultra : en plus, une clé payante fournie par le service et la priorité des requêtes.
  - Les quotas affichés sur l'appareil ne sont qu'indicatifs : la vraie limite devra être vérifiée par le relais.

Relais : `worker.js` version 16.

---

# ONNAÏA v2.7

> **© 2026 — Tous droits réservés.** ONNAÏA est un logiciel propriétaire : toute copie, modification, réutilisation ou redistribution, même partielle, est interdite sans l'accord écrit de l'auteur. Voir le fichier [`LICENSE`](LICENSE).

Assistant IA en français. App web 100 % statique (HTML / JS, ES Modules), hébergeable sur GitHub Pages
(`https://onnaia.github.io/ONNAIA/`) + un Worker Cloudflare (relais).

> **Plan du code (3.7.1)** : voir [`ARCHITECTURE.md`](ARCHITECTURE.md). Le code est rangé en nombreux petits fichiers `.js` / `.mjs` à la racine : **tous** les fichiers `.js` et `.mjs` de la racine (hors `worker.js`) doivent être mis sur GitHub Pages avec `index.html`.

> **3.7.2** (corrections du journal) : bouton **Supprimer** (avec confirmation) dans le panneau et dans « Mes créations » ; plus de panneau ni de version pour une simple question de précision ; outils (CV, tableau, planning…) choisis même sans verbe (« cv de boulanger ») ; tableaux pro ; images « réalistes » vraiment photographiques, retouche de l'image précédente sans perdre le sujet (conversation et studio), recréation honnête quand la retouche directe n'est pas possible en gratuit ; « Donne-le-moi en PDF » jamais classé « image » ; mini-applis corrigées jusqu'à 3 fois avant affichage ; consigne d'honnêteté ; clause CGU sur les personnes réelles et personnages protégés. Nouveau fichier : `style-image.js`. Tests : `tests/correctifs372.test.mjs` (50), `tests/correctifs372.cjs` (12).

## Fichiers à mettre à la racine du dépôt GitHub
`index.html`, `app.js`, `config.js`, `journal.js`, `stockage.js`, `medias.js`, `assistants.js`, `icones.js`, `actions.js`, `miniapps.js`, `transfert.js`, `fautes.js`, `execution.js`, `document.js`, `prompts.js`, `routeur-sens.js`, `routage-exemples.js`, `vocal.js`, `compression.js`, `legal.js`, `guide.js`, `onnaia-corps.mjs`, `onnaia-tools.js`,
`manifest.json`, `sw.js`, `LICENSE`, `logo.webp`, `avatar.webp`, `logo.png`, `avatar.png`, `icon-180.png`, `icon-192.png`, `icon-512.png`.
(`worker.js` va dans Cloudflare, pas dans GitHub. `README.md`, `.gitignore` et le dossier `tests/` sont facultatifs : ils ne sont pas utilisés par l'application.)
À supprimer s'ils existent encore : `comptes.js`, `vision.js`, `nexus-brain.js`.

## Mise en ligne
1. Mets les fichiers dans ton dépôt, puis Settings → Pages → branche `main`, dossier `/ (root)`.
2. Cloudflare → ton Worker → Edit code → colle `worker.js` → Deploy. **Worker version 14 (v2.7 : à redéployer — embeddings bge-m3 pour le routeur par le sens, flux transmis tel quel, recherche web récente ; l'appli fonctionne aussi avec un Worker plus ancien, le routeur utilise alors l'arbitre seul)** (transcription audio, retouche photo par IA, en plus du streaming, du catalogue vérifié et des statistiques) (réponses diffusées mot à mot, catalogue des modèles vérifié auprès des fournisseurs, statistiques des IA, modèles non conformes retirés). Avec un ancien Worker, l'application fonctionne toujours, avec moins de fonctions.
3. Worker → Settings → **Variables and Secrets** (type *Secret*) — déjà en place chez toi, mêmes noms :
   - `ACCOUNT_ID`, `API_TOKEN` : Workers AI.
   - `GROQ_API_KEY`, `OPENROUTER_API_KEY` : sans elles, le fournisseur est simplement ignoré.
   - `TAVILY_API_KEY` (ou `BRAVE_API_KEY`) : vraie recherche web. Sans clé, Onnaïa se limite à Wikipédia / DuckDuckGo.
   - `ADMIN_TOKEN` : mot de passe de la page `/admin`.
   - (facultatif) `STATS_SALT` : texte au choix qui sert de « sel » pour l'audience anonyme (sinon `ADMIN_TOKEN` est utilisé).
4. **Base D1** (fortement recommandée) : Worker → Settings → Bindings → *Add* → **D1 database** → nom de variable **`DB`**. Les 6 tables (journal, retours, audience, compteurs, limites, ia_stats) se créent toutes seules.
5. Le Worker n'accepte que l'application Onnaïa (origine `https://onnaia.github.io`). Pour autoriser un autre site (tests), ajoute la variable texte `ALLOWED_ORIGINS` (ex. `http://localhost:8000`).
   **Aucun quota** : ni l'application ni le Worker ne limitent le nombre de questions, d'images ou de recherches. Seul un garde-fou anti-robot refuse plus de 120 demandes par minute depuis une même adresse (un humain n'y arrive jamais).
   ⚠️ Le contrôle d'origine ne protège que contre les autres sites web : un script peut imiter l'application et consommer tes crédits partagés. Si cela arrive, ajoute la variable texte **`PLAFONDS_IP` = `on`** : des plafonds quotidiens par adresse IP s'appliquent aussitôt, sans redéployer (600 demandes d'IA, 40 images, 60 analyses d'images, 80 recherches web et 80 lectures de pages par jour, réglables dans `PLAFONDS_IP` en haut de la partie « Plafonds » de `worker.js`). Ils sont enregistrés dans D1 (table `limites`, empreinte quotidienne de l'IP, jamais l'IP en clair, effacée après 48 h).
6. `legal.js` contient déjà l'e-mail de contact (`contact.onnai@gmail.com`). Si tu veux afficher ton nom dans les mentions légales, renseigne `editeur` et `ville` en haut du fichier ; sinon la page indique que le site est édité à titre non professionnel par une personne physique (loi LCEN, art. 6 III-2).
7. Pour mettre à jour plus tard : change le numéro de cache dans `sw.js` (actuellement `onnaia-v2.0`, ex. `onnaia-v2.1`) et `VERSION` dans `config.js`.
8. **OpenRouter** : si, dans les réglages de confidentialité de ton compte (openrouter.ai → Settings → Privacy), tu refuses les fournisseurs qui peuvent entraîner leurs modèles sur les demandes, certains modèles gratuits n'ont plus d'hébergeur compatible et OpenRouter répond « 404 No endpoints found matching your data policy ». Onnaïa le gère seule : le modèle est écarté 24 h (mémorisé sur l'appareil) et le suivant répond ; « Tester mes IA » l'indique. C'est le réglage le plus respectueux de la vie privée, au prix de quelques modèles gratuits en moins. Sans compte crédité d'au moins 10 $, OpenRouter limite les modèles gratuits à 50 demandes par jour pour toute l'application (1 000 avec 10 $ de crédit).

## Page d'administration
`https://onnaia-relais.onnaia.workers.dev/admin` + ton `ADMIN_TOKEN` :
- **IA : réussite et rapidité (7 jours)** : pour chaque modèle, nombre de demandes, taux de réussite, délai moyen avant le début de la réponse (chiffres globaux, sans donnée personnelle, gardés 40 jours).
- **Fréquentation et installations** : personnes différentes, ouvertures, messages, images, installations — aujourd'hui / ce mois-ci / cette année, plus les 30 derniers jours.
- **Télécharger le journal / les avis** : tout est assemblé en UN seul fichier (`.jsonl`). **Supprimer** ne supprime que ce que tu viens de télécharger.
- Durées de conservation (annoncées dans la politique de confidentialité et appliquées automatiquement par le Worker) : rapports du journal 60 jours, remarques 12 mois, empreintes d'audience quotidiennes 120 jours, mensuelles et annuelles 25 mois.
- **Redéploie `worker.js`** après chaque mise à jour de ce dépôt pour que ces purges s'appliquent.

## Fréquentation : comment c'est compté (anonyme)
L'application envoie quelques compteurs (ouverture, nombre de messages / images, système, installation). L'identifiant de l'appareil n'est **jamais stocké** :
le Worker le transforme en une empreinte différente par jour, par mois et par année, donc impossible de suivre quelqu'un d'une période à l'autre.
« Installations » = événement `appinstalled` (Android / Chrome) ou première ouverture depuis l'écran d'accueil (iPhone). L'utilisateur peut refuser
dans Réglages → Confidentialité et données. Elle ne démarre qu'après l'écran d'accueil. L'identifiant est renouvelé tous les 12 mois. Ce n'est pas un nombre de « téléchargements » d'un magasin d'applications : une PWA n'en a pas.

## Comment Onnaïa choisit l'IA
1. IA personnelle de l'utilisateur (sa clé) → 2. crédits de son compte Puter (si connecté et non épuisés) →
3. crédits partagés d'Onnaïa : Groq, Cloudflare, OpenRouter (le moins coûteux qui atteint le niveau requis).
Une question = un seul appel externe réussi ; en cas d'échec, Onnaïa passe en silence à la suivante.
**Panne d'un modèle ≠ panne du fournisseur** : un modèle qui échoue est écarté seul quelques minutes ; si le fournisseur tombe, tous ses modèles sont écartés d'un coup, puis réessayés plus tard.
**Streaming** : la réponse s'affiche mot à mot dès le premier mot. Une IA qui n'a pas commencé à répondre en 15 s, ou qui reste muette 30 s en cours de route, est abandonnée au profit de la suivante. Une réponse très longue coupée par la limite de longueur est gardée, avec l'invitation à écrire « continue ».
**Démarrage** : l'application est utilisable immédiatement ; Puter (s'il est connecté) s'ajoute en arrière-plan dès qu'il est chargé.
**Classement appris** : chaque appareil mesure la fiabilité et la rapidité (temps avant le premier mot) de chaque modèle ; à coût égal, le plus fiable et le plus rapide passe devant. Ces mesures restent sur l'appareil.
**Même IA pendant une conversation** : tant qu'elle convient au niveau demandé, la même IA répond à toute la conversation (réponses cohérentes) ; « Nouvelle conversation » repart de zéro.
**Mémoire** : l'IA reçoit les échanges récents en entier (jusqu'à 12 000 caractères, code compris), un résumé des plus anciens et les faits retenus sur l'utilisateur. Rouvrir une conversation de l'historique lui rend son propre contexte.
**Catalogue vérifié** : le Worker demande à Cloudflare, Groq et OpenRouter (au plus toutes les 6 h) quels modèles existent encore ; un modèle retiré n'est plus appelé. Un fournisseur qui ne répond pas ne retire rien.

## Fonctions locales (gratuites, sans IA)
Calculatrice exacte (priorités, parenthèses, puissances, pourcentages — sans jamais exécuter de code), équations du premier degré, conversions (longueurs, surfaces, vitesses, masses, volumes, températures, durées, octets), **devises** (Frankfurter, taux BCE), **météo** (Open-Meteo), TVA, IMC, prêts et intérêts composés, pourcentages d'évolution et remises, chiffres romains, dates (jours entre deux dates, jour de la semaine, âge, « dans 3 semaines », « avant Noël »), heure dans les grandes villes, dés, tirages au sort, mots de passe, outils de texte, mémoire (« que sais-tu de moi »). Sur 58 questions pratiques courantes, 52 reçoivent une réponse exacte sans IA. Open-Meteo et Frankfurter sont appelés directement depuis l'appareil, sans clé.

## Économie de crédits et de jetons
- Réponses locales d'abord (ci-dessus), puis l'IA **la moins coûteuse** qui atteint le niveau demandé.
- **Cache** : une question générale déjà posée (début de conversation, sans fichier, sans contexte personnel ni actualité) reçoit aussitôt la même réponse, sans appel (300 réponses en mémoire, 120 conservées sur l'appareil, 7 jours). « Redemander à une autre IA » l'ignore.
- **Contexte proportionné** : 4 000 caractères d'historique pour une question simple, 8 000 pour une question normale, 12 000 pour une demande complexe.
- **Consignes compactes** (environ 20 % de jetons en moins à chaque demande) et pièces jointes condensées sur l'appareil (3 500 caractères, 6 000 pour un résumé ou une analyse).
- **Recherche demandée par l'IA** : quand elle ne connaît pas une information récente, l'IA répond seulement « [RECHERCHE: …] » (quelques jetons) ; Onnaïa cherche sur Internet puis obtient la vraie réponse, sourcée. Rien de tout cela n'apparaît à l'écran.

## Conformité des modèles et des fournisseurs (vérifiée le 29 nov. 2026)
Onnaïa étant diffusé gratuitement au grand public en France (Union européenne), seuls des services et modèles dont les conditions le permettent sont utilisés :
- **Retirés** : Llama 4 Scout (la licence Llama 4 n'accorde pas ses droits sur les modèles multimodaux aux personnes et entreprises établies dans l'UE) ; Qwen 3.8 sur Groq (modèle « preview », réservé par Groq à l'évaluation, interdit en production) ; FLUX.2 [klein] 9B (licence non commerciale, remplacé par klein 4B sous Apache 2.0) ; Cohere North Mini Code (conditions de Cohere jugées à risque).
- **Non ajoutés malgré leur offre gratuite** : Google Gemini (l'offre gratuite est interdite pour des utilisateurs de l'UE, du Royaume-Uni et de Suisse), NVIDIA NIM (essai réservé au prototypage), Mistral et Cerebras (plus d'offre gratuite d'API utilisable en production).
- **Obligations respectées** : mention « Built with Llama » (Réglages, Licences et crédits) ; politiques d'utilisation de Llama et de Gemma intégrées aux conditions d'utilisation ; licences des modèles listées.
- **À surveiller** : les conditions de Puter (licence « usage personnel non commercial » dans ses CGU générales, accord développeur à part) : si Onnaïa devient commercial (publicité, abonnement), relis-les ou demande une confirmation écrite à Puter. Si Onnaïa devient commercial, relis aussi les conditions de chaque fournisseur.
Ces vérifications ont été faites de bonne foi à partir des documents publics ; elles ne remplacent pas un avis juridique.

## Images
- **Création** : la demande est traduite en anglais (par l'IA, avec un secours côté Worker), puis → compte Puter → Cloudflare **Flux** (flux-1-schnell, puis flux-2-klein-4b, tous deux sous licence Apache 2.0).
- **Lecture** (photos jointes) : compte Puter → Cloudflare Moondream 3.1 → Cloudflare Qwen 3.8.

## Catalogues de modèles (vérifiés le 28 nov. 2026)
Voir les listes `CATALOGUE_CF`, `CATALOGUE_PUTER`, `CATALOGUE_GROQ`, `CATALOGUE_OR` dans `onnaia-corps.mjs` et les listes blanches en tête de `worker.js` (elles doivent rester identiques).
Les modèles retirés par les fournisseurs et ceux qui ne sont pas conformes (voir « Conformité ») ne figurent pas dans les listes ; les modèles Cloudflare réservés au forfait payant ne sont pas utilisés. Le catalogue vérifié écarte automatiquement un modèle qui disparaît, mais un **nouveau** modèle doit toujours être ajouté à la main (avec sa note par tâche) et sa licence vérifiée.
Ces catalogues bougent vite : relis-les de temps en temps (console.groq.com/docs/models, developers.cloudflare.com/workers-ai/models, openrouter.ai/models?q=free).

## Médias (v1.6)
- **Audio** (mp3, m4a, wav, ogg, opus, aac, flac… jusqu'à 30 min) : décodé et découpé en morceaux de 4 min **sur l'appareil**, puis transcrit par **Whisper** (Cloudflare, licence MIT) ; actions proposées : résumer, décisions et tâches, remettre au propre, afficher la transcription.
- **Dictée** : reconnaissance vocale du navigateur quand elle existe, sinon (iPhone en app installée, Firefox…) enregistrement sur l'appareil puis Whisper.
- **Vidéo** (mp4, mov, webm…) : 6 images clés assemblées en **une mosaïque** (une seule image à analyser = 1 appel au lieu de 6) + transcription de la bande son ; sans IA de vision, réponse à partir de la bande son.
- **Photo** : éditeur sur l'appareil (rotation, miroir, recadrage carré / 4:3 / 16:9 / 9:16, lumière, contraste, couleurs, N&B, taille, enregistrement) ; transformation par IA (« transforme-la en aquarelle ») avec Stable Diffusion v1.5 img2img (Cloudflare, licence CreativeML OpenRAIL-M, règles d'usage reprises dans les CGU), affichée seulement si le catalogue vérifié confirme que le modèle est disponible.
- **Non ajouté** : génération de vidéo et de musique (aucune offre gratuite utilisable légalement pour une app publique) ; voix « naturelle » de Cloudflare (MeloTTS, retiré le 20 nov. 2026) : la lecture à voix haute reste celle de l'appareil.
- **Réflexion approfondie** (🧠, ou « réfléchis bien ») : deux IA de fournisseurs différents rédigent un brouillon en parallèle, une IA forte en fait la synthèse (3 appels, seulement sur demande).

## v2.7 : le routeur comprend le sens (Worker v14 — à redéployer)
- **Routeur par le sens** (`routeur-sens.js`) : chaque message reçoit une décision (sorte d'IA, niveau, recherche Internet, action : minuteur, mail/SMS, agenda, mini-appli, image). Les embeddings multilingues (bge-m3, action `embed` du relais) comparent le message à une banque de 360 phrases classées (`routage-exemples.js`) ; une petite IA rapide (« arbitre ») tranche parmi les 4 catégories les plus proches. Décisions gardées en mémoire, exemples approuvés (👍) appris. Sans relais v14 : arbitre seul ; sans IA : anciennes règles.
- **Mesuré sur 180 phrases jamais vues** : ancien routeur 66 % de bonnes décisions, nouveau 94 % (arbitre seul 97 % mais trois fois plus de jetons : environ 220 jetons par message au lieu de 620).
- Une IA imposée (`/nvidia …`) n'est jamais contournée par l'arbitre.
- Tests : `tests/routeur-sens.test.mjs` (13), relais (69).

## v2.6 : un vrai routeur, qualité d'abord (Worker v13 — à redéployer)
- **Routeur pur** : en mode normal, chaque réponse est rédigée par la meilleure IA disponible. Ce qu'Onnaïa calcule ou obtient elle-même (météo Open-Meteo, taux BCE, calculs exacts, dates, heure) est donné à l'IA comme données vérifiées (`indice`), jamais réponse à sa place. Si aucune IA ne répond, le résultat local est donné quand même. Le mot de passe reste créé sur l'appareil (il ne transite jamais par un serveur).
- **Mode hors ligne** (✦ → Mode hors ligne, automatique sans connexion) : toutes les réponses locales d'avant (calculs, conversions, dates, minuteurs, dés, petites phrases…), sans IA.
- **Qualité d'abord** : réponses jusqu'à 8 192 / 12 288 jetons, plus de raisonnement, contexte de conversation complet ; les 👍/👎 et les votes de comparaison font monter ou descendre une IA pour chaque type de demande (`noterAvis`, `bonusAvis`).
- **Fiabilité** : le relais transmet le flux tel quel (`brut`) — avant, il recalculait tout le texte à chaque mot et dépassait la limite de calcul de Cloudflare sur les longues réponses (mini-applis vides) ; les chiffres envoyés comme nombres par Cloudflare AI ne disparaissent plus ; une demande trop longue pour Groq (8 000 jetons/min) va à une autre IA sans mettre Groq de côté 6 h ; délai exact des quotas lu dans le message (Gemini « 20 par jour » : seul ce modèle attend) ; clés perso : longueur de réponse transmise.
- **Mini-applis** : réparations et modifications par **retouches ciblées** (seules les lignes à changer), version complète seulement si besoin ; vraies erreurs et numéros de ligne même quand Safari les masque (« Script error. »).
- **Interface** : 4 boutons d'accueil (Écrire, Coder, Apprendre, Imaginer) ; « Compris : … » sous un message corrigé, avec « Ce n'est pas ça » (mots plus jamais corrigés) ; questions de clarification avec réponses à toucher (`[CHOIX: …|…]`) ; mode **Simple / Expert** (trace du routage sous chaque réponse) ; fiche « Comment Onnaïa a choisi ».
- **Comparer des IA** (3 IA de fournisseurs différents, côte à côte) et **duel à l'aveugle** (2 IA anonymes, noms révélés après le vote) : le vote apprend au routeur.
- **Bibliothèque de prompts** (`prompts.js`, 41 prompts revus + les prompts de l'utilisateur) et **export d'une conversation** (Markdown, PDF, Word, texte, JSON).
- **Recherche web fiable** : pour une question d'actualité, recherche avant de répondre (année en cours, pages récentes d'abord avec le Worker v13, date de publication), sources numérotées que l'IA cite [1], [2], liens cliquables dans la réponse.
- Tests : `tests/interface.cjs` (33), routeur (45), relais (67), mini-applis (142 + 50 navigateur).

## v2.5 : plus rapide, plusieurs tâches, choix de l'IA, meilleures mini-applis (Worker v12)
- Vitesse : course entre IA (si la première n'a pas commencé après quelques secondes, une 2e démarre en parallèle ; la première qui parle gagne), vitesse apprise de chaque IA, modèles rapides pour les petites tâches.
- Plusieurs tâches en même temps (jusqu'à 4 conversations) ; roue et point « non lu » dans l'historique ; notification quand une réponse est prête ailleurs.
- Forcer une IA : `/nvidia question`, `/groq` (toute la conversation), `/auto`, `/ia`.
- Qualité : réponses plus longues autorisées, raisonnement plus poussé pour les vrais problèmes ; mini-applis plus ambitieuses (jusqu'à 16 000 jetons) avec une 2e passe de finitions testée.
- **L'IA comprend, Onnaïa exécute** : l'IA dispose des outils d'Onnaïa (`[OUTIL: minuteur|mail|sms|agenda|appli|image {…}]`) et de la mémoire (`[SOUVENIR: …]`). Les raccourcis locaux ne servent plus qu'aux phrases sans ambiguïté ; tout le reste est compris par une IA, puis exécuté par les outils exacts de l'appareil. La mémoire par mots-clés est limitée aux demandes explicites et au prénom. Tests : `tests/outils.test.mjs` (10), `tests/outils.cjs` (10).
- **Routeur vérifié avec les vraies IA** (banc réel : pots communs + clés de l'éditeur) : ordre qualité → délai → coût ; vitesses mesurées de chaque IA connues dès le départ ; clés perso devant seulement à qualité et rapidité égales ; 2e IA lancée après 3 à 7 s ; modèle OpenRouter toujours refusé retiré ; « recharge ton solde » renvoyé comme réponse = panne de crédit (jamais affiché) ; compte sans crédit mis de côté 6 h.
- **Examen des fournisseurs perso** : présélection d'après la description du fournisseur (texte, prix, gratuit, communautaire ; une version par famille), puis 3 questions vérifiables chronométrées ; équipe formée avec les modèles qui réussissent ; raison claire si aucun ne réussit ; réexamen automatique des anciens fournisseurs. Tests : `tests/routeur.test.mjs` (27).
- **Qualité des réponses locales** : plus de fausses réponses préremplies (« plan », « checklist », « squelette JSON ») ; recherche Internet d'avance seulement pour l'actualité et les personnes ; plusieurs minuteurs d'une phrase toujours séparés ; mémoire par morceaux de phrase et souvenirs de l'IA vérifiés (1re personne, ancrés dans les mots de l'utilisateur, nouveaux) ; demandes d'action réservées aux IA fortes ; mini-applis : bouton recouvert détecté (`tests/miseenpage.cjs`, 4).
- Corrections du journal : plusieurs minuteurs dans une phrase, pas de souvenir tiré d'un message à rédiger ou d'un état passager, modèles « base » (non conversationnels) écartés.
- Liste des fournisseurs agrandie : OVHcloud, Kilo, Ollama, SambaNova, Cohere, Pollinations, Hugging Face, Anthropic, Perplexity, DeepInfra, Hyperbolic, Scaleway, Moonshot, Nebius, GitHub Models (modèles par défaut quand le fournisseur ne donne pas sa liste). Test : `tests/fournisseurs.cjs` (20).
- Worker v12 : plafond de longueur relevé à 16 384 jetons.
- Tests : `tests/forcer.cjs` (11), `tests/minuteurs.cjs` (4), `tests/taches.cjs`, `tests/course.test.mjs` (15).

## v2.4.2 : on ajoute un fournisseur, pas un modèle (Worker v11)
- **Fournisseurs proposés** (`MODELES_PERSO`) : OpenAI, Google Gemini, Mistral, NVIDIA, DeepSeek, xAI, Together, Cerebras, Fireworks (+ Groq, OpenRouter, Cloudflare, et « Autre » pour toute API compatible OpenAI). Modèle par défaut « * ».
- **Découverte** (`listerModelesPerso`) : à l'ajout, GET `…/models` avec la clé (direct, sinon relais `persomodeles` du Worker si le navigateur est bloqué). La clé est vérifiée du même coup : refusée → message immédiat avec la raison du fournisseur, rien n'est ajouté.
- **Choix automatique** (`choisirModeles`, `niveauModele`) : écarte ce qui n'est pas une IA de conversation (embeddings, rerank, images, audio, modération…), estime le niveau d'après le nom (taille, famille, « mini/lite/nano »…), garde jusqu'à 6 modèles : 3 généraux, 1 code, 1 raisonnement, 1 rapide. Chacun devient une IA perso prioritaire (`niveauxPour` : le spécialiste du code est mieux noté en code). Affichés sous le fournisseur dans les réglages.
- **Vraies raisons d'erreur** (`raisonFournisseur` / `raisonErreurFournisseur`) : formats OpenAI, NVIDIA (`title`/`detail`), Google (`[{error}]`)… au lieu de « Erreur perso ». Clé de l'utilisateur refusée → `kind: "auth"` (et non une panne du relais).
- **YouTube** : 2e méthode de sous-titres (fiche de la vidéo demandée comme l'appli Android/iOS) quand la page web est refusée au relais ; sans sous-titres, Onnaïa le dit elle-même et explique comment coller la transcription (aucune IA sollicitée, rien d'inventé).
- Tests : `tests/fournisseurs.test.mjs` (32), `tests/byok.cjs` (14), Worker 64, `tests/assistants.cjs` (26).

## v2.4.1 : BYOK complet — les clés personnelles marchent avec tous les fournisseurs (Worker v10)
- Problème : beaucoup de fournisseurs (OpenAI…) refusent d'être appelés depuis un navigateur (CORS) ; un `fetch` échoue alors avec `TypeError` (status 0), indistinguable d'une panne réseau, et la clé semblait « inutile ».
- Worker : nouvelle action `perso` (`relayerPerso`) qui relaie l'appel vers n'importe quelle API compatible OpenAI avec la clé de l'utilisateur. **La clé n'existe qu'en mémoire le temps de l'appel : jamais stockée, jamais journalisée, jamais renvoyée à l'app** ; statistique anonyme par hôte seulement. Anti-SSRF (https obligatoire, pas d'IP ni d'hôte interne, port 80/443, endpoint `chat/completions`), plafond IP. Streaming relayé. Capacité `byok`.
- App (`creerTransportPerso`) : **appel direct d'abord** (la clé ne quitte pas l'appareil ; marche pour Groq, OpenRouter, Mistral, Cloudflare). Sur échec réseau en étant en ligne (= CORS probable) et si le relais est en v10, bascule automatique sur le relais ; le fournisseur est mémorisé pour aller droit au relais ensuite.
- « Tester mes IA » : message clair quand un fournisseur bloque le navigateur et que le relais n'est pas à jour.
- Textes (guide, confidentialité) : explication honnête (direct quand possible, relais sans stockage sinon).
- Tests : `tests/byok.cjs` (7, deux cas : relais à jour / pas à jour), Worker +12 (relais, anti-SSRF, clé jamais renvoyée).

## v2.4 : @assistant, documents d'assistants, changement d'appareil, YouTube (Worker v9 à redéployer)
- **@assistant** : « @prof explique… » donne le rôle du prof pour ce message seulement (`trouverMention`, `poignee` dans `assistants.js`). Suggestions en tapant « @ ». Badge sur la réponse. Régénérer garde l'assistant appelé.
- **Documents des assistants** : jusqu'à 5 documents (40 000 caractères chacun, 120 000 au total) par assistant personnel, lus sur l'appareil (PDF, Office, texte). À chaque question, `passagesUtiles` (`compression.js`) choisit les passages pertinents (mots de la question pondérés par leur rareté dans le document) dans 4 000 caractères. Les documents ne voyagent pas dans les liens de partage.
- **Changement d'appareil** (`transfert.js`) : JSON compressé (gzip) puis chiffré AES-GCM 256, clé PBKDF2-SHA-256 (210 000 itérations) tirée d'un code de 12 caractères (≈ 59 bits). Fichier `.onnaia` envoyé par l'utilisateur ; code saisi ou scanné (QR code → `#transfert=` : jamais envoyé au serveur). Fusion sans doublon ni effacement (`fusionner`). Images (IndexedDB) comprises ; clés d'IA personnelles exclues.
- **YouTube** : l'action `page` du Worker reconnaît les liens YouTube (watch, youtu.be, shorts, embed, m.) : titre et chaîne par oEmbed (officiel), sous-titres publics (français d'abord) lus sur la page de la vidéo, description. Sans sous-titres, l'IA est prévenue de ne rien inventer. ⚠️ La lecture des sous-titres n'est pas une API officielle de YouTube : elle peut cesser de fonctionner, et les conditions d'utilisation de YouTube encadrent l'accès automatisé.
- **Fautes de frappe** (`fautes.js`) : correcteur prudent appliqué à la demande avant de choisir l'outil (langage SMS, fautes phonétiques : « mais un minuteur », « c koi la date », « 15 pourcent de 240 », « ecri un mail », « fé moi un quizz »…) ; il ne touche que des mots sans ambiguïté (souvent selon le mot suivant) et jamais un long texte ; le message affiché reste celui de l'utilisateur. Minuteur reconnu quelle que soit la tournure (sauf phrase sur un minuteur existant). L'IA a pour consigne de ne jamais faire semblant de lancer un minuteur ou un rappel. Tests : `tests/fautes.test.mjs` (36) et `tests/fautes.cjs` (35 demandes mal écrites, de bout en bout).
- **Correction** : un fichier joint était toujours coupé à 3 500 caractères par le moteur, même quand l'appareil en avait préparé 6 000 pour un résumé ; la limite passe à 7 500.
- Tests : `tests/transfert.test.mjs` (20), `tests/transfert.cjs` (17, deux appareils), `tests/assistants.cjs` (24 : @, documents, YouTube), `tests/compression.test.mjs` (11), Worker 43.

## v2.3 : partage d'assistants par lien
- Réglages → Personnalisation : bouton de partage sur chaque assistant personnel → lien `…/#assistant=<code>` (partage du téléphone, sinon copie). Le code (JSON base64url : emoji, nom, consignes) est après `#` : jamais envoyé au serveur.
- À l'ouverture du lien (au démarrage, après l'écran d'accueil pour un nouvel utilisateur, ou pendant l'utilisation) : fenêtre « On te partage un assistant » avec le nom et les consignes complètes, puis « Ajouter et l'utiliser » ou « Non merci ». Pas de doublon. Le lien est retiré de la barre d'adresse.
- iPhone (lien ouvert dans Safari au lieu de l'appli installée) : champ « Ajouter un assistant reçu » pour coller le lien.
- Sécurité : longueurs plafonnées (nom 40, consignes 1500), caractères invisibles retirés, tout affiché comme du texte. La visite guidée attend la fermeture de la fenêtre.
- Tests : `tests/partage.test.mjs` (20) et `tests/partage.cjs` (21, deux appareils simulés).

## v2.2 : mini-applis
- « Fais-moi un quiz sur… », « crée un simulateur de… », `/appli`, ✦ → Mini-appli : l'IA (niveau 5, gros modèle) écrit une application complète en un seul fichier HTML, jouée dans la conversation (`miniapps.js`, `genererAppli` dans le moteur).
- **Test automatique avant affichage** : cadre caché de 360 px, chargement, page vide, erreurs JavaScript, clic sur chaque bouton et saisie dans chaque champ, débordement horizontal, bibliothèques ou réseau interdits. Si un problème est trouvé, une seule demande de correction (avec la liste précise des problèmes), puis nouveau test. Badge « Testée ».
- **Isolement** : iframe `sandbox="allow-scripts allow-forms"` (origine opaque : ni cookies, ni stockage, ni accès à Onnaïa) + CSP `default-src 'none'; connect-src 'none'` (aucun accès réseau, aucune ressource externe). Liens, fenêtres et navigation bloqués ; alert/confirm/prompt remplacés.
- **Progression gardée** : `localStorage` simulé dans l'appli, sauvegardé par Onnaïa avec la conversation (150 Ko max par appli).
- Les applis ouvertes ne sont jamais rechargées quand la conversation change (mise à jour « morph » de l'affichage) ; seule la dernière version est active, les anciennes s'ouvrent à la demande.
- Plein écran, Modifier (« ajoute un chronomètre »), Relancer, Télécharger (.html autonome), Voir le code, Réparer (si une erreur apparaît à l'usage). Couleurs du thème d'Onnaïa transmises (variables `--nx-…`), changement clair/sombre en direct.
- Coût : 1 appel par appli (2 si une correction est nécessaire), uniquement sur demande explicite.
- Tests : `tests/miniapps.test.mjs` (137 : reconnaissance des demandes, dont 56 phrases pièges, lecture de la réponse, préparation sécurisée), `tests/miniapps.cjs` (49 vérifications dans un navigateur avec 13 applis réalistes de `tests/fixtures/applis/` : bonnes, boguées, bibliothèque externe, trop large, vide, piégée, malveillante).

## v2.1.1 : documents lus en Markdown
- Word (.docx), OpenDocument (.odt, .odp), PowerPoint (.pptx) et PDF sont convertis **sur l'appareil** en Markdown : titres, listes à puces et numérotées, tableaux, gras, titres des diapositives. L'IA comprend mieux la structure (colonnes d'un devis, sections d'un CV) sans envoyer plus de texte.
- Correction : les titres des documents .odt étaient perdus.
- La réduction des longs documents garde les lignes de tableau et de liste séparées.
- Tests : `tests/documents.cjs` (vrais fichiers, vraies bibliothèques via ONNAIA_LIBS) et `tests/compression.test.mjs`.

## v2.1 : Onnaïa agit pour toi
- **Actions** (`actions.js`) : mail, SMS, rendez-vous (fichier .ics ou Google Agenda), itinéraire (Plans, Google Maps, Waze), appel. L'IA prépare seulement le brouillon en JSON ; l'appli ouvre l'application de l'utilisateur. Rien n'est envoyé automatiquement, aucun accès aux comptes. Itinéraire et appel : sans IA.
- **Missions** : « organise… », « prépare… », `/mission`. Recherches web seulement pour les sujets qui en ont besoin (voyage, sortie, événement…), puis un dossier avec planning, budget et cases à cocher (gardées dans la conversation).
- **Notifications** locales et facultatives (réponse prête, mission, minuteur) quand l'appli est en arrière-plan.
- **Routines** (« chaque matin… ») gardées sur l'appareil, lancées à l'ouverture d'Onnaïa, une fois par jour au plus. Gestion dans Réglages → Personnalisation.
- Coût en quotas : une action = un seul appel d'IA ; une mission = 1 appel pour les recherches + 1 appel pour le dossier. Le Worker ne change pas (v8).

## v2.0 : économie des quotas, automatisations, campagne de tests
- **Économie des quotas gratuits** (`economie()` dans le moteur, Worker 8) : longueur maximale de réponse adaptée à la question (2 048 / 4 096 / 6 144 jetons) et raisonnement caché des modèles gpt-oss réglé au plus juste (« low » pour les demandes courantes, « medium » seulement pour les vrais problèmes). Les gros modèles (gpt-oss-120b) sont réservés aux problèmes à résoudre.
- **Automatisations** : une réponse coupée par la limite de longueur est complétée toute seule (une fois) et recollée ; bouton « Réessayer » sur une réponse en erreur, et nouvel essai automatique quand la connexion revient ; brouillon du message gardé sur l'appareil.
- **Campagne de tests générés** (`tests/campagne.test.mjs`, 1 524 cas par tirage, graine réglable) : calculs aléatoires, pourcentages, conversions, dates, équations, TVA, remises, chiffres romains, fautes de frappe, messages bizarres, compréhension (simple = instantané, riche = IA), suites de conversation, affichage piégé. Passée à 100 % sur 6 tirages (9 144 cas). Elle a trouvé et fait corriger : un **calcul faux** (« C'est combien (34 − 196) + 86,7 / 45,1 ? » ne calculait que le premier morceau), un affichage décimal anglais (« 1.027 »), des formulations non reconnues (« 15 degrés Celsius en Fahrenheit », « Quel jour serons-nous dans 100 jours ? », « Que vaut MDCXIX ? ») et des réponses toutes faites à des questions d'avis (« 18 % de 553, c'est une bonne remise ? », « Le pile ou face est-il 50/50 ? »).
- **Test au hasard de l'interface** (`tests/hasard.cjs`) : des centaines d'actions aléatoires avec un relais qui répond au hasard (pannes, quotas, coupures) ; contrôle à chaque pas : aucune erreur, aucun décalage d'écran, jamais bloqué.

## v1.9 : compréhension et intelligence
- **Garde-fou de sens** (`demandeComplexe`, moteur) : une phrase qui demande plus qu'un résultat brut (pourquoi, explique, une situation, une 2e question, une consigne…) n'est plus jamais traitée par une réponse toute faite. Le calcul exact local est transmis à l'IA comme donnée fiable ; sans IA, il est donné quand même. Avant : « Mot de passe de mon wifi oublié » générait un mot de passe, « Un train part à 14h… à quelle heure il arrive ? » répondait l'heure actuelle, « Pourquoi 2 + 2 font 4 ? » répondait « 4 ».
- **Suites de conversation** : « oui », « non », « vas-y », « le deuxième »… vont à l'IA avec le contexte (avant : réponse toute faite « Parfait ! ») ; les questions de suite (« et lui, il a quel âge ? ») ne déclenchent plus de recherche web à l'aveugle, l'IA cherche elle-même avec le contexte ; contexte élargi pour les réponses courtes.
- **Choix des modèles** : la qualité ne dépend plus de la longueur de la question. Avant, une question de moins de 110 caractères (la majorité) partait vers les plus petits modèles (1,7 à 8 milliards de paramètres). Désormais niveau 4 minimum (gpt-oss-20b, Gemma 4 26B, Mistral Small…, toujours gratuits) et niveau 5 (gpt-oss-120b) pour les problèmes à résoudre.
- **Consignes des IA** : comprendre l'intention réelle (fautes, familier, sous-entendus, toute la conversation), raisonner et vérifier pour les problèmes, s'adapter à la personne, reconnaître une erreur réelle.
- **Projets** : dossiers de conversations avec notes et consignes connues d'Onnaïa dans tout le projet (sur l'appareil).
- **Transparence** : « ⋯ » → « Comment cette réponse a été faite » (modèle, fournisseur, méthode, sources, temps) ; page « Comment Onnaïa fonctionne ».
- **Visite guidée** à la première ouverture (5 étapes, non bloquante, rejouable dans Réglages → Aide).
- **Vitesse** : avatar et logo en WebP (99 → 24 Ko et 42 → 13 Ko) : 238 Ko au total au premier chargement, affichage complet en 1,5 s sur téléphone moyen en 4G lente (mesuré).
- **Corrections** : menus « ⋯ » toujours entièrement visibles et qui ne se ferment plus au moindre mouvement du doigt ; météo « pour courir ce soir » n'est plus prise pour une ville ; majuscule des villes ; date des taux de change.

## Corrections v1.8.1
- **iPhone (iOS 26), appli installée** : l'appli s'arrêtait avant le bas de l'écran (bande vide, barre d'écriture trop haute, bas des listes coupé). Contournement du bogue WebKit 301108 : la page installée prend toute la hauteur de l'écran (sans effet ailleurs). L'espace du clavier n'est plus réservé quand aucun champ n'est actif.
- **Conversation vocale** : Onnaïa parle de nouveau. Phrase d'accueil dite au toucher (ce qui autorise la voix sur iPhone), fin de lecture détectée sans couper la voix, pause entre micro et haut-parleur ; si le téléphone bloque malgré tout la voix, Onnaïa demande de toucher l'avatar pour l'entendre.
- **Page d'administration** (`/admin`, Worker à redéployer) : la suppression du journal et des avis fonctionne même si le téléchargement fait quitter ou recharger la page (iPhone) ; nouveaux boutons « Tout effacer » (avec confirmation) ; messages clairs (« Mot de passe incorrect »…). Le mot de passe reste en mémoire le temps de l'onglet.

## Nouveautés v1.8 : finition professionnelle
- **Icônes** : tous les émojis de l'interface remplacés par un jeu d'icônes unique et fin (`icones.js`, tracés Lucide, licence ISC) : réponses, code, historique, réglages, menu Outils, cartes d'accueil, mode document, vocal, pièces jointes.
- **Barre d'actions épurée** sous chaque réponse : copier, écouter, j'aime / je n'aime pas, régénérer, et « ⋯ » (télécharger, ouvrir en document, sauvegarder). Historique : un seul bouton « ⋯ » par conversation (épingler, renommer, partager, supprimer avec confirmation).
- **Réglages simplifiés** : Apparence, Personnalisation, Mémoire et voix, Confidentialité, Aide ; puis une section **Avancé** (Connexions IA, Journal technique). Plus de jargon : « Puter » est présenté comme « plus d'IA gratuites », les clés API comme « pour les connaisseurs ».
- **Messages d'erreur en français simple**, sans termes techniques.
- **Onnaïa devine seule** : « fais une recherche sur… », « fais-moi un rapport complet sur… », « fais un comparatif des… » déclenchent la recherche approfondie sans rien activer.
- **Mise en page des réponses** : espacements de paragraphes réguliers, plus de grands vides autour du code, des tableaux et des titres.
- **Bugs corrigés** : la section « Mémoire et voix » affichait le contenu de « Personnalisation » ; une ligne vide avant une liste disparaissait ; la touche Entrée pendant une réponse l'arrêtait (elle n'arrête plus rien, seul le bouton Stop le fait) ; barre d'écriture trop étroite sur petit téléphone (iPhone SE) ; clé en double et code mort dans le moteur ; ancien écran de démarrage remplacé.
- **Vérifié** : analyse statique (ESLint) de tous les fichiers, test de robustesse (injections de code dans les messages et les réponses, message énorme, double envoi, menus, paysage, coupure réseau), captures sur iPhone 13, iPhone SE et ordinateur, en clair et en sombre.

## Nouveautés v1.7 (toutes gratuites, sans compte, sans stockage côté serveur)
- **Menu Outils ✦ et commandes « / »** : un seul bouton pour tous les outils ; taper `/` propose les commandes et les assistants (classés par pertinence).
- **Assistants spécialisés** (`assistants.js`) : 12 rôles prêts à l'emploi + assistants créés par l'utilisateur ; **instructions personnelles permanentes** (Réglages → Personnalisation). Stockés sur l'appareil ; une réponse personnalisée n'entre jamais dans le cache partagé.
- **Exécution de code** (`execution.js`) : Python (Pyodide 0.26.4, MPL-2.0, chargé depuis jsDelivr à la première utilisation, paquets comme pandas / matplotlib à la demande) et JavaScript. **Bac à sable** : cadre isolé (origine opaque, sans `allow-same-origin`) + politique CSP qui bloque tout réseau sauf jsDelivr + Web Worker ; arrêt forcé au bout de 120 s (Python) ou 10 s (JS). Graphiques matplotlib affichés et conservés (IndexedDB). Fichiers **CSV / Excel / JSON** joints copiés dans `/data/` pour Python (en mémoire seulement) ; exécution automatique quand la demande le justifie ; boutons « Interpréter les résultats » / « Corriger le code ».
- **Recherche approfondie** : sous-requêtes proposées par l'IA (1 petit appel), jusqu'à 5 recherches en parallèle, lecture de 5 pages via le relais, extraits condensés sur l'appareil, rapport structuré avec citations numérotées [n] et liste des sources.
- **Mode document** (`document.js`, chargé à la demande) : éditeur plein écran, retouches IA sur tout le texte ou la sélection seule (8 actions + consigne libre), annuler / rétablir, aperçu, documents enregistrés sur l'appareil, export Word / PDF / Markdown / texte, « 📄 Ouvrir en document » sous une réponse.
- **Conversation vocale mains libres** (`vocal.js`, chargé à la demande) : écoute (reconnaissance du navigateur, sinon enregistrement avec détection automatique du silence + Whisper), réponse lue par la voix de l'appareil, puis nouvelle écoute ; interruption en touchant l'avatar.
- **Extras** : minuteurs locaux (son, vibration, notification), QR codes créés sur l'appareil (qrcode-generator, MIT), conversations épinglées / renommées, taille du texte, raccourcis clavier (Ctrl + / pour la liste), touche Échap pour arrêter une réponse.
- **Corrections** : la page ne peut plus se décaler sur le côté (le décor de fond faisait défiler le conteneur principal après certaines mises au point) ; un `\(` ou `$$` dans un bloc de code n'est plus pris pour une formule.
- **Volontairement non fait** : comptes et synchronisation entre appareils (stockage des conversations sur un serveur), pour que l'éditeur ne détienne jamais les conversations.

## Interface (v1.6)
Accueil personnalisé (« Bonsoir Valentin ») avec 4 cartes qui montrent les capacités · historique en colonne sur ordinateur (≥ 1 100 px) · bouton « revenir en bas » · coller une image, glisser-déposer un fichier · formules mathématiques (KaTeX, chargé à la demande) · titres de conversation propres · 🔁 Régénérer · badges « Réflexion approfondie » et « Réponse instantanée » (cache).

## Pour l'utilisateur
Réponses diffusées mot à mot · réponses sourcées quand l'IA a dû chercher · fichiers PDF (100 pages), Word, Excel, **PowerPoint** (notes comprises), OpenDocument · ✏️ modifier et renvoyer un message · 🔁 redemander à une autre IA · 📤 partager une conversation (historique) · blocs de code colorés avec bouton « Copier » · tableaux, titres, listes et liens cliquables.

## Accessibilité
Audit axe-core (norme WCAG 2.1 AA) sans aucune violation sur les écrans d'accueil, de chat, de réglages, d'historique, du menu Outils, des commandes « / », du choix d'assistant, du mode document et des résultats de code, en clair et en sombre : contrastes suffisants, tous les boutons nommés pour les lecteurs d'écran, navigation au clavier, repères de page, animations réduites si l'appareil le demande.

## Apparence
Réglages → Apparence : thèmes **Onnaïa**, **Acier** (bleu acier / vert d'eau) et **Neutre** (noir, blanc, gris), mode clair / sombre / auto.

## Réglages (onglets repliables)
Aide et contact · Apparence (thème, mode, taille du texte) · Comptes et IA (Puter, IA personnelles, test) · Personnalisation (instructions permanentes, assistants) · Mémoire et voix · Confidentialité et données · Journal technique.

## Conformité (RGPD / CNIL / ePrivacy) — à connaître avant de publier
- Écran d'accueil unique : information + bouton « Accepter et continuer » (15 ans et plus, CGU, confidentialité) + case **facultative et décochée** pour le rapport technique.
- Stockage local = strictement nécessaire (pas de bannière cookies). Aucun traceur publicitaire ni outil d'analyse tiers.
- Mesure d'audience anonyme : refusable dans les Réglages, empreintes par période, pas de croisement de données.
- Contact et exercice des droits : `contact.onnai@gmail.com`.
- Ces textes sont rédigés de bonne foi mais ne remplacent pas un conseil juridique. Si Onnaïa devient une activité professionnelle (publicité, abonnement, entreprise), les mentions légales doivent alors indiquer l'identité complète de l'éditeur (nom, adresse, SIRET).

## Tests (pour le développement, non livrés)
Depuis la racine du projet, avec Node.js 20 ou plus :
- `node tests/onnaia-corps.test.mjs` : le cerveau du moteur (intentions, calculs, mémoire, sécurité, pannes) — 118 tests.
- `node tests/flux.test.mjs` : streaming, transports, bascule, délais, classement appris, IA de la conversation, catalogue, mémoire, outils locaux (justesse et non-interception), cache, recherche demandée par l'IA, modèles introuvables (404), réflexion approfondie, instructions et assistants, retouche de texte, sous-requêtes, recherche approfondie — 116 tests.
- `node --no-warnings tests/worker.test.mjs` : le relais (origine, modèles autorisés, streaming, erreurs, plafonds, catalogue, statistiques, administration avec une base SQLite simulant D1, transcription, retouche) — 32 tests.
- `node tests/e2e.cjs` : l'application complète dans un navigateur (nécessite Playwright) — 110 vérifications (dont visite guidée, « oui » compris avec le contexte, transparence, projets, conversation vocale complète avec voix simulée, voix bloquée, réglages, absence d'émojis dans l'interface, recherche approfondie automatique, menu Outils, commandes « / », assistants et instructions, Python exécuté et analyse d'un CSV joint, JavaScript, isolement du bac à sable, recherche approfondie, mode document, conversation vocale, minuteur, QR code, raccourcis, épingler / renommer, taille du texte, audio, vidéo, éditeur photo, retouche IA, dictée enregistrée, formules, réflexion, historique sur ordinateur, 404 OpenRouter, démarrage hors ligne, modification, partage, coloration, cache, recherche, PowerPoint, absence de bascule cachée), captures dans `tests/captures/`. Avec `ONNAIA_LIBS=<dossier contenant jszip.min.js, highlight.min.js, katex.min.js, katex.min.css, qrcode.min.js, axe.min.js et un sous-dossier pyodide/ (fichiers du paquet npm pyodide 0.26.4)>`, les vraies bibliothèques sont utilisées et les tests PowerPoint, formules, QR code et Python sont actifs.
- `ONNAIA_LIBS=… node tests/accessibilite.cjs` : audit axe-core de chaque écran, en clair et en sombre.
- `ONNAIA_LIBS=… node tests/documents.cjs` : lecture en Markdown de vrais fichiers Word, OpenDocument, PowerPoint et PDF (`tests/fixtures/`) — 21 vérifications (le dossier doit aussi contenir mammoth.browser.min.js, pdf.min.js, pdf.worker.min.js).
- `node tests/miniapps.test.mjs` et `node tests/miniapps.cjs` : mini-applis (voir v2.2).
- `node tests/partage.test.mjs`, `node tests/partage.cjs`, `node tests/assistants.cjs`, `node tests/transfert.test.mjs`, `ONNAIA_LIBS=… node tests/transfert.cjs` : partage d'assistants, @, documents, YouTube, changement d'appareil (voir v2.3 et v2.4).
- `node tests/compression.test.mjs`, `node tests/actions.test.mjs`, `GRAINE=n node tests/campagne.test.mjs` : réduction des pièces jointes, actions et routines, campagne de 1524 phrases.
- `node tests/campagne.test.mjs` (option `GRAINE=…`) : campagne générée de 1 524 cas (voir v2.0).
- `node tests/hasard.cjs [actions] [graine]` : test au hasard de l'interface.
- `node tests/robustesse.cjs` : injections de code (XSS) dans les messages et les réponses, message énorme, double envoi, menus, mode paysage, coupure réseau pendant une réponse.

