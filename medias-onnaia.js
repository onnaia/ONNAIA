// medias-onnaia.js — Vidéo et musique créées par Onnaïa elle-même, sans clé perso : relais → application Modal.
// Vidéo (3.9.1) : LTX-2.5, image ET son créés ensemble, un seul niveau. Plans de 10 s au plus ; au-delà (jusqu'à 60 s),
//   chaque plan part de la dernière image du précédent, puis le tout est monté sur le serveur. Option « son » (Studio).
//   « Ajouter le son » (vidéo de 20 s / 20 Mo au plus) et « Monter mes vidéos » (5 min / 150 Mo au plus) : les vidéos
//   sont déposées par morceaux de 8 Mo (le relais n'accepte que 16 Mo par envoi), puis la création est lancée.
// Musique : ACE-Step, niveau « rapide » (instrumental court) ou « qualite » (chanson avec paroles, morceau long).
// 1. Une IA gratuite traduit et enrichit la demande en anglais (ces modèles comprennent bien mieux l'anglais) :
//    vidéo : image + son (paroles entre guillemets, dans la langue demandée) ; musique : style + paroles si chanson.
// 2. Le relais rend un numéro (« media_lancer »), puis on redemande l'état (« media_etat ») jusqu'au résultat,
//    et le fichier arrive par « media_fichier ». Le numéro est gardé dans le message : la création reprend après un redémarrage.
// Les quotas sont posés par le relais : son message est affiché tel quel.

export const MODELES = {
  video: { rapide: "LTX-2.5", qualite: "LTX-2.5" }, // 3.9.1 : un seul niveau pour la vidéo
  musique: { rapide: "ACE-Step 1.5 XL turbo", qualite: "ACE-Step 1.5 XL" },
};
export const SECONDES_PLAN = 10; // un plan LTX : 10 s au plus
export const VIDEO_MAX = 60; // une vidéo demandée : 60 s au plus (au-delà : « Monter mes vidéos »)
export const DUREE_DEFAUT = 10;
export const SON_MAX = { secondes: 20, octets: 20e6 }; // « ajouter le son »
export const MONTAGE_MAX = { secondes: 300, octets: 150e6, videos: 30 }; // « monter mes vidéos » (limites de départ de la bêta)
export const MORCEAU = 8e6; // dépôt d'une vidéo : morceaux de 8 Mo
export const GARDE_MS = 8 * 3600e3; // sécurité : on cesse de demander l'état au bout de 8 h

/** Candidat « Onnaïa » au même format que les clés perso ({p, m, k}). */
export const candidatOnnaia = (type) => ({
  p: { nom: "Onnaïa", url: "onnaia:medias", onnaia: true },
  m: "Onnaïa " + (type === "video" ? "vidéo" : "musique"),
  k: "Onnaïa|" + type,
});

/** Le relais sait-il créer vidéo et musique ? (relais v18 avec Modal configuré) */
export const onnaiaMediaDispo = (cfV, caps) => +cfV >= 18 && !!(caps && caps.medias);
/** « Ajouter le son » et « Monter mes vidéos » : relais v20. */
export const onnaiaMontageDispo = (cfV, caps) => +cfV >= 20 && !!(caps && caps.medias);
/** Découpe d'un clip (début/fin) au montage : relais v24 (sinon le montage reste possible, sans découpe). */
export const onnaiaDecoupeDispo = (cfV, caps) => +cfV >= 24 && !!(caps && caps.medias);

const sansAccents = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const CHANSON = /\b(chanson|chante|chanteu|paroles|voix|vocal|rap|refrain|couplet|hymne)/;

/** Niveau de la musique : celui du Studio s'il est choisi, sinon deviné d'après la demande. Vidéo : un seul niveau. */
export function niveauAuto(type, raw, R = {}) {
  if (type === "video") return "rapide"; // 3.9.1 : LTX-2.5 est à la fois le plus rapide et le plus beau
  if (R.niveau === "rapide" || R.niveau === "qualite") return R.niveau;
  return CHANSON.test(sansAccents(raw)) || R.paroles || (+R.duree || 0) > 120 ? "qualite" : "rapide";
}

/** Durée demandée dans la phrase (« 30 secondes », « 1 min », « une minute ») ; null si aucune. */
export function dureeDemandee(raw) {
  const s = sansAccents(raw).replace(/\bune\b|\bun\b/g, "1").replace(/\bdeux\b/g, "2").replace(/\btrois\b/g, "3");
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*(s\b|sec|secondes?|min\b|minutes?)/);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  return /^min/.test(m[2]) ? n * 60 : n;
}

/** Découpage d'une vidéo : plans de 10 s au plus, de durées égales (ex. 25 s → 3 plans de 8,33 s), 60 s au plus. */
export function decoupageVideo(duree) {
  const d = Math.min(VIDEO_MAX, Math.max(2, Math.round(+duree || DUREE_DEFAUT)));
  const plans = Math.ceil(d / SECONDES_PLAN);
  return { plans, secondes: Math.round((d / plans) * 100) / 100, total: d };
}

/** Consigne donnée à l'IA gratuite pour préparer la demande (réponse en JSON seulement). */
export function consignePreparation(type, raw, { plans = 1, secondes = 10, avecImage = false, son = true } = {}) {
  if (type === "video")
    return (
      "You prepare prompts for an AI video generator that creates the picture and its soundtrack together. User request (may be in French): «" +
      raw +
      "».\n" +
      (plans > 1
        ? "Split it into exactly " + plans + " consecutive shots of about " + Math.round(secondes) + " seconds that tell the story in order. Each shot starts exactly where the previous one ended (same characters, clothes, place, light and style), so describe only what happens next."
        : "Write exactly 1 shot of " + Math.round(secondes) + " seconds.") +
      (avecImage
        ? " The first shot starts from the user's photo: describe the motion to add to it, not a new scene. Keep the photo's own colors, lighting and exposure exactly as they are, unless the user explicitly asks to change them (for example brighter, darker, warmer); in that case describe the requested change."
        : "") +
      " Each prompt: one English paragraph (60 to 120 words) with subject, action, setting, camera movement, " +
      (avecImage ? "lighting (as in the photo unless asked otherwise)" : "lighting (natural, balanced exposure)") +
      ", style and mood" +
      (son
        ? ", then the sound: ambience, sound effects and music if relevant. If someone speaks, write the exact words between double quotes, in the language the user asked for (French by default), e.g. She says in French: \"Bonjour !\". Keep speech short enough for the shot; never repeat the same words in two shots"
        : "") +
      ". Do not add any text, logo or subtitle in the video.\n" +
      'Reply with JSON only: {"plans":[{"prompt":"..."}]}'
    );
  return (
    "You prepare a request for an AI music generator. User request (may be in French): «" +
    raw +
    "».\n" +
    'Reply with JSON only: {"caption":"English description under 400 characters: genre, mood, instruments, tempo, vocal type","paroles":"lyrics or empty","langue":"fr|en|..."}\n' +
    "Rules: if the user gives lyrics, copy them unchanged; if they ask for a song with singing but give no lyrics, write lyrics in the user's language with [Verse], [Chorus] and [Bridge] tags; if it is instrumental (no singing asked), paroles must be empty. langue = language of the lyrics."
  );
}

const lireJson = (t) => {
  const s = String(t || "");
  const a = s.indexOf("{"),
    b = s.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch {
    return null;
  }
};

/** Lit la réponse de l'IA ; en cas de réponse illisible : la demande telle quelle (jamais de blocage). */
export function lirePreparation(type, texte, raw, { plans = 1, secondes = 10 } = {}) {
  const j = lireJson(texte) || {};
  if (type === "video") {
    const l = (Array.isArray(j.plans) ? j.plans : [])
      .map((p) => String((p && p.prompt) || "").trim())
      .filter((p) => p.length >= 10);
    const out = [];
    for (let i = 0; i < plans; i++) out.push({ prompt: l[i] || l[l.length - 1] || String(raw).trim(), secondes });
    return { plans: out };
  }
  const caption = String(j.caption || "").trim() || String(raw).trim();
  const paroles = String(j.paroles || "").trim();
  const langue = /^[a-z]{2}$/.test(String(j.langue || "")) ? j.langue : paroles ? "fr" : "unknown";
  return { caption: caption.slice(0, 512), paroles, langue };
}

/** Temps estimé (minutes) affiché à l'utilisateur, démarrage du serveur compris (environ 1 min quand il est éteint).
 *  Vidéo : plans faits l'un après l'autre (environ 30 s chacun, mesuré sur LTX-2.5). */
export function minutesEstimees(type, niveau, { plans = 1, duree = 60, sorte = "" } = {}) {
  if (type === "musique") return niveau === "qualite" ? 3 + Math.ceil(duree / 60) : 2 + Math.ceil(duree / 120);
  if (sorte === "son") return 2;
  if (sorte === "monter") return 1 + Math.ceil(duree / 120);
  return Math.round(1.5 + 0.5 * plans);
}

/** Photo de départ : réduite (1280 px au plus) et en JPEG, pour un envoi léger. Navigateur seulement. */
export async function photoPourEnvoi(blob) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)),
    cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  return cv.toDataURL("image/jpeg", 0.9);
}

const erreur = (msg, extra = {}) => Object.assign(new Error(msg), extra);

const posteur = (workerUrl, fetchFn, signal) => async (corps) => {
  const r = await fetchFn(workerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
    signal,
  });
  return r;
};

/**
 * Prépare et lance une création. → {id, niveau, plans, minutes, modele}
 * demanderIA(consigne) → texte : IA gratuite pour la préparation (facultative : sans elle, la demande part telle quelle).
 */
export async function lancerOnnaia({
  type,
  prompt,
  R = {},
  image = null,
  workerUrl,
  demanderIA = null,
  signal = null,
  fetchFn = (...x) => fetch(...x),
  preparerPhoto = photoPourEnvoi,
}) {
  const niveau = niveauAuto(type, prompt, R);
  const son = R.son !== false;
  const dec = type === "video" ? decoupageVideo(R.duree || dureeDemandee(prompt)) : { plans: 1, secondes: 0 };
  let prep = null;
  if (demanderIA)
    try {
      prep = lirePreparation(type, await demanderIA(consignePreparation(type, prompt, { ...dec, avecImage: !!image, son })), prompt, dec);
    } catch {}
  if (!prep) prep = lirePreparation(type, "", prompt, dec);
  const duree = type === "musique" ? Math.min(600, Math.max(10, Math.round(+R.duree || 60))) : undefined;
  const corps = { action: "media_lancer", type, niveau, prompt: String(prompt || "").trim() };
  if (type === "video") {
    corps.plans = prep.plans;
    corps.format = R.format === "9:16" || R.format === "3:4" ? "portrait" : "paysage";
    if (!son) corps.son = false;
    if (image) corps.image = await preparerPhoto(image);
  } else Object.assign(corps, { caption: prep.caption, paroles: R.paroles || prep.paroles, langue: prep.langue, duree });
  const j = await lancer(posteur(workerUrl, fetchFn, signal), corps);
  return {
    id: j.id,
    niveau,
    plans: dec.plans,
    modele: MODELES[type][niveau],
    minutes: minutesEstimees(type, niveau, { ...dec, duree }),
  };
}

async function lancer(poster, corps) {
  const r = await poster(corps);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id)
    throw erreur(j.error || "service de création indisponible", { status: r.status, kind: j.kind || "erreur" });
  return j;
}

const base64 = (octets) => {
  let s = "";
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Dépose une vidéo sur le serveur, par morceaux de 8 Mo. → numéro du dépôt (dp-…). */
export async function deposerVideo(blob, poster) {
  let id = "";
  for (let n = 0, k = 0; k < blob.size; n++, k += MORCEAU) {
    const octets = new Uint8Array(await blob.slice(k, k + MORCEAU).arrayBuffer());
    const j = await lancer(poster, { action: "media_depot", id: id || undefined, n, morceau: base64(octets) }).catch((e) => {
      throw erreur("envoi de la vidéo impossible : " + e.message, { status: e.status, kind: e.kind });
    });
    id = id || j.id;
  }
  if (!id) throw erreur("vidéo vide");
  return id;
}

/** Consigne pour décrire en anglais le son à créer sur une vidéo existante. */
export const consigneSon = (raw) =>
  "You write the soundtrack description for an AI that adds sound to an existing silent video. User request (may be in French): «" +
  raw +
  "».\nWrite one English paragraph (30 to 80 words): ambience, sound effects, music style if asked. If someone must speak, write the exact words between double quotes in the requested language (French by default). Reply with the paragraph only.";

/**
 * « Ajouter le son » : la vidéo de l'utilisateur garde son image, Onnaïa crée la bande son. → {id, modele, minutes, sorte}
 */
export async function lancerSonOnnaia({ blob, demande, workerUrl, demanderIA = null, signal = null, fetchFn = (...x) => fetch(...x) }) {
  if (!blob || !blob.size) throw erreur("vidéo introuvable");
  if (blob.size > SON_MAX.octets) throw erreur("vidéo trop lourde : 20 Mo au plus pour ajouter le son");
  let prompt = "";
  if (demanderIA)
    try {
      prompt = String((await demanderIA(consigneSon(demande))) || "").replace(/^["«\s]+|["»\s]+$/g, "").trim();
    } catch {}
  if (prompt.length < 10) prompt = String(demande || "").trim() || "Natural ambient sound matching the scene.";
  const poster = posteur(workerUrl, fetchFn, signal);
  const depot = await deposerVideo(blob, poster);
  const j = await lancer(poster, { action: "media_lancer", type: "son", depot, prompt: prompt.slice(0, 2000) });
  return { id: j.id, sorte: "son", modele: MODELES.video.rapide, plans: 1, minutes: minutesEstimees("video", "", { sorte: "son" }) };
}

/**
 * « Monter mes vidéos » : les vidéos dans l'ordre, assemblées en un film (fondu image et son). → {id, modele, minutes, sorte}
 * duree : durée totale connue (secondes), pour l'estimation et la limite de 5 min.
 */
export async function lancerMontageOnnaia({ blobs, decoupes = null, duree = 0, workerUrl, signal = null, fetchFn = (...x) => fetch(...x) }) {
  const paires = (blobs || []).map((b, i) => ({ b, d: Array.isArray(decoupes) ? decoupes[i] : null })).filter((p) => p.b && p.b.size);
  if (paires.length < 2) throw erreur("choisis au moins 2 vidéos");
  if (paires.length > MONTAGE_MAX.videos) throw erreur("30 vidéos au plus dans un montage");
  if (paires.reduce((s, p) => s + p.b.size, 0) > MONTAGE_MAX.octets) throw erreur("vidéos trop lourdes : 150 Mo au plus en tout");
  if (duree > MONTAGE_MAX.secondes + 1) throw erreur("film trop long : 5 min au plus");
  const poster = posteur(workerUrl, fetchFn, signal);
  const depots = [];
  for (const p of paires) depots.push(await deposerVideo(p.b, poster));
  // Découpe par clip transmise seulement si au moins un clip est réellement raccourci (sinon montage simple comme avant).
  const dec = paires.some((p) => p.d && ((+p.d.debut || 0) > 0.05 || p.d.fin != null))
    ? paires.map((p) => (p.d ? { debut: Math.max(0, +p.d.debut || 0), fin: p.d.fin == null ? null : Math.max(0, +p.d.fin || 0) } : {}))
    : undefined;
  const j = await lancer(poster, { action: "media_lancer", type: "monter", depots, decoupes: dec });
  return { id: j.id, sorte: "monter", modele: "montage", plans: paires.length, minutes: minutesEstimees("video", "", { sorte: "monter", duree }) };
}

/**
 * Suit une création lancée (numéro id) jusqu'au fichier. → Blob.
 * Pause entre deux demandes : 5 s les 3 premières minutes, puis 15 s. Coupures réseau tolérées.
 */
export async function suivreOnnaia({
  id,
  workerUrl,
  signal = null,
  surAttente = null,
  fetchFn = (...x) => fetch(...x),
  attendre = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  maintenant = () => Date.now(),
  depuis = null,
}) {
  const poster = posteur(workerUrl, fetchFn, signal),
    arrete = () => signal && signal.aborted,
    t0 = depuis || maintenant();
  while (!arrete()) {
    if (maintenant() - t0 > GARDE_MS) throw erreur("la création n'a pas abouti, réessaie");
    await attendre(maintenant() - t0 < 180e3 ? 5000 : 15000);
    if (arrete()) break;
    let d = {},
      r;
    try {
      r = await poster({ action: "media_etat", id });
      d = await r.json().catch(() => ({}));
    } catch {
      if (arrete()) break;
      continue; // coupure réseau passagère : on redemandera
    }
    if (d.etat === "fini") {
      const f = await poster({ action: "media_fichier", id });
      if (!f.ok) continue; // fichier pas encore servi : on réessaie au tour suivant
      const blob = await f.blob();
      if (!blob || !blob.size) throw erreur("résultat vide");
      return blob;
    }
    if (d.etat === "erreur") throw erreur(d.error || "la création a échoué");
    if (!r.ok && r.status !== 502 && r.status !== 503) throw erreur(d.error || "suivi impossible", { status: r.status });
    if (surAttente)
      try {
        surAttente();
      } catch {}
  }
  throw erreur("arrêté", { arrete: true, name: "AbortError" });
}
