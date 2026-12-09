// adaptateur-elevenlabs.js — Adaptateur ElevenLabs : voix naturelles et transcription.
import { RELAIS_ADAPTATEURS, lireErreur, versDataUrl, viaRelais } from "./aides-adaptateurs.js";

// ---- Adaptateur ElevenLabs : voix naturelles, transcription (Scribe) ; clé « xi-api-key » ----
export const estEleven = (url) => /api\.elevenlabs\.io/.test(String(url || ""));

export async function appelEleven(
  ff,
  apiKey,
  chemin,
  { methode = "GET", json = null, formulaire = null, signal = null } = {},
) {
  const u = "https://api.elevenlabs.io/v1" + chemin;
  let r = null;
  try {
    const o = { method: methode, headers: { "xi-api-key": apiKey }, signal };
    if (json) {
      o.headers["Content-Type"] = "application/json";
      o.body = JSON.stringify(json);
    }
    if (formulaire) {
      const fd = new FormData();
      for (const [k, v] of Object.entries(formulaire.champs || {})) fd.append(k, v);
      for (const [k, f] of Object.entries(formulaire.fichiers || {})) fd.append(k, f, f.name || "audio.webm");
      o.body = fd;
    }
    r = await ff(u, o);
  } catch (e) {
    if (!RELAIS_ADAPTATEURS || (signal && signal.aborted)) throw e;
  }
  if (!r) {
    let fo = null;
    if (formulaire) {
      fo = { champs: formulaire.champs || {}, fichiers: {} };
      for (const [k, f] of Object.entries(formulaire.fichiers || {}))
        fo.fichiers[k] = {
          b64: (await versDataUrl(f)).split(",")[1],
          type: f.type || "application/octet-stream",
          nom: f.name || "fichier",
        };
    }
    r = await viaRelais(ff, {
      url: u,
      key: apiKey,
      methode,
      corps: json,
      formulaire: fo,
      auth: "xi-api-key",
    });
  }
  if (!r.ok) throw await lireErreur(r);
  return r;
}
