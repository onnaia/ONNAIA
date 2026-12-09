// adaptateur-replicate.js — Adaptateur Replicate : images, vidéo, musique, voix, retouche avec une
// seule clé (par le relais).
import { attendre, lireErreur, viaRelais } from "./aides-adaptateurs.js";

export const estReplicate = (url) => /api\.replicate\.com/.test(String(url || ""));

// Catalogue des modèles officiels connus (Replicate ne donne pas de liste courte : des centaines de milliers de modèles publics)
export const CATALOGUE_REPLICATE = [
  "black-forest-labs/flux-1.1-pro",
  "google/imagen-4",
  "ideogram-ai/ideogram-v3-turbo",
  "black-forest-labs/flux-schnell",
  "black-forest-labs/flux-kontext-pro",
  "google/veo-3",
  "kwaivgi/kling-v2.1",
  "minimax/hailuo-02",
  "wan-video/wan-2.2-t2v-fast",
  "meta/musicgen",
  "minimax/music-1.5",
  "minimax/speech-02-turbo",
];

export async function replicate({ ff, apiKey, model, input, signal, maxMs = 10 * 60e3, surProgres = null }) {
  const t0 = Date.now();
  let r = await viaRelais(ff, {
    url: "https://api.replicate.com/v1/models/" + model + "/predictions",
    key: apiKey,
    corps: { input },
    prefer: "wait=60",
  });
  if (!r.ok) throw await lireErreur(r);
  let p = await r.json();
  while (!/succeeded|failed|canceled/.test(p.status || "")) {
    if (Date.now() - t0 > maxMs) throw Object.assign(new Error("trop long à préparer"), { status: 408 });
    await attendre(5000, signal);
    surProgres && surProgres(null);
    const g = await viaRelais(ff, {
      url: p.urls?.get || "https://api.replicate.com/v1/predictions/" + p.id,
      key: apiKey,
      methode: "GET",
    });
    if (!g.ok) throw await lireErreur(g);
    p = await g.json();
  }
  if (p.status !== "succeeded")
    throw Object.assign(new Error(String(p.error || "refusé par le fournisseur").slice(0, 200)), {
      status: 400,
    });
  const sortie = Array.isArray(p.output)
    ? p.output[0]
    : p.output && typeof p.output === "object"
      ? p.output.audio || p.output.video || p.output.image || Object.values(p.output)[0]
      : p.output;
  if (!sortie || typeof sortie !== "string") throw Object.assign(new Error("résultat vide"), { status: 502 });
  const f = await viaRelais(ff, { url: sortie, key: "", methode: "GET" });
  if (!f.ok) throw await lireErreur(f);
  return await f.blob();
}
