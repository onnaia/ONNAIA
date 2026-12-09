// adaptateur-cosmos.js — Adaptateur NVIDIA Cosmos : texte vers vidéo ou image, deux étapes
// automatiques si besoin.
import { RELAIS_ADAPTATEURS, lireErreur, versDataUrl, viaRelais } from "./aides-adaptateurs.js";

// ---- NVIDIA Cosmos (cosmos3-nano) : texte → vidéo ou image, réponse directe en base64 (format relevé sur build.nvidia.com) ----
const COSMOS_MAX_IMAGES = { 256: 397, 480: 297, 720: 197 };

// Un appel Cosmos : direct d'abord, sinon par le relais (navigateur bloqué), avec l'en-tête Accept de l'exemple officiel de NVIDIA.
async function appelCosmos(ff, u, apiKey, corps, signal) {
  let r = null;
  try {
    r = await ff(u, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(corps),
      signal,
    });
  } catch (e) {
    if (!RELAIS_ADAPTATEURS || (signal && signal.aborted)) throw e;
  }
  if (!r) r = await viaRelais(ff, { url: u, key: apiKey, corps, accept: "application/json", signal });
  return r;
}

// NVIDIA Cosmos3 (version gratuite hébergée) : sur son site, seuls « image », « image → vidéo » et « vidéo → vidéo » sont proposés.
// Vidéo depuis un texte : texte → vidéo d'abord ; s'il est refusé (introuvable, refusé), DEUX ÉTAPES automatiques : Cosmos crée
// une image depuis la description, puis l'anime. Animer une photo : image → vidéo directement. Les réglages non permis pour
// un mode ne sont pas envoyés (NVIDIA les refuse). Si le format détaillé est refusé (404), le format de la page NVIDIA
// (« messages ») est essayé. Chaque essai est noté dans l'erreur (journal) pour savoir lequel a marché.
export async function videoCosmos({ ff, apiKey, model, prompt, R = {}, image = false, signal }) {
  const u = "https://ai.api.nvidia.com/v1/" + model.replace(/^cosmos\//, "cosmos/"),
    q = R.qualite
      ? [256, 480, 720].reduce((a, b) => (Math.abs(b - R.qualite) < Math.abs(a - R.qualite) ? b : a), 720)
      : null;
  const fmt = R.format ? String(R.format).replace(":", "_") : null,
    fps = R.fps != null ? Math.max(1, Math.min(60, Math.round(R.fps))) : null;
  const corpsDe = (mode, extra = {}) => {
    const c = { model_mode: mode, prompt: String(prompt).slice(0, 20000), ...extra };
    const v = mode !== "text2image";
    // 3.6.1 : vidéo légère par défaut (480p, ~5 s) — sans réglage, NVIDIA fait du 720p de 189 images (long, risque de dépasser le délai)
    const qv = q || (v ? 480 : null);
    if (qv || fmt) c.resolution = (qv || 720) + (fmt ? "_" + fmt : "");
    if (v)
      c.num_frames = Math.max(
        25,
        Math.min(COSMOS_MAX_IMAGES[qv || 720], Math.round((R.duree != null ? R.duree : 5) * (fps || 24)) + 1),
      );
    if (v && fps) c.fps = fps;
    if (R.eviter) c.negative_prompt = String(R.eviter).slice(0, 2000);
    if (R.graine != null) c.seed = Math.round(R.graine);
    if (R.etapes != null) c.num_inference_steps = Math.max(1, Math.min(100, Math.round(R.etapes)));
    if (R.fidelite != null) c.guidance_scale = Math.max(1, Math.min(7, +R.fidelite));
    return c;
  };
  const essais = [];
  const lire = async (r) => {
    const d = await r.json().catch(() => ({}));
    return d;
  };
  const tenter = async (corps, nom) => {
    const r = await appelCosmos(ff, u, apiKey, corps, signal);
    if (r.ok) {
      essais.push(nom + " : ok");
      return await lire(r);
    }
    const e = await lireErreur(r);
    essais.push(nom + " : " + r.status + " " + e.message.slice(0, 80));
    e.essais = essais;
    // Porte d'entrée de NVIDIA fermée pour les clés (« 404 page not found » en une fraction de seconde, quel que soit le format) :
    // inutile d'essayer d'autres formats. Constaté le 2 décembre 2026 : cosmos3-nano marche sur le site NVIDIA, pas par clé.
    if (r.status === 404 && /page not found/i.test(e.message)) {
      e.fermeNVIDIA = true;
      e.horsCompte = true;
      e.message =
        "Cosmos n'est pas encore ouvert par NVIDIA aux clés (il marche sur leur site, pas encore par clé) ; Onnaïa réessaiera plus tard";
    }
    throw e;
  };
  const versBlobCosmos = (d, video) => {
    const b64 = video ? d.b64_video || d.b64_image : d.b64_image || d.b64_video;
    if (!b64) throw Object.assign(new Error("résultat vide"), { status: 502 });
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return new Blob([bin], { type: video && d.b64_video ? "video/mp4" : "image/jpeg" });
  };
  const refuse = (e) => [400, 404, 405, 422].includes(e && e.status) && !(e && e.fermeNVIDIA);
  const finale = (e) => {
    if (e && e.status === 422 && !/refusée par NVIDIA/.test(e.message))
      e.message = "demande refusée par NVIDIA (réglage invalide ou consignes de sécurité) : " + e.message;
    if (e) e.essais = essais;
    return e;
  };
  // Image (texte → image), avec le format de la page NVIDIA en secours
  const faireImage = async () => {
    try {
      return await tenter(corpsDe("text2image"), "texte→image");
    } catch (e) {
      if (!refuse(e) || e.status === 422) throw finale(e);
      return await tenter(
        { messages: [{ role: "user", content: String(prompt).slice(0, 20000) }] },
        "texte→image (format messages)",
      ).catch((x) => {
        throw finale(x);
      });
    }
  };
  if (image) return versBlobCosmos(await faireImage(), false);
  const animer = async (img) => {
    const du = typeof img === "string" ? img : await versDataUrl(img);
    return versBlobCosmos(await tenter(corpsDe("image2video", { input_reference: du }), "image→vidéo"), true);
  };
  if (R.image) {
    try {
      return await animer(R.image);
    } catch (e) {
      throw finale(e);
    }
  }
  try {
    return versBlobCosmos(await tenter(corpsDe("text2video"), "texte→vidéo"), true);
  } catch (e) {
    if (!refuse(e) || (signal && signal.aborted)) throw finale(e);
  }
  // Deux étapes : une image depuis la description, puis son animation
  try {
    const d = await faireImage();
    const im = versBlobCosmos(d, false);
    return await animer(im);
  } catch (e) {
    throw finale(e);
  }
}
