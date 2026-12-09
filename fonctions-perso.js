// fonctions-perso.js — Fonctions avec les clés personnelles : classement des modèles par fonction,
// images, retouche, vidéo, musique, voix, transcription.
import { videoCosmos } from "./adaptateur-cosmos.js";
import { appelEleven, estEleven } from "./adaptateur-elevenlabs.js";
import { estFal, fal } from "./adaptateur-fal.js";
import { estGoogle, imageGoogle, racineGoogle } from "./adaptateur-google.js";
import { estNvidia, imageNvidia } from "./adaptateur-nvidia.js";
import { estReplicate, replicate } from "./adaptateur-replicate.js";
import { estStability, imageStability } from "./adaptateur-stability.js";
import { attendre, lireErreur, versDataUrl } from "./aides-adaptateurs.js";

// ---------- Clés perso : les modèles qui ne sont PAS de conversation servent aussi (images, transcription) ----------
// Un modèle de chaque clé est rangé dans sa fonction d'après son nom. Ils passent AVANT les quotas gratuits pour leur fonction ;
// en cas d'échec (crédit, refus, format), Onnaïa repasse aux suivants sans rien demander.
const RX_IMAGES =
  /(dall-?e|gpt-image|imagen|stable-image|(?:^|[-_/])flux|sdxl|stable-?diffusion|(?:^|[-_/])sd-?3|playground-v|ideogram|recraft|seedream|kandinsky|hidream|qwen-image|grok-[\w.-]*image|image-gen|hunyuan-?image|cogview|juggernaut|dreamshaper)/i;

const RX_PAS_IMAGES =
  /(vision|-vl\b|image-to-text|img2txt|caption|edit|inpaint|upscal|embed|detect|segment|ocr)/i;

const RX_TRANSCRIPTION =
  /(whisper|transcri|speech-to-text|(?:^|[-_/])stt\b|(?:^|[-_/])asr\b|canary-|parakeet|scribe)/i;

const RX_VIDEO =
  /(sora|veo-?\d|veo-|(?:^|[-_/])video|wan-?2|kling|hailuo|seedance|ltx-?video|runway|(?:^|[-_/])gen-?4|(?:^|[-_/])ray-|mochi|hunyuan-?video|cogvideo|pika)/i;

// « udio » seulement comme nom à part entière (journal 3.6 : « gpt-audio » et « …-studio » pris pour de la musique)
const RX_MUSIQUE =
  /(lyria|music|musicgen|stable-?audio|suno|(?:^|[-_/])udio(?:$|[-_/.])|ace-?step|riffusion)/i;

const RX_VOIX = /(tts|text-to-speech|(?:^|[-_/])speech|playai|kokoro|orpheus|eleven|aura-|sonic)/i;

export function modelesParFonction(ids = []) {
  const out = {
    images: [],
    retouche: [],
    transcription: [],
    video: [],
    musique: [],
    voix: [],
    detection: [],
    live: [],
    comprehensionVideo: [],
  };
  for (const brut of ids || []) {
    const id = String((brut && brut.id) || brut || "");
    if (!id) continue;
    // Analyse (pas une création) : détecteurs de contenus faits par IA, compréhension de vidéos, conversation vocale en direct
    if (
      /(synthetic|deepfake|ai-generated|fake)[\w.-]*detect|detect[\w.-]*(synthetic|deepfake|ai-generated|fake)/i.test(
        id,
      )
    ) {
      out.detection.push(id);
      continue;
    }
    if (/cosmos[\w.-]*reason/i.test(id)) {
      out.comprehensionVideo.push(id);
      continue;
    }
    if (/(?:^|[-_/])live(?:$|[-_/])|native-audio|realtime/i.test(id) && !/transcri/i.test(id)) {
      out.live.push(id);
      continue;
    }
    if (
      /detect|classif|guard|safety|moderat|shield|reward|embed|rerank|understand|caption|watermark|(?:^|[-_/])live(?:$|[-_/])/i.test(
        id,
      )
    )
      continue; // filtre ou temps réel : pas une création
    if (/^cosmos\//.test(id)) {
      out.video.push(id);
      out.images.push(id);
      continue;
    } // Cosmos (NVIDIA) : vidéos et images
    if (/^genai\//.test(id)) {
      if (/kontext/i.test(id)) out.retouche.push(id);
      else if (/flux|stable-diffusion|sdxl|sd3/i.test(id)) out.images.push(id);
      continue;
    } // Kontext : retouche d'une photo
    if (RX_VIDEO.test(id) && !/understand|caption|vision|-vl\b|embed/i.test(id)) out.video.push(id);
    else if (RX_MUSIQUE.test(id) && !/embed|caption/i.test(id)) out.musique.push(id);
    else if (/gemini-[\w.-]*-image(?!n)/i.test(id) && !/vision/i.test(id)) {
      out.images.push(id);
      out.retouche.push(id);
    } // Gemini qui dessine (et retouche) une image
    else if (/kontext/i.test(id))
      out.retouche.push(id); // Flux Kontext : modèle de retouche (il lui faut une photo)
    else if (RX_IMAGES.test(id) && !RX_PAS_IMAGES.test(id) && !/gemini-(?!.*imagen)/i.test(id)) {
      out.images.push(id);
      if (/gpt-image|dall-?e-?2/i.test(id)) out.retouche.push(id);
    } else if (RX_TRANSCRIPTION.test(id) && !/tts|text-to-speech/i.test(id)) out.transcription.push(id);
    else if (RX_VOIX.test(id) && !/transcri|whisper|speech-to-text|stt/i.test(id)) out.voix.push(id);
  }
  // Le meilleur d'abord (qualité connue), puis l'ordre du fournisseur
  const noteImg = (m) =>
    /^cosmos\//.test(m)
      ? 3
      : /gpt-image|gemini-[\w.-]*-image/i.test(m)
        ? 9
        : /imagen-?4|flux[-_.]?(?:1[-_.])?(?:1\.1-)?pro|flux-2-pro|ideogram|recraft|seedream/i.test(m)
          ? 8
          : /dall-?e-?3|imagen|flux[-_.]?(?:1[-_.])?dev|flux-2/i.test(m)
            ? 7
            : /sdxl|sd-?3|stable/i.test(m)
              ? 5
              : /schnell|dall-?e-?2|turbo|lite|mini/i.test(m)
                ? 4
                : 6;
  const noteStt = (m) =>
    /gpt-4o(?!-mini).*transcri/i.test(m)
      ? 9
      : /large-v3(?!-turbo)/i.test(m)
        ? 8
        : /large-v3-turbo|gpt-4o-mini.*transcri/i.test(m)
          ? 7
          : /whisper/i.test(m)
            ? 6
            : 5;
  out.images.sort((a, b) => noteImg(b) - noteImg(a));
  out.transcription.sort((a, b) => noteStt(b) - noteStt(a));
  return out;
}

/** Modèle Gemini capable de regarder une vidéo entière (images et son) : un Flash ou un Pro « normal ». */
export function modeleVideoGoogle(ids = []) {
  const l = (ids || [])
    .map((x) => String((x && x.id) || x || "").replace(/^models\//, ""))
    .filter(
      (m) =>
        /^gemini-\d[\w.]*-(flash|pro)(-latest|-preview[\w-]*|-\d+)?$/i.test(m) &&
        !/image|tts|audio|live|lite|thinking|exp/i.test(m),
    );
  const v = (m) =>
    parseFloat((m.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0) * 10 +
    (/flash/i.test(m) ? 1 : 0) -
    (/preview/i.test(m) ? 0.5 : 0);
  return l.sort((a, b) => v(b) - v(a))[0] || null;
}

/** Compréhension d'une vidéo envoyée : la vidéo entière (images et son) est jointe à la question.
 *  Google Gemini (moins de 18 Mo) ou Cosmos Reason (NVIDIA). -> texte de la réponse. */
export async function comprendreVideoPerso({
  url,
  apiKey,
  model,
  fichier,
  question,
  fetchFn,
  timeoutMs = 180000,
}) {
  const ff = fetchFn || ((...a) => fetch(...a)),
    ctrl = new AbortController(),
    tm = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    if (!fichier || fichier.size > 18e6)
      throw Object.assign(new Error("vidéo trop lourde pour être envoyée entière"), { status: 413 });
    const du = await versDataUrl(fichier),
      mime = fichier.type || "video/mp4",
      b64 = du.split(",")[1];
    const q = String(question || "Décris cette vidéo.").slice(0, 4000) + "\n\nRéponds en français.";
    if (estGoogle(url)) {
      const r = await ff(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          String(model).replace(/^models\//, "") +
          ":generateContent",
        {
          method: "POST",
          headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ inlineData: { mimeType: mime, data: b64 } }, { text: q }] }],
          }),
          signal: ctrl.signal,
        },
      );
      if (!r.ok) throw await lireErreur(r);
      const d = await r.json();
      const tx = ((d.candidates || [])[0]?.content?.parts || [])
        .map((p) => p.text || "")
        .join("")
        .trim();
      if (!tx) throw Object.assign(new Error("réponse vide"), { status: 502 });
      return tx;
    }
    // Cosmos Reason (format OpenAI, la vidéo en « video_url »)
    const r = await ff(basePerso(url) + "/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: 2048,
        messages: [
          {
            role: "user",
            content: [
              { type: "video_url", video_url: { url: "data:" + mime + ";base64," + b64 } },
              { type: "text", text: q },
            ],
          },
        ],
      }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw await lireErreur(r);
    const d = await r.json(),
      tx = String(d.choices?.[0]?.message?.content || "")
        .replace(/<think>[\s\S]*?<\/think>/g, "")
        .trim();
    if (!tx) throw Object.assign(new Error("réponse vide"), { status: 502 });
    return tx;
  } finally {
    clearTimeout(tm);
  }
}

const basePerso = (url) =>
  String(url || "")
    .replace(/\/chat\/completions\/?$/, "")
    .replace(/\/+$/, "");

/** Crée une image avec la clé de l'utilisateur (format commun /images/generations). -> URL de l'image (data: ou https:). */
export async function genererImagePerso({
  url,
  apiKey,
  model,
  prompt,
  reglages = {},
  fetchFn,
  timeoutMs = 120000,
  signal = null,
}) {
  const ff = fetchFn || ((...a) => fetch(...a)),
    ctrl = new AbortController(),
    t = setTimeout(() => ctrl.abort(), timeoutMs);
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener("abort", () => ctrl.abort(), { once: true });
  } // arrêtée (bouton stop, ou une autre IA a gagné la course)
  try {
    if (estGoogle(url))
      return await imageGoogle({ ff, apiKey, model, prompt, R: reglages, signal: ctrl.signal });
    if (estReplicate(url))
      return await versDataUrl(
        await replicate({
          ff,
          apiKey,
          model,
          input: {
            prompt: String(prompt).slice(0, 2000),
            aspect_ratio: reglages.format || "1:1",
            ...(reglages.eviter ? { negative_prompt: reglages.eviter } : {}),
            ...(reglages.graine != null ? { seed: reglages.graine } : {}),
          },
          signal: ctrl.signal,
        }),
      );
    if (estNvidia(url) && /^genai\//.test(model))
      return await imageNvidia({ ff, apiKey, model, prompt, signal: ctrl.signal });
    if (estNvidia(url) && /^cosmos\//.test(model))
      return await versDataUrl(
        await videoCosmos({
          ff,
          apiKey,
          model,
          prompt: String(prompt).slice(0, 2000),
          R: reglages,
          image: true,
          signal: ctrl.signal,
        }),
      );
    if (estStability(url))
      return await imageStability({ ff, apiKey, model, prompt, R: reglages, signal: ctrl.signal });
    if (estFal(url))
      return await versDataUrl(
        await fal({
          ff,
          apiKey,
          model,
          input: {
            prompt: String(prompt).slice(0, 2000),
            ...(reglages.format ? { aspect_ratio: reglages.format } : {}),
            ...(reglages.eviter ? { negative_prompt: reglages.eviter } : {}),
            ...(reglages.graine != null ? { seed: reglages.graine } : {}),
          },
          signal: ctrl.signal,
        }),
      );
    const corps = {
      model,
      prompt: String(prompt).slice(0, 3000),
      n: 1,
      size: "1024x1024",
      ...(/dall-?e/i.test(model) ? { response_format: "b64_json" } : {}),
    };
    const r = await ff(basePerso(url) + "/images/generations", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(corps),
      signal: ctrl.signal,
    });
    if (!r.ok) throw await lireErreur(r);
    const d = await r.json().catch(() => ({}));
    const x = (d.data || d.images || [])[0] || {},
      b64 = x.b64_json || x.b64 || (typeof x === "string" && !/^https?:/.test(x) ? x : "");
    if (b64) return /^data:/.test(b64) ? b64 : "data:image/png;base64," + b64;
    const u = x.url || (typeof x === "string" ? x : "");
    if (u) return u;
    throw Object.assign(new Error("image vide"), { status: 502 });
  } finally {
    clearTimeout(t);
  }
}

let VOIX_ELEVEN = null;

/** Retouche une photo avec la clé de l'utilisateur (format commun /images/edits). -> data: URL */
export async function retoucherImagePerso({
  url,
  apiKey,
  model,
  image,
  prompt,
  fetchFn,
  timeoutMs = 120000,
}) {
  const ff = fetchFn || ((...a) => fetch(...a)),
    ctrl = new AbortController(),
    t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    if (estGoogle(url)) return await imageGoogle({ ff, apiKey, model, prompt, image, signal: ctrl.signal });
    if (estNvidia(url) && /^genai\//.test(model))
      return await imageNvidia({
        ff,
        apiKey,
        model,
        prompt,
        image: await versDataUrl(image),
        signal: ctrl.signal,
      }); // FLUX Kontext (3.6.1)
    if (estFal(url)) {
      const d = await versDataUrl(image);
      return await versDataUrl(
        await fal({
          ff,
          apiKey,
          model,
          input: { prompt: String(prompt).slice(0, 2000), image_url: d },
          signal: ctrl.signal,
        }),
      );
    }
    if (estReplicate(url)) {
      const d = await versDataUrl(image);
      return await versDataUrl(
        await replicate({
          ff,
          apiKey,
          model,
          input: { prompt: String(prompt).slice(0, 2000), input_image: d, image: d },
          signal: ctrl.signal,
        }),
      );
    }
    const fd = new FormData();
    fd.append("model", model);
    fd.append("prompt", String(prompt).slice(0, 3000));
    fd.append("image", image, image.name || "photo.png");
    if (/dall-?e/i.test(model)) fd.append("response_format", "b64_json");
    const r = await ff(basePerso(url) + "/images/edits", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey },
      body: fd,
      signal: ctrl.signal,
    });
    if (!r.ok) throw await lireErreur(r);
    const d = await r.json().catch(() => ({})),
      x = (d.data || [])[0] || {};
    if (x.b64_json) return "data:image/png;base64," + x.b64_json;
    if (x.url) return x.url;
    throw Object.assign(new Error("image vide"), { status: 502 });
  } finally {
    clearTimeout(t);
  }
}

/**
 * Crée une vidéo avec la clé de l'utilisateur. Deux formats : OpenAI (Sora : /videos puis suivi) et Google (Veo : predictLongRunning).
 * Une vidéo prend 1 à 5 min : surProgres(pourcentage|null) est appelé pendant l'attente. -> Blob (vidéo mp4)
 */
/**
 * Crée une vidéo avec la clé de l'utilisateur. Formats : OpenAI (Sora), Google (Veo), NVIDIA (Cosmos), Replicate, fal.
 * reglages (tous FACULTATIFS : un réglage absent n'est pas envoyé, le fournisseur garde sa valeur par défaut) :
 *   duree (s), format ("16:9" | "9:16" | "1:1" | "4:3" | "3:4"), qualite (256 | 480 | 720 | 1080), fps, fidelite (respect de la demande),
 *   etapes (finesse), eviter (ce qu'on ne veut pas voir), graine (pour refaire la même), image (Blob : animer une photo).
 * Une vidéo prend de quelques secondes à plusieurs minutes : surProgres(pourcentage|null) est appelé pendant l'attente. -> Blob (mp4)
 */
export async function genererVideoPerso({
  url,
  apiKey,
  model,
  prompt,
  reglages = {},
  secondes = null,
  fetchFn,
  surProgres = null,
  signal = null,
  maxMs = 10 * 60e3,
}) {
  const ff = fetchFn || ((...a) => fetch(...a)),
    t0 = Date.now(),
    pas = (ms) => attendre(ms, signal),
    R0 = { ...(reglages || {}) };
  if (secondes && R0.duree == null) R0.duree = secondes;
  const p = String(prompt).slice(0, 2000),
    def = (o) =>
      Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== "" && !Number.isNaN(v)));
  const imgB64 = R0.image ? await versDataUrl(R0.image) : null;
  if (estNvidia(url) && /^cosmos\//.test(model))
    return await videoCosmos({ ff, apiKey, model, prompt: p, R: R0, signal });
  if (estReplicate(url))
    return await replicate({
      ff,
      apiKey,
      model,
      input: def({
        prompt: p,
        duration: R0.duree,
        aspect_ratio: R0.format,
        negative_prompt: R0.eviter,
        seed: R0.graine,
        fps: R0.fps,
        resolution: R0.qualite ? R0.qualite + "p" : null,
        image: imgB64,
        start_image: imgB64,
      }),
      signal,
      maxMs,
      surProgres,
    });
  if (estFal(url)) {
    const out = await fal({
      ff,
      apiKey,
      model,
      input: def({
        prompt: p,
        duration: R0.duree != null ? String(Math.round(R0.duree)) : null,
        aspect_ratio: R0.format,
        negative_prompt: R0.eviter,
        seed: R0.graine,
        resolution: R0.qualite ? R0.qualite + "p" : null,
        image_url: imgB64,
        cfg_scale: R0.fidelite,
      }),
      signal,
      maxMs,
      surProgres,
    });
    return out;
  }
  if (estGoogle(url)) {
    const H = { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      R = racineGoogle(url);
    const inst = { prompt: p };
    if (imgB64)
      inst.image = { bytesBase64Encoded: imgB64.split(",")[1], mimeType: R0.image.type || "image/png" };
    const parametres = def({
      aspectRatio: /^(16:9|9:16)$/.test(R0.format || "") ? R0.format : null,
      durationSeconds: R0.duree != null ? Math.round(R0.duree) : null,
      negativePrompt: R0.eviter,
      resolution: R0.qualite ? (R0.qualite >= 1080 ? "1080p" : "720p") : null,
      seed: R0.graine,
    });
    const r = await ff(R + "/models/" + model.replace(/^models\//, "") + ":predictLongRunning", {
      method: "POST",
      headers: H,
      body: JSON.stringify({
        instances: [inst],
        ...(Object.keys(parametres).length ? { parameters: parametres } : {}),
      }),
      signal,
    });
    if (!r.ok) throw await lireErreur(r);
    const op = await r.json();
    let etat = op;
    while (!etat.done) {
      if (Date.now() - t0 > maxMs)
        throw Object.assign(new Error("vidéo trop longue à préparer"), { status: 408 });
      await pas(8000);
      surProgres && surProgres(null);
      const s2 = await ff(R + "/" + op.name, { headers: { "x-goog-api-key": apiKey }, signal });
      if (!s2.ok) throw await lireErreur(s2);
      etat = await s2.json();
    }
    if (etat.error) throw Object.assign(new Error(etat.error.message || "vidéo refusée"), { status: 400 });
    const uri = etat.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
    if (!uri)
      throw Object.assign(new Error("vidéo vide (demande peut-être refusée par le filtre du fournisseur)"), {
        status: 502,
      });
    const v = await ff(uri, { headers: { "x-goog-api-key": apiKey }, signal });
    if (!v.ok) throw await lireErreur(v);
    return await v.blob();
  }
  // Format OpenAI (Sora) : création, suivi, téléchargement
  const B = basePerso(url),
    taille =
      R0.format || R0.qualite
        ? ({ "16:9": "1280x720", "9:16": "720x1280", "1:1": "1024x1024" }[R0.format || "16:9"] || "1280x720")
            .replace(/^1280x720$/, R0.qualite >= 1080 ? "1792x1024" : "1280x720")
            .replace(/^720x1280$/, R0.qualite >= 1080 ? "1024x1792" : "720x1280")
        : null;
  const sec =
    R0.duree != null
      ? [4, 8, 12].reduce((a, b) => (Math.abs(b - R0.duree) < Math.abs(a - R0.duree) ? b : a), 8)
      : null;
  let r;
  if (R0.image) {
    const fd = new FormData();
    fd.append("model", model);
    fd.append("prompt", p);
    if (sec) fd.append("seconds", String(sec));
    if (taille) fd.append("size", taille);
    fd.append("input_reference", R0.image, R0.image.name || "image.png");
    r = await ff(B + "/videos", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey },
      body: fd,
      signal,
    });
  } else
    r = await ff(B + "/videos", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(def({ model, prompt: p, seconds: sec ? String(sec) : null, size: taille })),
      signal,
    });
  if (!r.ok) throw await lireErreur(r);
  let job = await r.json();
  while (!/completed|succeeded|failed|error|cancel/i.test(job.status || "")) {
    if (Date.now() - t0 > maxMs)
      throw Object.assign(new Error("vidéo trop longue à préparer"), { status: 408 });
    await pas(6000);
    const s2 = await ff(B + "/videos/" + job.id, { headers: { Authorization: "Bearer " + apiKey }, signal });
    if (!s2.ok) throw await lireErreur(s2);
    job = await s2.json();
    surProgres && surProgres(typeof job.progress === "number" ? job.progress : null);
  }
  if (!/completed|succeeded/i.test(job.status))
    throw Object.assign(
      new Error((job.error && (job.error.message || job.error)) || "vidéo refusée par le fournisseur"),
      { status: 400 },
    );
  const v = await ff(B + "/videos/" + job.id + "/content", {
    headers: { Authorization: "Bearer " + apiKey },
    signal,
  });
  if (!v.ok) throw await lireErreur(v);
  return await v.blob();
}

/** Crée une musique avec la clé de l'utilisateur (Google Lyria par generateContent). -> Blob (audio) */
export async function genererMusiquePerso({
  url,
  apiKey,
  model,
  prompt,
  reglages = {},
  fetchFn,
  signal = null,
}) {
  const ff = fetchFn || ((...a) => fetch(...a)),
    dureeM = reglages.duree;
  if (estReplicate(url))
    return await replicate({
      ff,
      apiKey,
      model,
      input: {
        prompt: String(prompt).slice(0, 2000),
        ...(dureeM != null ? { duration: Math.round(dureeM) } : {}),
      },
      signal,
    });
  if (estFal(url))
    return await fal({
      ff,
      apiKey,
      model,
      input: {
        prompt: String(prompt).slice(0, 2000),
        ...(dureeM != null ? { seconds_total: Math.round(dureeM), duration: Math.round(dureeM) } : {}),
        ...(reglages.eviter ? { negative_prompt: reglages.eviter } : {}),
      },
      signal,
    });
  if (estEleven(url)) {
    const r = await appelEleven(ff, apiKey, "/music", {
      methode: "POST",
      json: {
        prompt: String(prompt).slice(0, 2000),
        ...(dureeM != null ? { music_length_ms: Math.round(dureeM * 1000) } : {}),
      },
      signal,
    });
    return await r.blob();
  }
  if (!estGoogle(url))
    throw Object.assign(new Error("création de musique pas encore prise en charge pour ce fournisseur"), {
      status: 501,
    });
  const r = await ff(racineGoogle(url) + "/models/" + model.replace(/^models\//, "") + ":generateContent", {
    method: "POST",
    headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: String(prompt).slice(0, 2000) }] }] }),
    signal,
  });
  if (!r.ok) throw await lireErreur(r);
  const d = await r.json(),
    part = (d.candidates?.[0]?.content?.parts || []).find(
      (p) => p.inlineData && /audio/.test(p.inlineData.mimeType || ""),
    );
  if (!part) throw Object.assign(new Error("musique vide"), { status: 502 });
  const bin = Uint8Array.from(atob(part.inlineData.data), (c) => c.charCodeAt(0));
  return new Blob([bin], { type: part.inlineData.mimeType });
}

/** Lit un texte avec une voix de la clé de l'utilisateur (format commun /audio/speech). -> Blob (audio) */
export async function voixPerso({ url, apiKey, model, texte, voix = "", fetchFn, signal = null }) {
  const ff = fetchFn || ((...a) => fetch(...a));
  if (estReplicate(url))
    return await replicate({ ff, apiKey, model, input: { text: String(texte).slice(0, 4000) }, signal });
  if (estEleven(url)) {
    // ElevenLabs : une voix (la française si le compte en a une), puis le texte lu
    if (!voix) {
      if (!VOIX_ELEVEN) {
        try {
          const lv = await (await appelEleven(ff, apiKey, "/voices")).json();
          const l = lv.voices || [];
          VOIX_ELEVEN =
            (
              l.find((v) =>
                /fr|french|français/i.test(JSON.stringify(v.labels || {}) + " " + (v.name || "")),
              ) ||
              l[0] ||
              {}
            ).voice_id || "21m00Tcm4TlvDq8ikWAM";
        } catch {
          VOIX_ELEVEN = "21m00Tcm4TlvDq8ikWAM";
        }
      }
      voix = VOIX_ELEVEN;
    }
    const r = await appelEleven(ff, apiKey, "/text-to-speech/" + voix + "?output_format=mp3_44100_128", {
      methode: "POST",
      json: { text: String(texte).slice(0, 4000), model_id: model },
      signal,
    });
    return await r.blob();
  }
  if (estGoogle(url)) {
    // Gemini TTS : son brut (PCM 16 bits, 24 kHz) emballé en WAV pour être lu partout
    const r = await ff(
      "https://generativelanguage.googleapis.com/v1beta/models/" +
        String(model).replace(/^models\//, "") +
        ":generateContent",
      {
        method: "POST",
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: String(texte).slice(0, 4000) }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voix || "Kore" } } },
          },
        }),
        signal,
      },
    );
    if (!r.ok) throw await lireErreur(r);
    const d = await r.json(),
      p = (d.candidates?.[0]?.content?.parts || []).find((x) => x.inlineData);
    if (!p) throw Object.assign(new Error("voix vide"), { status: 502 });
    const pcm = Uint8Array.from(atob(p.inlineData.data), (c) => c.charCodeAt(0)),
      taux = +((p.inlineData.mimeType || "").match(/rate=(\d+)/) || [])[1] || 24000;
    if (/wav|mpeg|mp3|ogg/i.test(p.inlineData.mimeType || ""))
      return new Blob([pcm], { type: p.inlineData.mimeType });
    const h = new DataView(new ArrayBuffer(44)),
      ecr = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
    ecr(0, "RIFF");
    h.setUint32(4, 36 + pcm.length, true);
    ecr(8, "WAVE");
    ecr(12, "fmt ");
    h.setUint32(16, 16, true);
    h.setUint16(20, 1, true);
    h.setUint16(22, 1, true);
    h.setUint32(24, taux, true);
    h.setUint32(28, taux * 2, true);
    h.setUint16(32, 2, true);
    h.setUint16(34, 16, true);
    ecr(36, "data");
    h.setUint32(40, pcm.length, true);
    return new Blob([h.buffer, pcm], { type: "audio/wav" });
  }
  const r = await ff(basePerso(url) + "/audio/speech", {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      input: String(texte).slice(0, 4000),
      voice: voix || (/playai/i.test(model) ? "Celeste-PlayAI" : "alloy"),
      response_format: "mp3",
    }),
    signal,
  });
  if (!r.ok) throw await lireErreur(r);
  return await r.blob();
}

/** Transcrit un son avec la clé de l'utilisateur (format commun /audio/transcriptions). -> texte */
export async function transcrirePerso({
  url,
  apiKey,
  model,
  fichier,
  langue = "",
  indice = "",
  fetchFn,
  timeoutMs = 45000,
}) {
  const ff = fetchFn || ((...a) => fetch(...a)),
    ctrl = new AbortController(),
    t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    if (estEleven(url)) {
      const r = await appelEleven(ff, apiKey, "/speech-to-text", {
        methode: "POST",
        formulaire: {
          champs: { model_id: model, ...(langue ? { language_code: langue } : {}) },
          fichiers: { file: fichier },
        },
        signal: ctrl.signal,
      });
      const d = await r.json();
      return String(d.text || "").trim();
    }
    if (estGoogle(url)) {
      // Gemini : le son est joint à la demande, la réponse est le texte transcrit
      const d64 = (await versDataUrl(fichier)).split(",")[1];
      const r = await ff(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          String(model).replace(/^models\//, "") +
          ":generateContent",
        {
          method: "POST",
          headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text:
                      "Transcris mot pour mot ce qui est dit" +
                      (langue ? " (langue : " + langue + ")" : "") +
                      ". Réponds uniquement par la transcription, sans commentaire." +
                      (indice ? " Contexte : " + String(indice).slice(0, 300) : ""),
                  },
                  { inlineData: { mimeType: (fichier.type || "audio/webm").split(";")[0], data: d64 } },
                ],
              },
            ],
          }),
          signal: ctrl.signal,
        },
      );
      if (!r.ok) throw await lireErreur(r);
      const d = await r.json();
      return String((d.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("")).trim();
    }
    const fd = new FormData();
    fd.append("file", fichier, fichier.name || "audio.webm");
    fd.append("model", model);
    fd.append("response_format", "json");
    if (/^[a-z]{2}$/.test(langue)) fd.append("language", langue);
    if (indice) fd.append("prompt", String(indice).slice(0, 400));
    const r = await ff(basePerso(url) + "/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey },
      body: fd,
      signal: ctrl.signal,
    });
    if (!r.ok) throw await lireErreur(r);
    const d = await r.json().catch(() => ({}));
    return String(d.text || "").trim();
  } finally {
    clearTimeout(t);
  }
}
