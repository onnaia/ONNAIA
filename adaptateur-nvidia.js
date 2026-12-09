// adaptateur-nvidia.js — Adaptateur NVIDIA (images) : catalogue des générateurs visuels, correction
// d'une demande refusée (422).
import { RELAIS_ADAPTATEURS, lireErreur, viaRelais } from "./aides-adaptateurs.js";

// ---- Adaptateur NVIDIA (images) : la liste de la clé ne montre que la conversation ; les générateurs d'images sont derrière
// une autre adresse (ai.api.nvidia.com/v1/genai/…). On les ajoute (préfixe « genai/ ») ; leur accès est vérifié au 1er usage.
export const estNvidia = (url) => /integrate\.api\.nvidia\.com/.test(String(url || ""));

// 3.6.1 : + FLUX.2 Klein 4B, FLUX.3 Image Klein (création) et FLUX.1 Kontext (retouche d'une photo par une phrase), trouvés dans la liste
// officielle des modèles ouverts aux clés NVIDIA (2 décembre 2026) ; adresses vérifiées (elles répondent « clé requise », pas « introuvable »).
export const CATALOGUE_NVIDIA_VISUEL = [
  "genai/black-forest-labs/flux.1-dev",
  "genai/stabilityai/stable-diffusion-3-medium",
  "genai/black-forest-labs/flux.1-schnell",
  "genai/black-forest-labs/flux.2-klein-4b",
  "genai/black-forest-labs/flux-3-image-klein",
  "genai/black-forest-labs/flux.1-kontext-dev",
  "cosmos/nvidia/cosmos3-nano",
];

// Corrige une demande refusée (422) d'après la réponse de NVIDIA : champ en trop retiré, valeur ramenée dans ce qui est permis.
// -> la demande corrigée, ou null si rien à corriger. Les nouveaux modèles n'ont pas tous les mêmes réglages : on s'adapte seul.
export function corrigerSelon422(corps, detail) {
  if (!Array.isArray(detail) || !detail.length) return null;
  const c = { ...corps };
  let change = false;
  for (const d of detail) {
    const champ = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
    if (typeof champ !== "string") continue;
    const ty = String(d.type || ""),
      ctx = d.ctx || {};
    if (/extra_forbidden|not_permitted/.test(ty) && champ in c) {
      delete c[champ];
      change = true;
    } else if (/literal_error|enum/.test(ty) && ctx.expected != null) {
      const ok = String(ctx.expected)
        .replace(/'/g, "")
        .split(/,|\bor\b/)
        .map((x) => x.trim())
        .filter(Boolean);
      const nums = ok.map(Number).filter((x) => !isNaN(x));
      if (nums.length === ok.length && typeof c[champ] === "number")
        c[champ] = nums.reduce((a, b) => (Math.abs(b - c[champ]) < Math.abs(a - c[champ]) ? b : a));
      else c[champ] = nums.length === ok.length ? nums[0] : ok[0];
      change = true;
    } else if (/less_than|greater_than/.test(ty) && typeof c[champ] === "number") {
      const le = ctx.le ?? (ctx.lt != null ? ctx.lt - 1 : null),
        ge = ctx.ge ?? (ctx.gt != null ? ctx.gt + 1 : null);
      if (le != null && c[champ] > le) {
        c[champ] = le;
        change = true;
      }
      if (ge != null && c[champ] < ge) {
        c[champ] = ge;
        change = true;
      }
    } else if (/^(int|float|bool|string)_(type|parsing)$/.test(ty) && champ in c) {
      delete c[champ];
      change = true;
    }
  }
  return change ? c : null;
}

export async function imageNvidia({ ff, apiKey, model, prompt, image = null, signal }) {
  const u = "https://ai.api.nvidia.com/v1/genai/" + model.replace(/^genai\//, ""),
    schnell = /schnell|turbo/i.test(model),
    klein = /klein/i.test(model),
    kontext = /kontext/i.test(model);
  let corps = /stable-diffusion-3|sd3/i.test(model)
    ? { prompt: String(prompt).slice(0, 1500), aspect_ratio: "1:1", cfg_scale: 5, steps: 30, seed: 0 }
    : kontext
      ? {
          prompt: String(prompt).slice(0, 1500),
          aspect_ratio: "match_input_image",
          steps: 30,
          cfg_scale: 3.5,
          seed: 0,
        }
      : klein
        ? { prompt: String(prompt).slice(0, 1500), width: 1024, height: 1024, steps: 4, seed: 0 }
        : {
            prompt: String(prompt).slice(0, 1500),
            width: 1024,
            height: 1024,
            steps: schnell ? 4 : 28,
            cfg_scale: schnell ? 0 : 3.5,
            seed: 0,
            mode: "base",
          };
  if (image) corps.image = image; // retouche : la photo d'origine (data URI)
  const appel = async (cps) => {
    let r = null;
    try {
      r = await ff(u, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(cps),
        signal,
      });
    } catch (e) {
      if (!RELAIS_ADAPTATEURS) throw e;
    }
    return (
      r || (await viaRelais(ff, { url: u, key: apiKey, corps: cps, accept: "application/json", signal }))
    );
  }; // navigateur bloqué : par le relais (v17)
  let r = await appel(corps);
  for (let essai = 0; r.status === 422 && essai < 3; essai++) {
    const txt = await r
      .clone()
      .text()
      .catch(() => "");
    let det = null;
    try {
      det = JSON.parse(txt).detail;
    } catch {}
    const corrige = corrigerSelon422(corps, det);
    if (!corrige) break;
    corps = corrige;
    r = await appel(corps);
  }
  if (!r.ok) throw await lireErreur(r);
  const d = await r.json().catch(() => ({})),
    b64 = d.artifacts?.[0]?.base64 || d.image || d.images?.[0] || d.b64_json || d.data?.[0]?.b64_json;
  if (d.artifacts?.[0]?.finishReason && !/SUCCESS/i.test(d.artifacts[0].finishReason))
    throw Object.assign(new Error("image refusée par le filtre de NVIDIA"), { status: 400 });
  if (!b64) throw Object.assign(new Error("image vide"), { status: 502 });
  return /^data:/.test(b64) ? b64 : "data:image/jpeg;base64," + b64;
}
