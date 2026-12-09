// adaptateur-stability.js — Adaptateur Stability AI : images en formulaire.
import { RELAIS_ADAPTATEURS, lireErreur, versDataUrl, viaRelais } from "./aides-adaptateurs.js";

// ---- Adaptateur Stability AI : images (Ultra, Core, SD 3.5) en formulaire ; réponse = l'image elle-même ----
export const estStability = (url) => /api\.stability\.ai/.test(String(url || ""));

export const CATALOGUE_STABILITY = [
  "stable-image-ultra",
  "stable-image-core",
  "sd3.5-large",
  "sd3.5-large-turbo",
  "sd3.5-medium",
];

export async function imageStability({ ff, apiKey, model, prompt, R = {}, signal }) {
  const route = /ultra/.test(model) ? "ultra" : /core/.test(model) ? "core" : "sd3",
    champs = { prompt: String(prompt).slice(0, 10000), output_format: "png" };
  if (route === "sd3") champs.model = model;
  if (R.format) champs.aspect_ratio = R.format;
  if (R.eviter) champs.negative_prompt = R.eviter;
  if (R.graine != null) champs.seed = String(Math.round(R.graine));
  const u = "https://api.stability.ai/v2beta/stable-image/generate/" + route;
  let r = null;
  try {
    const fd = new FormData();
    for (const [k, v] of Object.entries(champs)) fd.append(k, v);
    r = await ff(u, {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, Accept: "image/*" },
      body: fd,
      signal,
    });
  } catch (e) {
    if (!RELAIS_ADAPTATEURS) throw e;
  }
  if (!r) r = await viaRelais(ff, { url: u, key: apiKey, formulaire: { champs }, accept: "image/*" });
  if (!r.ok) throw await lireErreur(r);
  return await versDataUrl(await r.blob());
}
