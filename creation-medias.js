// creation-medias.js — Création d'images, de vidéos et de musique en arrière-plan avec les clés
// personnelles : course entre fournisseurs, retouche, réglages lus dans la phrase.
import {
  retoucherImagePerso,
  genererImagePerso,
  genererVideoPerso,
  genererMusiquePerso,
} from "./onnaia-corps.mjs";
import * as IMG from "./stockage.js";
import { reparerVideo } from "./video-niveau.js";
import * as JN from "./journal.js";
import { WORKER_URL } from "./config.js";
import {
  SON_MAX,
  VIDEO_MAX,
  candidatOnnaia,
  dureeDemandee,
  lancerMontageOnnaia,
  lancerOnnaia,
  lancerSonOnnaia,
  onnaiaMediaDispo,
  onnaiaMontageDispo,
  suivreOnnaia,
} from "./medias-onnaia.js";
import { render, say } from "./affichage-messages.js";
import { audCompte } from "./audience.js";
import { S, st } from "./etat.js";
import { FR_RE, enAnglais, genImage } from "./images.js";
import { nm } from "./memoire.js";
import { cfCaps, cfV, nx } from "./moteur-ia.js";
import { notifier } from "./notifications.js";
import { noterLent, pauseActive, pauseSpe, persoPour, raisonIndispo, reussiSpe } from "./pauses-ia.js";
import { limite } from "./puter.js";
import { cur0, save } from "./sauvegarde-conversations.js";
import { vivant, wait } from "./taches.js";

// Retouche par IA disponible ? (relais v7, Cloudflare configuré, modèle présent au catalogue vérifié)
export const recreationDispo = () => cfV >= 4; /* 3.7.2 : photo décrite puis recréée (gratuit) */
export const retoucheDispo = () => {
  if (!(cfV >= 7 && cfCaps.retouche)) return false;
  const c = S.g("cat", null),
    l = c && c.d && c.d.cloudflare;
  return !Array.isArray(l) || !l.length || l.includes("@cf/runwayml/stable-diffusion-v1-5-img2img");
};

export const audioDispo = () => {
  if (!(cfV >= 7 && cfCaps.audio)) return false;
  const c = S.g("cat", null),
    l = c && c.d && c.d.cloudflare;
  return !Array.isArray(l) || !l.length || l.includes("@cf/openai/whisper-large-v3-turbo");
};

export const RETOUCHE_RE =
  /^(?:peux[- ]tu |tu peux )?(?:modifie|transforme|change|ajoute|retire|enleve|supprime|mets|rends|remplace|colorie|stylise|fais[- ]en|transforme[- ]la|transforme[- ]le|transforme[- ]les|refais)\b/;

// 3.7.2 : la retouche directe d'une photo (img2img) est refusée par Cloudflare sur le compte gratuit (vérifié : « not allowed »).
// Solution gratuite et honnête : une IA de vision décrit la photo, puis une NOUVELLE image est créée d'après cette description
// et la modification demandée. On le dit clairement : ce n'est pas la même photo retouchée, de petits détails changent.
const REFUS_RETOUCHE = "retouche_refus";
export const retoucheDirecteRefusee = () => Date.now() - (+S.g(REFUS_RETOUCHE, 0) || 0) < 24 * 3600e3;
export async function decrirePourRecreer(dataUrl) {
  const Q =
    "Describe this image in English for an image generator, in one detailed paragraph: main subject, action, setting, colors, lighting, framing and style (photo or drawing). Reply with the paragraph only.";
  // Vérifié avec le vrai relais (09/12/2026) : Gemma 4 décrit juste et coûte bien moins cher ; Qwen, plus détaillé, en secours ;
  // Moondream (action « vision ») répond souvent vide.
  const message = [{ role: "user", content: [{ type: "text", text: Q }, { type: "image_url", image_url: { url: dataUrl } }] }];
  const essais = [
    { model: "@cf/google/gemma-4-26b-a4b-it", messages: message },
    { model: "@cf/qwen/qwen3.8-27b", messages: message },
    { action: "vision", image: dataUrl, question: Q },
  ];
  let der = null;
  for (const corps of essais) {
    try {
      const r = await limite(
        fetch(WORKER_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) }),
        60000,
      );
      const j = await r.json().catch(() => ({}));
      const t = String(j.response || j.reply || j.texte || (j.result && j.result.response) || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/\s+/g, " ").trim();
      if (r.ok && t.length >= 20) return t.slice(0, 700);
      der = new Error(j.error || "description vide");
    } catch (e) {
      der = e;
    }
  }
  throw der || new Error("description impossible");
}
export const NOTE_RECREATION =
  "Voici une nouvelle image créée d'après ta photo et ta demande. En version gratuite, Onnaïa ne peut pas modifier directement la photo : elle la décrit puis recrée l'image, donc de petits détails peuvent changer. Pour une vraie retouche de la photo, ajoute une clé perso qui sait retoucher (par exemple OpenAI) dans Réglages.";
async function recreerDepuisPhoto(c, att, raw, tok) {
  wait("Onnaïa regarde ta photo puis crée la nouvelle version… (15 à 40 s)");
  let desc = "";
  try {
    desc = await decrirePourRecreer(att.img);
  } catch (e) {
    JN.log("retouche_echec", { via: "description", msg: String((e && e.message) || e).slice(0, 120) });
  }
  if (!vivant(tok)) return;
  if (!desc) {
    say(c, {
      p: "local",
      err: 1,
      c: "⚠️ Je ne peux pas modifier cette photo en version gratuite, et je n'ai pas réussi à la décrire pour en créer une nouvelle version. Décris-moi l'image que tu veux : je la crée pour toi.",
    });
    return;
  }
  JN.log("route", { via: "retouche_recreation" });
  await genImage(c, raw, tok, { base: desc, note: NOTE_RECREATION });
}

export async function retoucheIA(c, att, raw, tok) {
  wait("Retouche de l'image… (10 à 40 s)");
  // Clé perso qui sait retoucher (gpt-image, DALL·E 2…) : en premier, elle comprend le français et garde mieux la photo
  for (const { p, m, k } of persoPour("retouche")) {
    const t0 = Date.now();
    try {
      const bl = await (await fetch(att.img)).blob(),
        fic = new File([bl], "photo.png", { type: bl.type || "image/png" });
      const u = await retoucherImagePerso({
        url: p.url,
        apiKey: p.apiKey,
        model: m,
        image: fic,
        prompt: raw,
        fetchFn: (...x) => fetch(...x),
      });
      if (!vivant(tok)) return;
      audCompte("images");
      const id = await IMG.garder(u);
      JN.log("retouche_ok", { via: "perso", nom: p.nom, modele: m, ms: Date.now() - t0 });
      say(c, {
        p: "local",
        c: "Voici l'image retouchée.",
        img: u,
        imgId: id,
        prompt: raw,
        imgIA: { modele: m, fournisseur: p.nom + " (ta clé)", retouche: true },
      });
      return;
    } catch (e) {
      pauseSpe(k, e);
      JN.log("retouche_echec", {
        via: "perso",
        nom: p.nom,
        msg: String((e && e.message) || e).slice(0, 120),
      });
    }
  }
  if (retoucheDirecteRefusee() || !retoucheDispo()) return recreerDepuisPhoto(c, att, raw, tok);
  const pEn = await enAnglais(raw);
  if (!vivant(tok)) return;
  try {
    // 3.9.2 : la retouche gratuite (Flux 2) prend la photo en référence à 512 px au plus ; la sortie garde ses proportions
    const PJ = await import("./pieces-jointes.js");
    const bl0 = await (await fetch(att.img)).blob(),
      ref = await PJ.shrink(new File([bl0], "photo", { type: bl0.type || "image/jpeg" }), 512),
      dims = await PJ.dimensionsImage(att.img);
    const r = await limite(
      fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retouche",
          image: ref,
          ...dims,
          prompt: pEn,
          traduit: pEn !== raw || !FR_RE.test(raw),
        }),
      }),
      90000,
    );
    const j = await r.json().catch(() => ({}));
    if (!vivant(tok)) return;
    if (!r.ok || !j.image) {
      // Retouche directe impossible (refusée, modèle retiré, panne) : nouvelle image d'après la photo ; le quota atteint reste signalé tel quel
      if (r.status !== 429 && r.status !== 401) {
        if (r.status === 403 || j.kind === "modele_indisponible") S.s(REFUS_RETOUCHE, Date.now());
        JN.log("retouche_echec", { msg: "retouche directe impossible (" + (j.kind || r.status) + ") : recréation" });
        return recreerDepuisPhoto(c, att, raw, tok);
      }
      throw new Error(j.error || "HTTP " + r.status);
    }
    audCompte("images");
    const id = await IMG.garder(j.image);
    say(c, {
      p: "local",
      c: "Voici l'image retouchée.",
      img: j.image,
      imgId: id,
      prompt: raw,
      imgIA: {
        modele: "@cf/black-forest-labs/flux-2-klein-4b",
        fournisseur: "Cloudflare",
        traduit: pEn !== raw,
        retouche: true,
      },
    });
    JN.log("retouche_ok", {});
  } catch (e) {
    JN.log("retouche_echec", { msg: String((e && e.message) || e).slice(0, 120) });
    if (vivant(tok))
      say(c, {
        p: "local",
        err: 1,
        c: "⚠️ Je n'ai pas pu retoucher cette image pour le moment. Réessaie dans quelques instants, ou décris simplement ce que tu veux savoir sur la photo.",
      });
  }
}

// ---------- Vidéo et musique (clés perso) : lancées tout de suite, en arrière-plan, avec une note sur la consommation ----------
// Réglages lus dans la phrase. Rien n'est imposé : ce qui n'est pas demandé reste au choix du fournisseur (ses valeurs par défaut).
function reglagesPhrase(raw) {
  const s = nm(raw),
    R = {};
  let m;
  if ((m = s.match(/\b(\d{1,3})\s*(?:s|sec|secondes?)\b/))) R.duree = +m[1];
  else if ((m = s.match(/\b(\d{1,2})\s*(?:min|minutes?)\b/))) R.duree = +m[1] * 60;
  if (/\b(vertical|verticale|portrait|tiktok|story|stories|reel|reels|short|shorts|9\s*[:\/]\s*16)\b/.test(s))
    R.format = "9:16";
  else if (/\b(horizontal|horizontale|paysage|youtube|cinema|cinematographique|16\s*[:\/]\s*9)\b/.test(s))
    R.format = "16:9";
  else if (/\b(carre|carree|1\s*[:\/]\s*1)\b/.test(s)) R.format = "1:1";
  if ((m = s.match(/\b(256|480|720|1080)\s*p\b/))) R.qualite = +m[1];
  else if (/\b(full hd|haute definition)\b/.test(s)) R.qualite = 1080;
  if ((m = s.match(/\b(\d{1,2})\s*(?:fps|images? par seconde|i\/s)\b/))) R.fps = +m[1];
  if (/\b(sans (son|bruit|musique|audio)|muette?s?)\b/.test(s)) R.son = false; // 3.9.1 : vidéo d’Onnaïa sans bande son
  if ((m = String(raw).match(/(?:à éviter|a eviter|évite|evite)\s*:\s*([^.\n]{2,160})/i)))
    R.eviter = m[1].trim();
  return R;
}

const NOTE_MEDIA =
  "_Création vidéo : opération gourmande en quotas et crédits de ta clé. Garde l'appli ouverte pendant la création._";

export const MARQUE_IA = (m) =>
  /veo|imagen|lyria|gemini/i.test(m)
    ? " Elle contient un filigrane invisible SynthID (Google) qui signale une création par IA."
    : /^cosmos\//i.test(m)
      ? " Le fournisseur peut y ajouter un filigrane invisible qui signale une création par IA."
      : "";

export function texteReglages(R) {
  const l = [];
  if (R.duree) l.push(R.duree + " s");
  if (R.format) l.push({ "9:16": "vertical", "16:9": "horizontal", "1:1": "carré" }[R.format] || R.format);
  if (R.qualite) l.push(R.qualite + "p");
  if (R.fps) l.push(R.fps + " images/s");
  if (R.son === false) l.push("sans son");
  return l.join(" · ");
}

// Musique : seulement les fournisseurs qu’Onnaïa sait vraiment faire jouer (journal 3.6 : modèles de voix Pollinations essayés pour rien)
export const MUSIQUE_OK = /generativelanguage\.googleapis|api\.replicate\.com|fal\.(run|ai)|elevenlabs\.io/;

// 3.6.2 : jamais plus de 2 demandes à la fois chez Pollinations (son compte en accepte 5, demandes coupées comprises)
export const satureP = (p) =>
  /pollinations/i.test(String((p && p.url) || "")) &&
  ((globalThis.__nxOccupation && globalThis.__nxOccupation("gen.pollinations.ai")) || 0) >= 2;

// 3.6.2 : avis sur les créations (studio et chat) : une IA qui fait des images ratées recule dans le classement
const AVIS_CREA = (() => {
  try {
    return S.g("avis_crea", {}) || {};
  } catch {
    return {};
  }
})();

export function cleCrea(fourn, modele) {
  let f = String(fourn || "")
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .trim();
  if (f === "onnaia" || f === "onnaia gratuit") f = "cloudflare";
  return (
    f +
    "|" +
    String(modele || "")
      .toLowerCase()
      .trim()
  );
}

export const cleVia = (v) => {
  const p = String(v || "").split(" · ");
  return cleCrea(p[0], p.slice(1).join(" · "));
};

export function noterAvisCrea(cle, val, avant) {
  if (!cle || cle === "|") return;
  const x = AVIS_CREA[cle] || (AVIS_CREA[cle] = { b: 0, m: 0 });
  if (avant === 1) x.b = Math.max(0, x.b - 1);
  if (avant === -1) x.m = Math.max(0, x.m - 1);
  if (val === 1) x.b++;
  if (val === -1) x.m++;
  try {
    S.s("avis_crea", AVIS_CREA);
  } catch {}
  JN.log("avis_creation", { cle, bon: x.b, mauvais: x.m });
}

export const scoreCrea = (cle) => {
  const x = AVIS_CREA[cle];
  return x ? x.b - x.m : 0;
};

export function candidatsMedia(type, avecImage, tous = false) {
  const l = persoPour(type, tous),
    perso = type === "musique" ? l.filter((x) => MUSIQUE_OK.test(x.p.url || "")) : l;
  // 3.8.0 : Onnaïa crée aussi vidéo et musique (relais v18, Modal), après les clés perso ; photo de départ comprise
  return (type === "video" || type === "musique") && onnaiaMediaDispo(cfV, cfCaps)
    ? [...perso, candidatOnnaia(type)]
    : perso;
}

export function proposerMedia(c, type, raw, image = null) {
  const cands = candidatsMedia(type, !!image);
  // Une clé sait le faire mais vient d'échouer : on dit d'où vient le problème (clé, offre du fournisseur ou modèle), pas « ajoute une clé »
  if (!cands.length) {
    const ri = raisonIndispo(type);
    if (ri) {
      JN.log("media_indispo", { sorte: type, raison: ri.slice(0, 200) });
      say(c, { p: "local", err: 1, c: ri });
      return;
    }
  }
  if (!cands.length) {
    say(c, {
      p: "local",
      c:
        type === "video"
          ? "Pour créer une **vidéo**" +
            (image ? " à partir de ta photo" : "") +
            ", il faut une clé d'IA qui sait en faire : par exemple **NVIDIA** (Cosmos, clé d'essai gratuite" +
            (image ? ", mais elle ne sait pas encore animer une photo" : "") +
            "), **Google Gemini** avec un compte payant (Veo), **OpenAI** (Sora), **fal** ou **Replicate**. Ajoute-la dans Réglages → Connexions IA → Ajouter une IA : Onnaïa s'en servira toute seule."
          : "Pour créer une **musique**, il faut une clé d'IA qui sait en faire : par exemple **Google Gemini** avec un compte payant (Lyria), **fal**, **Replicate** ou **ElevenLabs**. Ajoute-la dans Réglages → Connexions IA → Ajouter une IA : Onnaïa s'en servira toute seule.",
    });
    return;
  }
  lancerMedia(c, { type, raw, cands, R: reglagesPhrase(raw), image });
}

// Création en arrière-plan (utilisée aussi par le studio) : la première clé qui réussit, les autres en secours. -> {blob, via, modele} ou erreur.
// COURSE ENTRE CRÉATEURS D'IMAGES (3.5.1) : le 1er démarre ; s'il n'a rien rendu au bout de 20 s, ou dès qu'il échoue, le suivant
// démarre SANS arrêter le précédent. La première image arrivée gagne, les autres sont arrêtées. Le bouton stop arrête tout.
// voies : [{ f(signal) -> résultat, echec(err, ms) }]. Les vidéos ne font pas la course (trop coûteuses) : une seule à la fois.
export function courseCreation(voies, { delai = 20000, signal = null, maxMs = 180000 } = {}) {
  return new Promise((ok, ko) => {
    let i = 0,
      fini = false,
      enCours = 0,
      derniere = null,
      tnext = null;
    const ctrls = [];
    const fin = (r, e) => {
      if (fini) return;
      fini = true;
      clearTimeout(tmax);
      clearTimeout(tnext);
      for (const c of ctrls)
        try {
          c.abort();
        } catch {}
      r ? ok(r) : ko(e || derniere || new Error("aucune IA disponible"));
    };
    const tmax = setTimeout(() => fin(null, new Error("aucune IA n'a rendu d'image à temps")), maxMs);
    if (signal) {
      if (signal.aborted) {
        fin(null, Object.assign(new Error("arrêté"), { arrete: true }));
        return;
      }
      signal.addEventListener(
        "abort",
        () => fin(null, Object.assign(new Error("arrêté"), { arrete: true })),
        { once: true },
      );
    }
    const lances = [];
    const suivant = () => {
      if (fini) return;
      clearTimeout(tnext);
      if (i >= voies.length) {
        if (!enCours) fin(null);
        return;
      }
      const v = voies[i++];
      if (v.saute && v.saute()) {
        suivant();
        return;
      } // mise de côté entre-temps (ex. quota de ce fournisseur constaté juste avant) : pas d'appel
      if (v.differe && !v.attendu && enCours > 0) {
        v.attendu = true;
        i--;
        tnext = setTimeout(suivant, 40000);
        return;
      } // 3.6.2 : mal notée : on laisse 40 s de plus aux autres
      const c = new AbortController();
      ctrls.push(c);
      enCours++;
      const t0 = Date.now(),
        x = { v, t0, fini: false };
      lances.push(x);
      tnext = setTimeout(suivant, delai);
      Promise.resolve()
        .then(() => v.f(c.signal))
        .then(
          (r) => {
            enCours--;
            x.fini = true;
            if (!fini) {
              for (const y of lances)
                if (!y.fini && y !== x && Date.now() - y.t0 >= delai) {
                  try {
                    y.v.lent && y.v.lent();
                  } catch {}
                }
              fin({ ...r, ms: Date.now() - t0 });
            }
          },
          (e) => {
            enCours--;
            x.fini = true;
            if (fini || c.signal.aborted) return;
            derniere = e;
            try {
              v.echec && v.echec(e, Date.now() - t0);
            } catch {}
            suivant();
          },
        );
    };
    suivant();
  });
}

export const versBlob = async (x) => (x instanceof Blob ? x : await (await fetch(x)).blob());

// ---------- Vidéo et musique par Onnaïa (3.8.0) : préparation par une IA gratuite, lancement, suivi ----------
const demanderIA = async (consigne) =>
  (await nx.recevoirAutonome({ texte: consigne, enLigne: navigator.onLine, sansCache: true })).texte;

async function creerOnnaia({ type, prompt, R, image, signal, surProgres, surInfo }) {
  const l = await lancerOnnaia({ type, prompt, R, image, workerUrl: WORKER_URL, demanderIA, signal });
  if (surInfo) surInfo(l);
  return await suivreOnnaia({ id: l.id, workerUrl: WORKER_URL, signal, surAttente: () => surProgres && surProgres(null) });
}

/** Au démarrage : les créations d’Onnaïa encore en cours (appli fermée pendant l'attente) reprennent leur suivi. */
export function reprendreCreationsOnnaia() {
  for (const c of st.convs || [])
    for (const o of c.m || []) if (o.onnaiaJob && !o.mediaId) suivreMessage(c, o, o.onnaiaJob);
}

// infos = {id, niveau, plans, minutes, modele, sorte?} ; met à jour le message pendant l'attente, puis y pose le fichier
// sorte : « son » (ajouter le son à une vidéo) ou « monter » (monter plusieurs vidéos), sinon création classique
function texteAttente(o, j) {
  const nomT = j.type === "video" ? "vidéo" : "musique";
  const quoi =
    j.sorte === "son"
      ? "Ajout du son à ta vidéo en cours (" + j.modele + ")… "
      : j.sorte === "monter"
        ? "Montage de tes " + j.plans + " vidéos en cours… "
        : "Création de ta " + nomT + " en cours (" + j.modele + (j.plans > 1 ? ", " + j.plans + " plans enchaînés" : "") + ")… ";
  return (
    quoi +
    Math.round((Date.now() - j.t0) / 60000) +
    " min sur environ " +
    j.minutes +
    ".\n\n_Création par Onnaïa. Tu peux continuer à utiliser Onnaïa, ou fermer l'appli : la création continue et apparaîtra ici._"
  );
}

async function suivreMessage(c, o, j) {
  try {
    const blob = await suivreOnnaia({
      id: j.id,
      workerUrl: WORKER_URL,
      depuis: j.t0,
      surAttente: () => {
        o.c = texteAttente(o, j);
        if (cur0() === c) render();
      },
    });
    await poserMedia(c, o, { blob, via: "Onnaïa", modele: j.modele, sorte: j.sorte }, j.type, j.t0, j.prompt, { limite60: j.limite60 });
  } catch (e) {
    o.err = 1;
    o.c = echecTravail(j) + String((e && e.message) || e).slice(0, 200) + ".";
    delete o.onnaiaJob;
    save();
    if (cur0() === c) render();
  }
}

export async function creerMedia({
  type,
  prompt,
  cands,
  R = {},
  image = null,
  surProgres = null,
  surInfo = null,
  signal = null,
}) {
  let raison = "";
  if (type === "image") {
    const r = await courseCreation(
      cands.map(({ p, m, k }) => ({
        cle: cleCrea(p.nom, m),
        saute: () => !!pauseActive(k) || satureP(p),
        lent: () => noterLent(k),
        f: async (sig) => {
          const u = await genererImagePerso({
            url: p.url,
            apiKey: p.apiKey,
            model: m,
            prompt,
            reglages: R,
            fetchFn: (...x) => fetch(...x),
            signal: sig,
            timeoutMs: 150000,
          });
          reussiSpe(k);
          return { blob: await versBlob(u), via: p.nom, modele: m };
        },
        echec: (e, ms) => {
          pauseSpe(k, e);
          JN.log("creation_echec", {
            sorte: type,
            nom: p.nom,
            modele: m,
            ms,
            msg: String((e && e.message) || e).slice(0, 300),
          });
        },
      })),
      { signal },
    );
    JN.log("creation_ok", {
      sorte: type,
      nom: r.via,
      modele: r.modele,
      ms: r.ms,
      reglages: texteReglages(R) || undefined,
    });
    return r;
  }
  for (const { p, m, k } of cands) {
    if (signal && signal.aborted) break;
    const t0 = Date.now();
    let modeleReel = m; // Onnaïa : le modèle n'est connu qu'au lancement (niveau rapide ou qualité)
    try {
      const brut = p.onnaia
        ? await creerOnnaia({ type, prompt, R, image, signal, surProgres, surInfo: (l) => ((modeleReel = l.modele), surInfo && surInfo(l)) })
        : type === "video"
          ? await genererVideoPerso({
              url: p.url,
              apiKey: p.apiKey,
              model: m,
              prompt,
              reglages: { ...R, ...(image ? { image } : {}) },
              fetchFn: (...x) => fetch(...x),
              surProgres,
              signal,
            })
          : await genererMusiquePerso({
              url: p.url,
              apiKey: p.apiKey,
              model: m,
              prompt,
              reglages: R,
              fetchFn: (...x) => fetch(...x),
            });
      let blob = await versBlob(brut),
        illisible = false;
      if (!p.onnaia) reussiSpe(k);
      JN.log("creation_ok", {
        sorte: type,
        nom: p.nom,
        modele: m,
        ms: Date.now() - t0,
        reglages: texteReglages(R) || undefined,
      });
      if (type === "video") {
        const rep = await reparerVideo(blob); // 3.9.6 : en-tête H.264 annonçant un niveau 6.x (refusé par l'iPhone) corrigé
        if (rep !== blob) JN.log("video_reparee", { taille: blob.size });
        blob = rep;
        /* 3.6.1 : vidéo que le téléphone ne sait pas lire (VP9 de Cosmos sur iPhone) : convertie sur l'appareil */ try {
          const CV = await import("./conversion.js"),
            t1 = Date.now(),
            cv = await CV.videoLisible(blob, { signal });
          if (cv.converti)
            JN.log("video_convertie", { ms: Date.now() - t1, avant: blob.size, apres: cv.blob.size });
          if (cv.illisible) JN.log("video_illisible", { raison: cv.raison });
          blob = cv.blob;
          illisible = !!cv.illisible;
        } catch {}
      }
      return { blob, via: p.nom, modele: modeleReel, illisible };
    } catch (e) {
      raison = String((e && e.message) || e).slice(0, 300);
      if (!p.onnaia) pauseSpe(k, e); // Onnaïa : réserve du jour gérée par le relais
      JN.log("creation_echec", {
        sorte: type,
        nom: p.nom,
        modele: m,
        ms: Date.now() - t0,
        msg: raison,
        essais: e && e.essais ? e.essais.join(" | ") : undefined,
      });
      if (/^cosmos\//.test(m) && type === "video" && !(e && e.fermeNVIDIA))
        raison =
          "le service vidéo gratuit de NVIDIA (Cosmos, expérimental) ne répond pas comme prévu — " + raison;
    }
  }
  throw new Error(raison || "aucune IA disponible");
}

const echecTravail = (j) =>
  j.sorte === "son"
    ? "Le son n'a pas pu être ajouté : "
    : j.sorte === "monter"
      ? "Le montage n'a pas pu être fait : "
      : "La " + (j.type === "video" ? "vidéo" : "musique") + " n'a pas pu être créée : ";

// Pose le fichier créé dans le message (chat), avec la phrase de fin et la notification.
async function poserMedia(c, o, r, type, t0, prompt, R = {}) {
  // 3.9.6 : aussi pour les vidéos reprises après un redémarrage, les ajouts de son et les montages
  const blob = r.blob && /^video\//.test(r.blob.type || "") ? await reparerVideo(r.blob) : r.blob;
  if (blob !== r.blob) JN.log("video_reparee", { taille: blob.size });
  const id = await IMG.garder(blob),
    img = /^image\//.test(blob.type || "");
  if (img) {
    o.img = URL.createObjectURL(blob);
    o.imgId = id;
    o.prompt = prompt;
    o.imgIA = { modele: r.modele, fournisseur: r.via + " (ta clé)" };
  } else {
    o.media = type === "video" ? "video" : "audio";
    o.mediaId = id || undefined;
    o.mediaSrc = URL.createObjectURL(blob);
    o.mediaIA = { modele: r.modele, via: r.via, sorte: r.sorte || undefined };
  }
  delete o.onnaiaJob;
  delete o.err;
  o.studio = { type, prompt, R };
  const min = Math.round((Date.now() - t0) / 60000);
  o.c =
    (r.sorte === "monter"
      ? "Voici ton film, monté par **Onnaïa**"
      : r.sorte === "son"
        ? "Voici ta vidéo avec son, créé par **Onnaïa** (" + r.modele + ")"
        : (type === "video" ? "Voici ta vidéo" : "Voici ta musique") +
          (r.via === "Onnaïa" ? ", créée par **Onnaïa** (" + r.modele + ")" : ", créée avec ta clé **" + r.via + " · " + r.modele + "**")) +
    " en " +
    (min >= 2 ? min + " min" : Math.round((Date.now() - t0) / 1000) + " s") +
    "." +
    (r.sorte === "monter" ? "" : MARQUE_IA(r.modele)) +
    (id ? "" : " (Trop lourde pour être gardée sur l'appareil : télécharge-la.)") +
    // 3.9.1 (grande simulation) : la limite de 60 s, dite pendant l'attente, disparaissait du message final
    (R.limite60 && type === "video"
      ? "\n\n_Une vidéo dure 60 s au plus : celle-ci fait 60 s. Pour un film plus long, crée plusieurs vidéos puis utilise « Monter mes vidéos » dans Mes créations._"
      : "") +
    (r.illisible
      ? "\n\n_Ton téléphone ne sait pas lire ce format vidéo ici : touche « Télécharger », puis ouvre le fichier avec l'appli VLC (gratuite)._"
      : "");
  JN.log("media_ok", { type, sorte: r.sorte, via: r.via + " · " + r.modele, ms: Date.now() - t0 });
  /* 3.9.0 : la vidéo ou la musique est aussi rangée dans « Mes créations » (gardée même si la conversation est effacée) */
  if (id && !img)
    import("./panneau-creations.js")
      .then((P) =>
        P.artefactMedia(c, type === "video" ? "video" : "musique", prompt, id, null, o, r.sorte === "son" ? "Son ajouté" : r.sorte === "monter" ? "Montage" : null),
      )
      .catch(() => {});
  try {
    notifier("Onnaïa a terminé", r.sorte === "monter" ? "Ton film est prêt" : type === "video" ? "Ta vidéo est prête" : "Ta musique est prête");
  } catch {}
  save();
  if (cur0() === c) render();
}

function lancerMedia(c, at) {
  const nomT = at.type === "video" ? "vidéo" : "musique",
    rg = texteReglages(at.R || {}),
    parOnnaia = at.cands[0] && at.cands[0].p.onnaia,
    tropLong = parOnnaia && at.type === "video" && Math.max(+(at.R || {}).duree || 0, dureeDemandee(at.raw) || 0) > VIDEO_MAX,
    note = parOnnaia
      ? "_Création par Onnaïa : je prépare la demande…_" +
        (tropLong
          ? "\n\n_Une vidéo dure 60 s au plus : je fais 60 s. Pour un film plus long, crée plusieurs vidéos puis utilise « Monter mes vidéos » dans Mes créations._"
          : "")
      : at.type === "video"
        ? NOTE_MEDIA
        : "_Création musicale : opération gourmande en quotas et crédits de ta clé._";
  say(c, {
    p: "local",
    c:
      "Création de ta " +
      nomT +
      " en cours" +
      (rg ? " (" + rg + ")" : "") +
      "… Tu peux continuer à utiliser Onnaïa : elle apparaîtra ici.\n\n" +
      note,
  });
  const o = c.m[c.m.length - 1],
    t0 = Date.now();
  let job = null; // création par Onnaïa : numéro gardé dans le message (reprise après un redémarrage)
  JN.log("media_debut", { type: at.type, reglages: rg || undefined, image: !!at.image });
  (async () => {
    try {
      const r = await creerMedia({
        type: at.type,
        prompt: at.raw,
        cands: at.cands,
        R: at.R,
        image: at.image,
        surInfo: (l) => {
          job = { ...l, type: at.type, t0, prompt: at.raw, limite60: tropLong || undefined };
          o.onnaiaJob = job;
          o.c = texteAttente(o, job);
          save();
          if (cur0() === c) render();
        },
        surProgres: (pc) => {
          o.c = job
            ? texteAttente(o, job)
            : "Création de ta " +
              nomT +
              " en cours…" +
              (pc != null ? " " + Math.round(pc) + " %" : "") +
              " (" +
              Math.round((Date.now() - t0) / 1000) +
              " s)\n\n" +
              note;
          if (cur0() === c) render();
        },
      });
      await poserMedia(c, o, r, at.type, t0, at.raw, at.R || {});
    } catch (e) {
      o.err = 1;
      delete o.onnaiaJob;
      const ri = raisonIndispo(at.type);
      o.c =
        "La " +
        nomT +
        " n'a pas pu être créée : " +
        String((e && e.message) || e).slice(0, 200) +
        "." +
        (ri ? "\n\n" + ri : at.cands.length > 1 ? " Tes autres clés ont échoué aussi." : "");
      save();
      if (cur0() === c) render();
    }
  })();
}

// ---------- « Ajouter le son » et « Monter mes vidéos » (3.9.1, relais v20) ----------
export const sonDispo = () => onnaiaMontageDispo(cfV, cfCaps);
// Phrase (normalisée : minuscules, sans accents) qui demande un son pour la vidéo jointe
export const SON_VIDEO_RE =
  /\b(ajoute|rajoute|mets?|met|cree|genere|fais|fait|donne|colle|pose|invente|compose)[a-z]*\b[^.?!]{0,50}\b(son|sons|bruit|bruits|bruitage|bruitages|ambiance|bande son|musique|voix|dialogue|doublage)\b|\bsonoris|\bbruite/;
const PAS_SON_RE = /\b(resum|transcri|analys|explique|decri|traduis|sous titre|que dit|qu est ce|plus fort|moins fort|baisse|coupe le son|enleve le son|retire le son)/;
export const demandeSonVideo = (n) => SON_VIDEO_RE.test(n) && !PAS_SON_RE.test(n);

// Lance un travail d’Onnaïa sur des vidéos de l'utilisateur (envoi, puis suivi comme une création) dans la conversation c.
function travailOnnaia(c, { sorte, prompt, debut, lancer }) {
  say(c, { p: "local", c: debut + "\n\n_Envoi de la vidéo au serveur d’Onnaïa…_" });
  const o = c.m[c.m.length - 1],
    t0 = Date.now();
  JN.log("media_debut", { type: "video", sorte });
  (async () => {
    try {
      const l = await lancer();
      const job = { ...l, type: "video", t0, prompt };
      o.onnaiaJob = job;
      o.c = texteAttente(o, job);
      save();
      if (cur0() === c) render();
      await suivreMessage(c, o, job);
    } catch (e) {
      o.err = 1;
      o.c = echecTravail({ sorte, type: "video" }) + String((e && e.message) || e).slice(0, 200) + ".";
      JN.log("creation_echec", { sorte, nom: "Onnaïa", msg: String((e && e.message) || e).slice(0, 300) });
      save();
      if (cur0() === c) render();
    }
  })();
}

/** Chat : vidéo jointe + « ajoute le bruit de la pluie » → même image, nouvelle bande son (20 s / 20 Mo au plus). */
export function ajouterSonVideo(c, att, raw) {
  const f = att && att.file;
  if (!f) return;
  if (f.size > SON_MAX.octets || (+att.duree || 0) > SON_MAX.secondes + 0.5) {
    say(c, {
      p: "local",
      c:
        "Pour ajouter le son, la vidéo doit faire **20 s et 20 Mo au plus** (la tienne : " +
        ((+att.duree || 0) > 0 ? Math.round(att.duree) + " s, " : "") +
        Math.round(f.size / 1e6) +
        " Mo). Coupe-la un peu avant de la joindre.",
    });
    return;
  }
  travailOnnaia(c, {
    sorte: "son",
    prompt: raw,
    debut: "Ajout du son à ta vidéo… L'image reste la même ; s'il y avait déjà un son, il est remplacé.",
    lancer: () => lancerSonOnnaia({ blob: f, demande: raw, workerUrl: WORKER_URL, demanderIA }),
  });
}

/** « Monter mes vidéos » : items = [{blob, titre, duree?, debut?, fin?}] dans l'ordre choisi. debut/fin (s) découpent le clip. */
export function monterVideos(c, items) {
  const dureeClip = (x) => { const d = +x.duree || 0; const fin = x.fin == null ? d : +x.fin; return Math.max(0, fin - (+x.debut || 0)); };
  const duree = items.reduce((s, x) => s + dureeClip(x), 0);
  const decoupes = items.some((x) => (+x.debut || 0) > 0.05 || x.fin != null)
    ? items.map((x) => ({ debut: +x.debut || 0, fin: x.fin == null ? null : +x.fin }))
    : null;
  travailOnnaia(c, {
    sorte: "monter",
    prompt: "Montage : " + items.map((x) => x.titre || "vidéo").join(" + ").slice(0, 300),
    debut: "Montage de tes " + items.length + " vidéos dans l'ordre choisi, avec un fondu entre chacune…",
    lancer: () => lancerMontageOnnaia({ blobs: items.map((x) => x.blob), decoupes, duree, workerUrl: WORKER_URL }),
  });
}
