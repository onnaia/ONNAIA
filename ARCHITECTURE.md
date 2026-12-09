# ONNAÏA — plan du code

Ce document explique, en français simple, où se trouve chaque chose dans le code d'ONNAÏA et comment une demande circule. Il sert de carte : quand on veut changer quelque chose, on regarde ici dans quel fichier aller.

## 1. L'essentiel en 30 secondes

- ONNAÏA est une application web (PWA) écrite en JavaScript pur, en « modules ES » : **pas de bundler, pas de compilation**. Les fichiers sont servis tels quels par GitHub Pages.
- `index.html` charge un seul script : `app.js`. Celui-ci charge tous les autres fichiers avec `import`.
- Tout ce que l'utilisateur écrit ou garde reste **sur son appareil** (localStorage et IndexedDB). Seul le strict nécessaire part vers le **relais** (`worker.js`, hébergé chez Cloudflare), qui garde les clés secrètes des IA.
- Le moteur qui décide (« le code décide, jamais une IA ») est dans `onnaia-corps.mjs` et ses fichiers. L'interface est dans `app.js` et ses fichiers.
- Règle d'or de la remise en ordre 3.7.1 : l'application est strictement identique pour l'utilisateur (apparence, textes, clés de stockage). Seul le rangement du code a changé.

## 2. Les fichiers déjà « thématiques » (inchangés)

| Fichier | Ce qu'il fait |
|---|---|
| `index.html` | La page, le style (CSS) et le chargement de `app.js`. |
| `manifest.json` | Déclaration de l'appli installable (nom, icônes, couleurs). |
| `sw.js` | Service worker : l'appli s'ouvre sans connexion. Contient la liste `SHELL` des fichiers mis en cache et le numéro de cache. **Tout nouveau fichier doit y être ajouté.** |
| `config.js` | Version affichée (`VERSION`), adresse du relais (`WORKER_URL`), liste des fournisseurs proposés pour une clé personnelle (`MODELES_PERSO`). |
| `journal.js` | Journal technique de l'appareil (IndexedDB, les secrets sont masqués). |
| `stockage.js` | Images gardées sur l'appareil (IndexedDB). |
| `droits.js` | Le seul endroit qui décide ce que chaque offre permet (quotas, clé perso, publicité). |
| `legal.js` | Textes légaux (mentions, confidentialité, conditions). |
| `guide.js` | Guide d'utilisation (Réglages → Aide). |
| `icones.js` | Les icônes de l'interface. |
| `assistants.js` | Les assistants (métiers) de base et le partage d'un assistant par lien. |
| `metiers.js` | Métiers, outils (skills) et choix automatique. |
| `creations.js` | Registre « Mes créations » (documents, fichiers, images, mini-applis, versions). |
| `studio.js` | Le studio de création (image, vidéo, musique). |
| `document.js` | Mode document : éditeur plein écran retouché par l'IA. |
| `vocal.js`, `live.js` | Conversation vocale mains libres, et vocal en direct (Gemini Live, OpenAI Realtime). |
| `miniapps.js` | Mini-applis écrites par l'IA, jouées dans un cadre isolé. |
| `actions.js` | Actions préparées (mail, SMS, agenda, itinéraire, appel) et routines. |
| `transfert.js` | Transfert chiffré vers un autre appareil (fichier + code). |
| `execution.js` | Exécution de code sur l'appareil (Python, JavaScript). |
| `medias.js`, `conversion.js` | Audio, vidéo, retouche de photos, conversion vidéo. |
| `compression.js` | Réduit une pièce jointe en local avant de l'envoyer à une IA. |
| `fautes.js` | Correcteur prudent des fautes de frappe. |
| `prompts.js` | Bibliothèque de débuts de demande. |
| `routeur-sens.js`, `routage-exemples.js` | Routeur « par le sens » et sa banque d'exemples. |
| `noyau.js` | Noyau : registre des modèles, classement, Markdown local. |
| `onnaia-tools.js` | Lire et créer des fichiers (Word, Excel, PDF…), recherche web, demande d'image. Chargé à la demande. |
| `worker.js` | Le relais Cloudflare (ne va pas sur GitHub Pages). |

## 3. L'application (interface) : les fichiers de `app.js`

`app.js` ne contient plus de logique. Il charge chaque fichier ci-dessous puis lance leurs « branchements » (les écouteurs de clics, les réglages du départ) dans l'ordre d'origine. Chaque fichier a un commentaire en tête qui dit son rôle.

### Base (tout le monde s'appuie dessus)

| Fichier | Ce qu'il fait |
|---|---|
| `etat.js` | État partagé et petits outils de base : réglages sauvegardés (S), état de l'appli (st), journal (L), échappement HTML, notification courte (toast). Tous les autres fichiers s'appuient dessus. |
| `chargeur-outils.js` | Chargement à la demande du gros module onnaia-tools.js (fichiers, exports, images) : n'est téléchargé qu'au premier besoin. |
| `connexion.js` | État de la connexion (en ligne / hors ligne), ligne d'état, enregistrement du service worker. |
| `taches.js` | Plusieurs demandes en même temps : suivi des tâches en cours (une par conversation), bouton Stop, texte d'attente affiché. |

### Écran et messages

| Fichier | Ce qu'il fait |
|---|---|
| `accueil.js` | Écran d'accueil d'une conversation vide : salutation, quatre façons de commencer, pastilles, avatar animé du fond. |
| `affichage-messages.js` | Affichage de la conversation : dessin des messages, réponse en direct (streaming), coloration du code, formules de maths, partage d'une conversation, visionneuse d'image, ajout d'un message d'Onnaïa. |
| `rendu-markdown.js` | Transforme le texte d'une réponse (Markdown) en HTML sûr : titres, listes, tableaux, code, liens, citations. |
| `blocs-code.js` | Blocs de code exécutables dans les réponses : lancement, résultat affiché sous le bloc, fichiers de données joints pour le code. |
| `fichiers.js` | Fichiers créés par Onnaïa : vignette, carte fichier, téléchargement, menu de téléchargement et export d'un message. |
| `clics-messages.js` | Clics dans la conversation (boutons sous les messages, historique, stockage) et regénération d'image. |
| `actions-message.js` | Boutons sous une réponse : avis 👍/👎, agenda, cases à cocher, réessayer, redemander à une autre IA. |
| `transparence.js` | Transparence : comment une réponse a été faite, noms d'IA, citations, trace du routage, « Comment ça marche ». |
| `navigation.js` | Changement de page (chat, historique, réglages, guide), copie dans le presse-papiers, clavier sur les éléments-boutons. |
| `menus.js` | Ouverture et fermeture des menus déroulants. |
| `mise-en-page.js` | Mise en page : mesure de l'en-tête et de la barre de saisie, clavier du téléphone, diagnostic de la fenêtre visible. |
| `visite.js` | Visite guidée de la première ouverture. |
| `consentement.js` | Premier lancement : écran d'information et consentement, rapport anonyme, Puter, installation. |

### Barre d'écriture et envoi

| Fichier | Ce qu'il fait |
|---|---|
| `barre-ecriture.js` | Barre d'écriture : bouton Assistant, menu d'outils, commandes « / », mentions « @ », brouillon, bouton envoyer, retour en bas. |
| `pieces-jointes.js` | Pièces jointes de la barre d'écriture : joindre, coller, glisser-déposer, miniature, lecture du texte d'une image (OCR), carte d'action proposée pour un fichier. |
| `envoi.js` | Envoi d'un message : de la barre d'écriture jusqu'à la réponse (décision locale ou IA, outils demandés par l'IA, pièces jointes, affichage). |
| `recherche-mission.js` | Recherche approfondie et missions complètes (plan, budget, conseils), demandes d'image, contexte de suite de conversation. |
| `actions-ia.js` | Actions préparées par Onnaïa (agenda, e-mail…) que l'utilisateur valide dans ses propres applis. |
| `dictee.js` | Dictée vocale : reconnaissance du navigateur ou enregistrement + transcription. |
| `voix.js` | Lecture à voix haute : choix de la meilleure voix, lecture par phrases, voix des clés personnelles. |
| `vocal-document.js` | Ouverture du mode document et de la conversation vocale (modules chargés à la demande), choix de l'assistant vocal. |

### Conversations et rangement

| Fichier | Ce qu'il fait |
|---|---|
| `sauvegarde-conversations.js` | Conversations sur l'appareil : titre automatique, paires question/réponse, sauvegarde (localStorage + images dans IndexedDB), réhydratation, conversation courante. |
| `historique.js` | Liste des conversations (historique), recherche, nouvelle conversation, espaces créations/documents. |
| `projets.js` | Projets : dossiers de conversations avec notes et consignes. |
| `export-conversation.js` | Export d'une conversation entière (Markdown, PDF, Word, texte, JSON). |
| `comparaison.js` | Comparaison de plusieurs IA sur une même question et vote de la meilleure. |
| `prompts-ui.js` | Bibliothèque de prompts et prompts de l'utilisateur. |
| `modes.js` | Modes de fonctionnement (bouton à côté de l'historique) et choix du mode d'une conversation. |
| `assistants-ui.js` | Assistants personnels : liste, partage par lien, documents d'un assistant, assistant d'un message. |
| `forcer-ia.js` | Forcer une IA précise (« /nvidia … ») ou revenir en automatique. |
| `transfert-ui.js` | Transfert vers un autre appareil (fichier chiffré + code) : envoi, réception, import. |

### Moteur côté appli (lien avec onnaia-corps.mjs)

| Fichier | Ce qu'il fait |
|---|---|
| `moteur-ia.js` | Le moteur Onnaïa (OnnaiaCorpsV12) créé une seule fois, avec son cache de réponses, sa recherche web, ses mémoires et le suivi des quotas. |
| `demarrage-ia.js` | Démarrage du moteur : configuration des IA disponibles dès l'ouverture, sans attendre Puter ; mode local. |
| `relais-annuaire.js` | Relais et annuaire des IA : état du relais, pannes mémorisées, mesures de réussite, catalogue vérifié, registre partagé, examen discret des IA personnelles. |
| `puter.js` | Puter (IA gratuites connectées au compte de l'utilisateur) : silence des erreurs, appels, crédit restant, connexion voulue. |
| `memoire.js` | Mémoire d'Onnaïa : apprendre une information, répondre à « que sais-tu de moi », prénom mémorisé. |
| `bavardage.js` | Petites conversations locales (bonjour, merci…) sans appeler d'IA. |
| `calculs-locaux.js` | Outils locaux et gratuits, sans IA : calculs, conversions d'unités, heure dans le monde, météo, devises, dates. Utilisés avant tout appel à une IA. |
| `pauses-ia.js` | Mémoire des échecs des IA de création et de transcription : pauses, lenteurs, raison d'indisponibilité. |
| `transcription.js` | Transcription de la voix ou d'un fichier audio en texte (clé personnelle d'abord, relais en secours). |

### Création (images, vidéo, musique, créations)

| Fichier | Ce qu'il fait |
|---|---|
| `creation-medias.js` | Création d'images, de vidéos et de musique en arrière-plan avec les clés personnelles : course entre fournisseurs, retouche, réglages lus dans la phrase. |
| `images.js` | Génération d'image depuis la conversation : traduction en anglais, Puter, Cloudflare, image gratuite. |
| `style-image.js` | (3.7.2) Fonctions pures : style d'image voulu (photo / dessin / neutre), description anglaise enrichie (une demande « réaliste » devient une vraie photo), courte demande qui modifie l'image précédente. |
| `studio-integration.js` | Lien entre l'appli et le studio de création (studio.js) : retouche et ouverture du studio. |
| `panneau-creations.js` | (3.9.0) Vue en grand d'une création (plein écran + « Retour »), carte d'aperçu dans la réponse (`carteCreation`) et registre « Mes créations » (recherche, « Trier »). |
| `espace.js` | (3.9.0) Protection des données : stockage protégé, contrôle de l'espace (85 %), signal « espace presque plein ». Rien n'est jamais effacé tout seul. |
| `alerte-espace.js` | (3.9.0) Bandeau « Espace presque plein » avec accès direct à Mes créations et aux conversations. |
| `equipe-ia.js` | Mode Expert : composer son équipe de métiers et d'outils qu'Onnaïa peut choisir toute seule. |
| `medias-onnaia.js` | (3.8.0, 3.9.1) Vidéo et musique créées par Onnaïa sans clé perso (relais → Modal). Vidéo : LTX-2.5, image et son ensemble, un seul niveau, plans de 10 s enchaînés jusqu'à 60 s, option son ; « ajouter le son » et « monter mes vidéos » (dépôt des vidéos par morceaux de 8 Mo). Musique : ACE-Step, niveau Rapide/Qualité deviné d'après la demande. Demande traduite et enrichie en anglais par une IA gratuite, lancement puis suivi par numéro (reprise après redémarrage). |
| `canevas.js` | (3.8.0) Fonctions pures du canevas : page web à prévisualiser (HTML + CSS + JS), code exécutable, tableau de nombres → graphique (barres ou courbe, dessiné sans bibliothèque). Utilisé par `panneau-creations.js`. |
| `agents.js` | (3.8.0) Agents à plusieurs, logique pure : rôles, consigne et lecture du plan du chef d'équipe (JSON), consignes des agents et du rédacteur final. |
| `agents-mission.js` | (3.8.0) Agents à plusieurs dans la conversation : plan, agents en même temps (Internet pour le chercheur), avancement visible, rédaction finale en direct. Appelé par `envoi.js` quand la conversation est en mode « agents ». |
| `reunion.js` | (3.8.0) Mode réunion, logique pure : recollage des morceaux qui se chevauchent, découpage d'une longue transcription, consignes du compte rendu, durées. |
| `reunion-audio.js` | (3.8.0) Mode réunion : enregistrement continu (morceaux WAV de 60 s qui se chevauchent de 4 s), écran allumé, morceaux gardés sur l'appareil (base IndexedDB « onnaia-reunion », une réunion à la fois). |
| `reunion-ui.js` | (3.8.0) Mode réunion : écran plein écran, transcription en direct avec nouveaux essais, import de fichier, « Retranscrire tout », compte rendu livré dans une conversation et dans Mes créations. Chargé à la demande par `modes.js`. |
| `applis.js` | Mini-applis dans la conversation : création, affichage, thème, plein écran, messages reçus, mise à jour sans recharger. |

### Réglages, apparence et suivi

| Fichier | Ce qu'il fait |
|---|---|
| `compte.js` | (3.9.0) Compte Onnaïa : code par mail, jeton gardé sur l'appareil et envoyé au relais v19 (avec le numéro de la demande), écran d'ouverture, « Mon compte », message de limite du jour. |
| `reglages.js` | Page Réglages : dessin de toute la page, test des IA, tous les clics et changements qui s'y font, registre des modèles. |
| `apparence.js` | Apparence : thème (Onnaïa / Acier / Neutre) et mode clair / sombre / automatique. |
| `audience.js` | Mesure d'audience anonyme (compteurs seulement, désactivable). |
| `installation.js` | Installation de l'appli sur l'écran d'accueil. |
| `rapport.js` | Rapport technique anonyme et avis envoyés au relais (avec l'accord de l'utilisateur). |
| `notifications.js` | Notifications quand une tâche longue se termine, et routines quotidiennes. |
| `minuteurs.js` | Minuteurs sur l'appareil : lecture de la durée, compte à rebours, sonnerie, vibration, notification. |
| `qr.js` | Création de QR codes sur l'appareil. |
| `raccourcis.js` | Raccourcis clavier (ordinateur) et leur aide. |

### Démarrage

| Fichier | Ce qu'il fait |
|---|---|
| `demarrage.js` | Dernières étapes du démarrage : lecture des liens, première conversation affichée, minuteries de fond, journal. |


## 4. Le moteur : `onnaia-corps.mjs` et ses fichiers

`onnaia-corps.mjs` ne contient plus de code : il ré-exporte exactement les mêmes noms qu'avant à partir des fichiers ci-dessous (l'application et les tests l'importent toujours depuis lui).

| Fichier | Ce qu'il fait |
|---|---|
| `routeur-mots-cles.js` | Premier routeur (v19) : lit la demande, corrige les fautes, repère les mots-clés, les négations et les contraintes, puis décide du type de demande (routeRequest). |
| `version-corps.js` | Numéro de version du moteur (VERSION_CORPS). |
| `utilitaires-texte.js` | Petits outils de texte du moteur : normalisation, phrases de politesse, parle-t-il de lui, normalisation de l'oral. |
| `informateur-fichiers.js` | Les « yeux » : décrit un fichier joint (type, taille, aperçu) pour que le moteur sache quoi en faire. Informe, ne décide jamais. |
| `calcul-combien.js` | Les demandes en « combien » : calcul, prix, question de fait ou problème ; fautes courantes, nombres écrits en lettres. |
| `comprendre.js` | Le « cerveau » : comprend la demande (routeur par mots-clés d'abord, sens en aide, contexte de la conversation) et choisit la fonction à utiliser. |
| `contexte-conversation.js` | La « peau » : prépare le minimum utile à envoyer à l'IA (souvenirs pertinents, charge de la demande). |
| `voix-onnaia.js` | La « bouche » : voix unique d'Onnaïa, sans nom de fournisseur. |
| `erreurs-livraison.js` | Le système « immunitaire » : lit et classe les erreurs et les réponses fausses (surcharge, crédit épuisé, panne) et écrit le message honnête pour l'utilisateur. |
| `memoire-souvenirs.js` | Souvenirs d'Onnaïa : ajouter, extraire, éviter les doublons, détecter les corrections, mettre à jour la mémoire. |
| `decision-locale.js` | L'« estomac » : décide si la demande peut être traitée sans IA (0 crédit), garde-fou de sens, petit cache de réponses. |
| `transport-ia.js` | Les « jambes » : transport générique vers une IA (délais, streaming, taille maximale d'une demande, recollage d'une réponse coupée). |
| `outils-locaux.js` | Outils locaux exacts et gratuits : conversions d'unités, calculatrice sûre, dates en français, chiffres romains, outilsLocauxPlus, petits utilitaires (pgcd, UUID, base64…). |
| `sacoche.js` | La sacoche d'outils (OnnaiaSacoche) : outils locaux accrochés au corps (calculs, texte, données), rangés dans leur propre compartiment. |
| `catalogues-modeles.js` | Catalogue des IA connues (Cloudflare, Puter, Groq, OpenRouter) : niveaux par fonction, coût, vitesse attendue avant toute mesure. |
| `niveaux-modeles.js` | Niveau d'un modèle d'après son nom, choix des meilleurs modèles d'un fournisseur ajouté par l'utilisateur, description, famille, présélection, examen. |
| `adaptateurs.js` | Table des adaptateurs : traduit une demande au format du fournisseur (Anthropic, Google…) et sa réponse au format commun. |
| `aides-adaptateurs.js` | Aides communes aux adaptateurs : passage par le relais, lecture et enrichissement des erreurs, conversion en data URL, attente. |
| `adaptateur-google.js` | Adaptateur Google natif : Imagen et Gemini qui dessine ou retouche. |
| `adaptateur-replicate.js` | Adaptateur Replicate : images, vidéo, musique, voix, retouche avec une seule clé (par le relais). |
| `adaptateur-nvidia.js` | Adaptateur NVIDIA (images) : catalogue des générateurs visuels, correction d'une demande refusée (422). |
| `adaptateur-fal.js` | Adaptateur fal.ai : file d'attente, par le relais. |
| `adaptateur-stability.js` | Adaptateur Stability AI : images en formulaire. |
| `adaptateur-elevenlabs.js` | Adaptateur ElevenLabs : voix naturelles et transcription. |
| `adaptateur-cosmos.js` | Adaptateur NVIDIA Cosmos : texte vers vidéo ou image, deux étapes automatiques si besoin. |
| `fonctions-perso.js` | Fonctions avec les clés personnelles : classement des modèles par fonction, images, retouche, vidéo, musique, voix, transcription. |
| `examen-modeles.js` | Examen des modèles d'une clé personnelle (3 réponses vérifiables), équipe d'IA retenue, liste des modèles, raisons d'échec. |
| `consignes.js` | Consignes envoyées à l'IA : prompt système, outils que l'IA peut demander, consigne mémoire, lecture des balises, prochains jours en clair. |
| `flux-streaming.js` | Lecture d'une réponse diffusée mot à mot (format du relais Onnaïa ou format OpenAI). |
| `annuaire-ia.js` | L'annuaire des IA (OnnaiaAnnuaire) : quelle IA pour quelle fonction, du moins cher au plus cher, pannes, quotas, mesures de réussite, bascule silencieuse. |
| `corps-base.js` | Le corps de base d'Onnaïa (OnnaiaCorps puis v1.1) : flux complet d'une demande avec les organes. |
| `organes.js` | Organes du corps : bus d'événements (nerfs), contrats de données, colonne, rate (journal), nez (injections, fichiers dangereux), humeur, mode hors ligne. |
| `mains.js` | Les « mains » (OnnaiaMains) : exécutent ce que le cerveau a décidé (outils, fichiers, recherche). |
| `corps-v12.js` | Le moteur complet d'Onnaïa (OnnaiaCorpsV12) : celui qu'utilise l'application. |

## 5. Pour changer X, va dans Y

| Je veux changer… | Je vais dans… |
|---|---|
| Un texte d'accueil, les 4 boutons « Écrire / Coder / Apprendre / Imaginer » | `accueil.js` |
| La façon dont une réponse est mise en forme (titres, listes, tableaux, code) | `rendu-markdown.js` (le texte devient du HTML sûr), `affichage-messages.js` (le dessin des messages) |
| Ce qui se passe quand on appuie sur Envoyer | `envoi.js` (fonction `send`) |
| Les calculs, conversions, météo, devises sans IA | `calculs-locaux.js` (côté appli) et `outils-locaux.js` (côté moteur) |
| Comment Onnaïa choisit la bonne IA | `routeur-mots-cles.js`, `comprendre.js`, `routeur-sens.js`, puis `annuaire-ia.js` |
| La liste des IA connues, leurs niveaux et leur coût | `catalogues-modeles.js` |
| Le comportement quand une IA tombe en panne ou n'a plus de crédit | `annuaire-ia.js`, `erreurs-livraison.js`, `relais-annuaire.js`, `pauses-ia.js` |
| Ajouter un fournisseur d'IA qui ne parle pas le format OpenAI | un nouveau fichier `adaptateur-….js` sur le modèle de `adaptateur-fal.js`, puis la table de `adaptateurs.js` |
| Les fournisseurs proposés pour une clé personnelle | `config.js` (`MODELES_PERSO`) |
| Les consignes envoyées à l'IA (prompt système, outils, mémoire) | `consignes.js` |
| Ce qu'Onnaïa retient de l'utilisateur | `memoire-souvenirs.js` (moteur), `memoire.js` (côté appli) |
| La page Réglages | `reglages.js` (le dessin et tous les clics) ; thème : `apparence.js` |
| L'historique et la recherche dans les conversations | `historique.js` ; sauvegarde : `sauvegarde-conversations.js` |
| Les boutons sous une réponse (👍, agenda, réessayer) | `actions-message.js`, `clics-messages.js` |
| La dictée et la lecture à voix haute | `dictee.js`, `voix.js` |
| Les minuteurs | `minuteurs.js` |
| Les images, vidéos, musiques créées avec une clé personnelle | `creation-medias.js` (côté appli), `fonctions-perso.js` et `adaptateur-….js` (côté moteur) |
| Le panneau de droite et « Mes créations » | `panneau-creations.js`, `creations.js` |
| Le premier lancement (consentement) | `consentement.js` |
| La visite guidée | `visite.js` |
| Les raccourcis clavier | `raccourcis.js` |
| La version affichée et le cache hors ligne | `config.js` (`VERSION`) et `sw.js` (`CACHE`) : garder les deux d'accord |
| Les droits par offre (gratuit, pro…) | `droits.js` |
| Le mode réunion | `reunion-ui.js` (écran), `reunion-audio.js` (micro), `reunion.js` (recollage, consignes) |
| Les agents à plusieurs | `agents-mission.js` (déroulé), `agents.js` (rôles, consignes) |
| La vidéo et la musique d'Onnaïa (sans clé) | `medias-onnaia.js` ; relais `medias()` ; modèles : `modal/onnaia_medias.py` (branche `modal`) ; sans limite par défaut (plafond facultatif : variables `MODAL_MAX_VIDEO` / `MODAL_MAX_MUSIQUE` du worker) |
| L'aperçu, l'exécution et les graphiques du panneau | `canevas.js`, `panneau-creations.js` (`actionCanevas`) |

## 6. Comment une demande circule

De la barre d'écriture à l'affichage :

1. **Barre d'écriture** (`barre-ecriture.js`, `pieces-jointes.js`) : l'utilisateur écrit, joint un fichier, dicte (`dictee.js`) ou tape « / » ou « @ ». Le bouton Envoyer appelle `send()`.
2. **Envoi** (`envoi.js`) : la fonction `send` prépare le message (pièces jointes, assistant choisi, mode), ouvre une **tâche** (`taches.js`, une par conversation, plusieurs possibles en parallèle) et demande une décision au moteur.
3. **Décision** (moteur, `onnaia-corps.mjs`) :
   - `routeur-mots-cles.js` lit la demande : fautes, mots-clés, négations ;
   - `comprendre.js` comprend la demande et choisit la fonction (conversation, code, image, recherche…), avec l'aide du routeur par le sens (`routeur-sens.js`) et du contexte (`contexte-conversation.js`) ;
   - `decision-locale.js` regarde si Onnaïa peut répondre seule, sans IA et sans crédit (calcul, conversion, minuteur…, via `outils-locaux.js` et `sacoche.js`).
4. **IA** : si une IA est nécessaire, `annuaire-ia.js` choisit la moins coûteuse des IA capables ; `transport-ia.js` appelle l'IA (directement, par Puter, par le **relais**, ou par une **clé personnelle** via `adaptateurs.js`). Si l'IA échoue, la suivante prend le relais en silence ; une panne totale est dite honnêtement (`erreurs-livraison.js`).
5. **Réponse** : lue mot à mot (`flux-streaming.js`), les outils demandés par l'IA sont exécutés par Onnaïa (`envoi.js`, fonction `executerOutils`), les souvenirs sont enregistrés (`memoire-souvenirs.js`).
6. **Affichage** : `affichage-messages.js` dessine la bulle en direct, `rendu-markdown.js` met en forme, `blocs-code.js` et `fichiers.js` ajoutent code exécutable et fichiers à télécharger, `panneau-creations.js` ouvre une création si besoin. La conversation est sauvegardée (`sauvegarde-conversations.js`).

## 7. Le relais (`worker.js`)

Un petit serveur Cloudflare qui :
- garde les clés secrètes (Cloudflare, Groq, OpenRouter, recherche web) ;
- appelle les IA partagées d'Onnaïa, la transcription, la vision, la retouche, la recherche web et la lecture de pages ;
- transmet de façon sûre les appels des clés personnelles dont le fournisseur bloque le navigateur (Replicate, fal, ElevenLabs…) ;
- reçoit, sans contenu personnel, les mesures anonymes (qualité des IA, audience, rapports et avis, avec l'accord de l'utilisateur).

L'application l'appelle à l'adresse `WORKER_URL` de `config.js`. Le relais ne fait pas partie du dépôt GitHub Pages et n'a pas été touché par la remise en ordre. Il est testé par `tests/worker.test.mjs`.

## 8. Où sont gardées les données (sur l'appareil)

- **localStorage**, toutes les clés commencent par `onnaia_` (par exemple `onnaia_convs` pour les conversations, `onnaia_perso` pour les IA personnelles, `onnaia_memoires`, `onnaia_theme`, `onnaia_mode`, `onnaia_projets`, `onnaia_routines`, `onnaia_pannes`, `onnaia_iastats`). Tout passe par l'objet `S` de `etat.js` : `S.g("clé", valeurParDéfaut)` pour lire, `S.s("clé", valeur)` pour écrire.
- **IndexedDB** : `onnaia-images` (images des conversations, `stockage.js`) et `onnaia-journal` (journal technique, `journal.js`). Les créations (`creations.js`) et les documents (`document.js`) ont leur propre stockage.
- **Rien de tout cela n'a changé** pendant la remise en ordre : mêmes clés, mêmes formats.

## 9. Les tests

Tous se lancent depuis la racine du projet. Les tests ne font pas partie de l'application publiée.

**Tests rapides, sans navigateur** (chaque fichier doit afficher « N/N ») :

```
for f in tests/*.test.mjs; do node $f; done
```

Ils couvrent le moteur (`onnaia-corps.test.mjs`, `routeur.test.mjs`, `flux.test.mjs`…), la campagne de 1 500 cas générés (`campagne.test.mjs`), le relais (`worker.test.mjs`), les fichiers, le transfert, les mini-applis, les métiers, etc.

**Tests dans un vrai navigateur** (Playwright + Chromium, IA et réseau simulés) : `node tests/<nom>.cjs . dossier_de_sortie`. Noms : `assistants byok fautes forcer fournisseurs interface minuteurs miseenpage outils partage robustesse taches transfert studio artefacts e2e`. Le test `e2e.cjs` fait le tour de l'appli complète et doit afficher « 0 ❌ » et « Erreurs JS : aucune ».

Certains ont besoin de bibliothèques locales (variable `ONNAIA_LIBS` : dossier contenant `axe.min.js`, `jszip`, `xlsx`, Pyodide…) : `miniapps.cjs`, `fichiers.cjs`, `accessibilite.cjs`, `documents.cjs`.

**Test au hasard** (actions aléatoires, 300 actions, graine 371) : `node tests/hasard.cjs 300 371`.

Remarque : `tests/campagne.test.mjs` lit le fichier `rendu-markdown.js` pour vérifier que l'affichage d'une réponse ne laisse passer aucun code dangereux.

## 10. Règles pour modifier le code

1. Un fichier = un sujet. Si une fonction change de sujet, on la déplace, on ne la copie pas.
2. Tout nouveau fichier JS de l'application est ajouté à la liste `SHELL` de `sw.js`, et on change le numéro `CACHE` de `sw.js` en même temps que `VERSION` de `config.js`.
3. Un fichier de l'interface qui doit s'exécuter au démarrage (écouteurs de clics…) met ce code dans sa fonction `brancher…()` ; `app.js` l'appelle. L'ordre des appels dans `app.js` compte : ne pas le changer sans raison.
4. Les noms exportés par `onnaia-corps.mjs` ne changent pas (l'application et les tests les utilisent). Un nouveau nom exporté par un fichier du moteur doit aussi être ajouté à la liste de `onnaia-corps.mjs` s'il doit être visible de l'extérieur.
5. Après chaque modification : lancer les tests rapides, puis `e2e.cjs`.
