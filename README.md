# ONNAÏA

**ONNAÏA est un assistant IA en français qui choisit lui-même, à chaque message, la meilleure intelligence artificielle pour te répondre.** Tu écris comme tu parles ; elle comprend ce que tu veux vraiment, puis confie ta demande à l'IA la plus adaptée — ou la traite elle-même, sur ton appareil, quand aucune IA n'est nécessaire.

- **Application :** https://onnaia.github.io/ONNAIA/
- **Relais (serveur) :** https://onnaia-relais.onnaia.workers.dev/
- **Contact :** contact.onnai@gmail.com

C'est une application web (PWA) : rien à installer, elle marche dans le navigateur et peut s'ajouter à l'écran d'accueil. Tes conversations, ta mémoire et tes créations restent **sur ton appareil**.

---

## 1. Ce qu'ONNAÏA sait faire

### Répondre, expliquer, rédiger
Pose n'importe quelle question : explication, rédaction (mail, lettre, CV, annonce…), traduction, résumé, conseil, raisonnement, code. ONNAÏA choisit l'IA la plus douée pour ce type de demande et te répond mot à mot.

### Donner des informations exactes
Pour la météo, les taux de change, les calculs, les dates et l'heure, ONNAÏA obtient elle-même la **donnée exacte** (Open-Meteo, BCE…) et la donne à l'IA : la réponse ne s'invente pas. Pour une question d'**actualité** (« qui est Premier ministre ? », « prix du Bitcoin »), elle **cherche sur Internet avant de répondre** et chaque information porte un numéro [1], [2] qui ouvre sa source. Colle l'adresse d'une page web et elle la lit.

### Créer des images, des vidéos et des musiques
- **Images** : « génère une image d'un chat sur une plage », « un logo pour ma boulangerie ». Juste après, « rends-la plus réaliste » ou « ajoute un chapeau » crée une nouvelle version de la même image.
- **Vidéos avec leur son** (jusqu'à 60 s) : « crée une vidéo verticale de 8 s d'un chat qui fait du skate ». Voix, bruitages, ambiance et paroles en français si tu en demandes. Tu peux aussi **animer une photo**.
- **Musiques et chansons** (jusqu'à 10 min) : « compose une musique douce au piano », « une chanson pop sur l'été ».
- **Ajouter le son** à une vidéo muette, et **monter** plusieurs vidéos en un seul film (dans « Mes créations »).

Sans aucune clé, ONNAÏA fait tout cela elle-même ; avec ta propre clé, elle l'utilise en priorité.

### Lire tes fichiers
Joins une **photo**, un **PDF**, un **Word**, un **Excel**, un **PowerPoint**, un document **OpenDocument** ou un **texte** : ONNAÏA le lit sur ton appareil et répond à tes questions dessus. Elle transcrit aussi les **fichiers audio** (jusqu'à 30 min) et résume une **vidéo YouTube** à partir d'un lien.

### Fabriquer des fichiers
« Convertis ce PDF en Word », « donne-moi un tableau Excel », « fais une présentation PowerPoint » : le fichier prêt apparaît sous la réponse, à télécharger ou partager. Formats : Word, PDF, Excel, CSV, PowerPoint, OpenDocument, page web, texte, Markdown, JSON, XML, RTF, sous-titres.

### Agir pour toi (sans jamais rien envoyer tout seul)
« Écris un mail à mon propriétaire », « ajoute dentiste mardi 14 h à mon agenda », « itinéraire pour la gare », « appelle le 01 23 45 67 89 ». ONNAÏA prépare le brouillon ; **c'est toi qui ouvres ta messagerie, ton agenda ou ton téléphone et qui envoies**. Elle n'a accès à aucun de tes comptes.

### Mini-applis
« Fais-moi un quiz sur les capitales », « un simulateur de prêt », « un jeu de calcul mental » : ONNAÏA écrit une petite application complète, la **teste toute seule** avant de te la montrer, et tu peux la modifier (« ajoute un chronomètre »), la relancer ou la télécharger. Elle tourne dans un espace isolé, sans accès à Internet ni à tes données.

### Missions
Pour un projet en plusieurs étapes (« organise un week-end à Lyon », « prépare mon déménagement »), ONNAÏA cherche les infos utiles et te remet un **dossier** : résumé, planning, budget et liste de choses à faire avec des cases à cocher.

### Exécuter du code et analyser des données
Sous un bloc de code Python ou JavaScript, « Exécuter » le lance **sur ton appareil**, dans un espace isolé. Joins un CSV ou un Excel et demande un graphique : ONNAÏA écrit le code, l'exécute et affiche le résultat.

### Mémoire, projets et personnalisation
ONNAÏA suit la conversation (tu peux répondre « oui », « plus court », « et en anglais ? »). Elle retient ce que tu lui dis d'important. Tu peux ranger tes conversations en **projets** (avec leurs notes et consignes), écrire des **instructions permanentes** et créer tes propres **assistants**, que tu peux partager par un simple lien.

---

## 2. Comment elle fonctionne

### Elle comprend le **sens**, pas les mots
Pour savoir ce que tu demandes vraiment (un texte, du code, un calcul, une image, une vidéo, une musique, un minuteur…), ONNAÏA compare le sens de ton message à des centaines d'exemples, et une petite IA rapide tranche en cas de doute. Même mal écrite, ta demande part au bon endroit. Exemple : « fais-moi un **prompt** pour une vidéo » te donne un texte, alors que « **crée** une vidéo » lance la création.

### Elle choisit la meilleure IA, dans cet ordre
1. **Ta clé perso** (si tu en as une) ;
2. les crédits de ton compte **Puter** (si connecté) ;
3. les IA gratuites partagées d'ONNAÏA.

À chaque demande, elle prend le modèle du bon niveau avec le meilleur compromis **qualité → rapidité → coût**. Si une IA tarde, une autre démarre en parallèle ; si une IA tombe en panne, elle passe à une autre **en silence**. Tes 👍 / 👎 lui apprennent quelles IA te répondent le mieux.

### Elle marche même sans IA
En **mode Local** (ou sans connexion), ONNAÏA répond seule sur ton appareil : calculs exacts, conversions, TVA, IMC, prêts, dates, heure dans le monde, dés, mots de passe, minuteurs, outils de texte. Et si ta limite de messages du jour est atteinte, elle passe toute seule en mode Local, puis revient au mode IA le lendemain.

### Ta vie privée
Conversations, mémoire, journal et créations restent **sur ton appareil**. Une clé perso ne quitte pas l'appareil quand c'est possible ; sinon elle transite par le relais le temps de l'appel, **sans être enregistrée**. Tu peux tout exporter ou tout effacer, et refuser la mesure d'audience anonyme.

---

## 3. Comment t'en servir

### Pour commencer
Ouvre l'application et écris, c'est tout. Pour avoir beaucoup plus de messages, **connecte Puter** (gratuit, sans carte bancaire) depuis l'écran d'accueil ou Réglages → Comptes et IA. Tu peux rester en invité ou créer un compte gratuit (ton adresse mail + un code à 6 chiffres, sans mot de passe).

### La barre d'écriture
`+` | ton message | micro | envoi. Le bouton **+** regroupe : nouvelle conversation, **Photo ou fichier**, **Assistant** (Onnaïa, Prof, Correcteur…) et **Mode Local**. Le micro dicte partout, iPhone compris. Tu peux coller une image ou glisser-déposer un fichier.

### Les modes (en mode expert)
Le bouton des **modes**, à côté de l'historique :
- **Réflexion** — ONNAÏA creuse chaque question : recherche sur Internet avec sources quand c'est factuel, réflexion de plusieurs IA quand il faut raisonner. Plus complet, plus lent (consomme davantage).
- **Studio de création** — image, vidéo et musique avec tous les réglages.
- **Réunion** — enregistrer, transcrire, faire le compte rendu.
- **Document** — rédiger et retoucher un long texte (Améliorer, Corriger, Raccourcir…).
- **Conversation vocale** — parle, ONNAÏA te répond à voix haute.
- **Comparer les IA** — plusieurs IA côte à côte, ou à l'aveugle (ton vote apprend au routeur).

### Les commandes « / »
Tape **/** au début d'un message : `/reflexion`, `/studio`, `/comparer`, `/image`, `/document`, `/vocal`, `/appli`, `/mission`, `/prompts`, ou le nom d'un assistant (`/prof`, `/correcteur`…). Pour imposer une IA : `/nvidia ta question` (ce message), `/groq` (toute la conversation), `/auto` (laisser choisir), `/ia` (voir la liste).

### Ajouter ta propre IA (facultatif)
Réglages → Comptes et IA → IA personnelles. Choisis un fournisseur (Groq, OpenRouter, Google, NVIDIA, Mistral, OpenAI, Anthropic, fal, Replicate… ou « Autre »), colle ta clé : ONNAÏA garde **tous** ses modèles et s'en sert en priorité (conversation, images, vidéos, musique, voix, transcription…). Ta clé reste sur ton appareil. « Tester mes IA » vérifie qu'elles répondent.

### Réglages utiles
- **Apparence** → *Mode expert* (fait apparaître les modes, le choix des modèles et les options du Studio), thème et clair/sombre, taille du texte.
- **Mémoire et voix** → choix de la voix de lecture.
- **Confidentialité et données** → tout exporter, tout effacer, transférer vers un autre appareil.
- **Aide et contact** → ce guide, et « Comment ONNAÏA fonctionne ».

### Installer ONNAÏA
Un bouton « Installer » apparaît sur l'écran d'accueil. Sur iPhone : Partager → « Sur l'écran d'accueil ». Sur Android : menu ⋮ → « Installer l'application ».

---

## 4. Mise en ligne (pour le dépôt)

Application 100 % statique (HTML / JS, ES Modules) sur **GitHub Pages** + un **Worker Cloudflare** (relais).

- **GitHub Pages** : mets à la racine tous les fichiers `.js` et `.mjs` (sauf `worker.js`), plus `index.html`, `manifest.json`, `sw.js`, les images (`logo.webp`, `avatar.webp`, icônes) et `LICENSE`. Settings → Pages → branche `main`, dossier `/ (root)`. (`README.md`, `.gitignore` et `tests/` ne sont pas utilisés par l'application.)
- **Cloudflare** : ton Worker → Edit code → colle `worker.js` → Deploy. **Version 22** (à redéployer, aucun nouveau secret).
- **Secrets du Worker** (Settings → Variables and Secrets, type *Secret*) : `ACCOUNT_ID`, `API_TOKEN` (Workers AI) ; `GROQ_API_KEY`, `OPENROUTER_API_KEY` ; `TAVILY_API_KEY` (ou `BRAVE_API_KEY`) pour la recherche web ; `ADMIN_TOKEN` (page `/admin`) ; `MAIL_URL` + `MAIL_SECRET` pour activer les comptes (code par mail). Sans une clé, le fournisseur correspondant est simplement ignoré.
- **Base D1** : Settings → Bindings → D1 database → variable **`DB`**. Les tables se créent toutes seules.
- **Origine** : le Worker n'accepte que `https://onnaia.github.io`. Pour un autre site (tests), ajoute `ALLOWED_ORIGINS`.
- **Mise à jour** : change le numéro de cache dans `sw.js` et `VERSION` dans `config.js`, puis redéploie le Worker.

### Page d'administration
`…/admin` + `ADMIN_TOKEN` : réussite et rapidité de chaque IA (7 jours), fréquentation et installations (anonymes), quotas de la bêta et réserves du mois, modèles mis de côté, téléchargement du journal et des avis. Tout est anonyme et purgé automatiquement.

### Conformité
ONNAÏA étant diffusée gratuitement au grand public en France (UE), seuls des services et modèles dont les conditions le permettent sont utilisés (voir les listes en tête de `worker.js` et dans `onnaia-corps.mjs`). Ces catalogues bougent vite : relis-les de temps en temps. Ces vérifications sont faites de bonne foi et ne remplacent pas un avis juridique.

---

## Licence

**© 2026 — Tous droits réservés.** ONNAÏA est un logiciel propriétaire : toute copie, modification, réutilisation ou redistribution, même partielle, est interdite sans l'accord écrit de l'auteur. Voir le fichier [`LICENSE`](LICENSE).
