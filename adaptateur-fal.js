// adaptateur-fal.js — Adaptateur fal.ai : file d'attente, par le relais.
import { attendre, lireErreur, viaRelais } from "./aides-adaptateurs.js";

// ---- Adaptateur fal.ai : file d'attente (queue.fal.run), clé « Key … » ; par le relais (le navigateur est souvent bloqué) ----
export const estFal = (url) => /(^|\.)fal\.(run|ai)/.test(String(url || "").replace(/^https?:\/\//, ""));

export const CATALOGUE_FAL = [
  "fal-ai/flux-pro/v1.1",
  "fal-ai/imagen4/preview",
  "fal-ai/recraft/v3/text-to-image",
  "fal-ai/flux/schnell",
  "fal-ai/flux-pro/kontext",
  "fal-ai/veo3",
  "fal-ai/kling-video/v2.1/standard/text-to-video",
  "fal-ai/minimax/hailuo-02/standard/text-to-video",
  "fal-ai/wan/v2.2-a14b/text-to-video",
  "fal-ai/lyria2",
  "fal-ai/stable-audio",
];

export async function fal({ ff, apiKey, model, input, signal, maxMs = 10 * 60e3, surProgres = null }) {
  const t0 = Date.now(),
    appel = (url, methode = "GET", corps = null) =>
      viaRelais(ff, { url, key: apiKey, methode, corps, auth: "key" });
  let r = await appel("https://queue.fal.run/" + model, "POST", input);
  if (!r.ok) throw await lireErreur(r);
  const dep = await r.json(),
    statut = dep.status_url || "https://queue.fal.run/" + model + "/requests/" + dep.request_id + "/status",
    resultat = dep.response_url || "https://queue.fal.run/" + model + "/requests/" + dep.request_id;
  for (;;) {
    const s2 = await appel(statut);
    if (!s2.ok) throw await lireErreur(s2);
    const e = await s2.json();
    if (/COMPLETED/i.test(e.status || "")) break;
    if (/FAILED|ERROR/i.test(e.status || ""))
      throw Object.assign(new Error("refusé par le fournisseur"), { status: 400 });
    if (Date.now() - t0 > maxMs) throw Object.assign(new Error("trop long à préparer"), { status: 408 });
    surProgres && surProgres(null);
    await attendre(4000, signal);
  }
  const fr = await appel(resultat);
  if (!fr.ok) throw await lireErreur(fr);
  const d = await fr.json();
  const sortie =
    d.video?.url || d.images?.[0]?.url || d.image?.url || d.audio_file?.url || d.audio?.url || d.output?.url;
  if (!sortie) throw Object.assign(new Error("résultat vide"), { status: 502 });
  const f = await viaRelais(ff, { url: sortie, key: "", methode: "GET" });
  if (!f.ok) throw await lireErreur(f);
  return await f.blob();
}
