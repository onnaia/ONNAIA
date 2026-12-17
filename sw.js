// Service worker d’ONNAÏA : l'application s'ouvre même sans connexion.
// Stratégie « réseau d'abord, avec délai » : la version en ligne est prise si elle répond en moins de 3 s ;
// sinon (réseau lent ou absent) la copie locale s'affiche aussitôt au lieu de faire attendre l'utilisateur.
// Après une mise à jour, change le numéro ci-dessous : l'ancienne copie est alors effacée.
const CACHE = "onnaia-v3.9.6";
const SHELL = ["./", "./index.html", "./app.js", "./droits.js", "./noyau.js", "./config.js", "./journal.js", "./stockage.js", "./video-niveau.js", "./medias.js", "./assistants.js", "./metiers.js", "./creations.js", "./reunion.js", "./reunion-audio.js", "./reunion-ui.js", "./agents.js", "./agents-mission.js", "./canevas.js", "./medias-onnaia.js", "./icones.js", "./actions.js", "./miniapps.js", "./transfert.js", "./fautes.js", "./execution.js", "./document.js", "./vocal.js", "./conversion.js", "./live.js", "./studio.js", "./compression.js", "./legal.js", "./guide.js", "./prompts.js", "./routeur-sens.js", "./routeur-modele.js", "./routage-exemples.js", "./onnaia-corps.mjs", "./onnaia-tools.js", "./accueil.js", "./alerte-espace.js", "./compte.js", "./espace.js", "./actions-ia.js", "./actions-message.js", "./adaptateur-cosmos.js", "./adaptateur-elevenlabs.js", "./adaptateur-fal.js", "./adaptateur-google.js", "./adaptateur-nvidia.js", "./adaptateur-replicate.js", "./adaptateur-stability.js", "./adaptateurs.js", "./affichage-messages.js", "./aides-adaptateurs.js", "./annuaire-ia.js", "./apparence.js", "./applis.js", "./assistants-ui.js", "./audience.js", "./barre-ecriture.js", "./bavardage.js", "./blocs-code.js", "./calcul-combien.js", "./calculs-locaux.js", "./catalogues-modeles.js", "./chargeur-outils.js", "./clics-messages.js", "./comparaison.js", "./comprendre.js", "./connexion.js", "./consentement.js", "./consignes.js", "./contexte-conversation.js", "./corps-base.js", "./corps-v12.js", "./creation-medias.js", "./decision-locale.js", "./demarrage-ia.js", "./demarrage.js", "./dictee.js", "./envoi.js", "./equipe-ia.js", "./erreurs-livraison.js", "./etat.js", "./examen-modeles.js", "./export-conversation.js", "./fichiers.js", "./flux-streaming.js", "./fonctions-perso.js", "./forcer-ia.js", "./historique.js", "./images.js", "./informateur-fichiers.js", "./installation.js", "./mains.js", "./memoire-souvenirs.js", "./memoire.js", "./menus.js", "./minuteurs.js", "./mise-en-page.js", "./modes.js", "./moteur-ia.js", "./navigation.js", "./niveaux-modeles.js", "./notifications.js", "./organes.js", "./outils-locaux.js", "./panneau-creations.js", "./pauses-ia.js", "./pieces-jointes.js", "./projets.js", "./prompts-ui.js", "./puter.js", "./qr.js", "./raccourcis.js", "./rapport.js", "./recherche-mission.js", "./reglages.js", "./relais-annuaire.js", "./rendu-markdown.js", "./routeur-mots-cles.js", "./sacoche.js", "./sauvegarde-conversations.js", "./studio-integration.js", "./style-image.js", "./taches.js", "./transcription.js", "./transfert-ui.js", "./transparence.js", "./transport-ia.js", "./utilitaires-texte.js", "./version-corps.js", "./visite.js", "./vocal-document.js", "./voix-onnaia.js", "./voix.js", "./manifest.json", "./logo.webp", "./avatar.webp", "./logo.png", "./avatar.png", "./icon-180.png", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", (e) => {
  // un fichier manquant (ex. une image) ne doit pas bloquer les autres
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: "reload" }))))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  // Jamais d'interception des appels vers les IA / API : seulement les fichiers de l'app
  if (r.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const reseau = fetch(r, { cache: "no-cache" }).then((res) => {
      if (res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(r, cp)); }
      return res;
    });
    const copie = await caches.match(r, { ignoreSearch: true });
    if (!copie) return reseau.catch(() => caches.match("./index.html"));
    // On attend le réseau au plus 3 s ; au-delà (réseau lent ou absent), la copie locale s'affiche.
    const delai = new Promise((ok) => setTimeout(() => ok(null), 3000));
    const res = await Promise.race([reseau.catch(() => null), delai]);
    return res || copie;
  })());
});
// Toucher une notification d’Onnaïa (réponse prête, routine, minuteur) rouvre l'appli
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => { for (const c of l) if ("focus" in c) return c.focus(); return self.clients.openWindow ? self.clients.openWindow("./") : null; }));
});
