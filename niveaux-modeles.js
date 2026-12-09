// niveaux-modeles.js — Niveau d'un modèle d'après son nom, choix des meilleurs modèles d'un
// fournisseur ajouté par l'utilisateur, description, famille, présélection, examen.
import { sansPensee } from "./consignes.js";

// ---------- BYOK : un fournisseur ajouté = tous ses modèles ; Onnaïa en choisit elle-même les meilleurs ----------
// Les noms de modèles d'un fournisseur inconnu ne disent pas tout : on estime leur niveau d'après leur nom (taille en
// milliards de paramètres, famille connue, « mini / flash / nano »…), on écarte ce qui n'est pas une IA de conversation
// (embeddings, images, audio, modération…), puis on garde une petite équipe complémentaire.
export const PAS_CHAT =
  /(starcoder2?(?!.*instruct)|santacoder|codegen|(?:^|[-/_])base(?:$|[-_])|-pretrain|completion|embed|rerank|retriev|guard|safety|moderat|reward|tts|whisper|transcri|speech|audio|asr\b|image|dall-?e|stable-?diff|sdxl|flux|clip|ocr|parse|detect|segment|vision-only|cosmos|nemo-?retriever|nv-?ingest|deplot|kosmos|paligemma|-base$|-base-|realtime|search-preview|computer-use|davinci|babbage|text-similarity|aqa|bge|e5-|gte-|sora|veo-|lyria|music|kling|hailuo|seedance|runway|(?:^|[-_/])video|kontext|imagen)/i; // + vidéo, musique, retouche : rangés dans leur propre fonction

const FORTS =
  /(gpt-?5|gpt-?4\.1|gpt-?4o|claude|gemini-?[23](?:\.\d)?-?(?:pro|flash)|grok-?[34]|(?:^|[-/])large\b|mistral-large|deepseek-(?:v[3-9]|r1|chat|reasoner)|kimi-k2|qwen[2-9]?(?:\.\d)?-?max|nemotron-?(?:ultra|super)|o[134](?:-|$)|llama-?4-?maverick)/i;

const LEGERS =
  /((?:^|[-_/.\s])(?:mini|nano|lite|tiny|small|haiku)(?=$|[-_/.\s\d])|flash-?8b|(?:^|[^0-9.])[1-4](?:\.\d)?b(?![a-z0-9]))/i;

export const RAISON = /(\br1\b|-r1|reason|think|qwq|\bo[134](?:-|$)|magistral)/i;

export const CODE = /(cod(?:e|er|estral)|devstral|starcoder|deepseek-?coder|qwen.*coder)/i;

const taille = (id) => {
  const s = String(id).toLowerCase();
  const moe = s.match(/(\d+)x(\d+(?:\.\d+)?)b/);
  if (moe) return +moe[1] * +moe[2];
  const a = s.match(/(\d+(?:\.\d+)?)b-a\d+b/);
  if (a) return +a[1];
  const m = [...s.matchAll(/(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)b(?![a-z])/g)].map((x) => +x[1]);
  return m.length ? Math.max(...m) : 0;
};

const version = (id) => {
  const v = String(id).match(/(\d+\.\d+)/);
  return v ? +v[1] : 0;
};

/** Niveau estimé (2 à 5) d'un modèle d'après son nom. */
export function niveauModele(id) {
  const t = taille(id);
  if (FORTS.test(id) && !LEGERS.test(id)) return 5;
  if (t >= 60) return 5;
  if (t >= 20 || (FORTS.test(id) && LEGERS.test(id)) || /medium/i.test(id)) return 4;
  if (t >= 7 || !t) return 3; // taille inconnue : un modèle de conversation correct par défaut
  return 2;
}

/**
 * Parmi tous les modèles d'un fournisseur, une équipe de 6 au plus : les plus capables, un spécialiste du code,
 * un modèle de raisonnement, et un modèle rapide pour les petites questions.
 * -> [{ id, niveau, role }]
 */
export function choisirModeles(ids) {
  const l = [...new Set((ids || []).map((x) => String(x || "").trim()).filter(Boolean))].filter(
    (id) => !PAS_CHAT.test(id),
  );
  if (!l.length) return [];
  const note = (id) =>
    niveauModele(id) * 100 +
    Math.min(taille(id), 700) / 10 +
    version(id) +
    (/instruct|chat|-it\b|turbo/i.test(id) ? 5 : 0) -
    (/preview|beta|exp|test|deprecated/i.test(id) ? 8 : 0);
  const tri = (f) => l.filter(f).sort((a, b) => note(b) - note(a) || a.localeCompare(b));
  const pris = [],
    ajouter = (id, role) => {
      if (id && !pris.some((x) => x.id === id) && pris.length < 6)
        pris.push({ id, niveau: niveauModele(id), role });
    };
  const generaux = tri((id) => !CODE.test(id) && !RAISON.test(id));
  // le modèle rapide est réservé d'abord (pour les petites questions), parmi les légers ou les petits (≤ 12 milliards)
  const rapide =
    generaux.length >= 2
      ? generaux
          .filter((id) => LEGERS.test(id) || (taille(id) && taille(id) <= 12))
          .sort((a, b) => niveauModele(b) - niveauModele(a) || taille(a) - taille(b) || note(b) - note(a))[0]
      : null;
  {
    const g = generaux.filter((id) => id !== rapide),
      bons = g.filter((id) => niveauModele(id) >= 3);
    (bons.length >= 2 ? bons : g).slice(0, 3).forEach((id) => ajouter(id, "général"));
  }
  ajouter(tri((id) => CODE.test(id) && niveauModele(id) >= 3)[0], "code");
  ajouter(tri((id) => RAISON.test(id))[0], "raisonnement");
  ajouter(rapide, "rapide");
  if (!pris.length) ajouter(tri(() => true)[0], "général");
  return pris;
}

// ---------- EXAMEN DES MODÈLES (v2.5) : on ne se fie plus au nom, on MESURE ----------
// À l'ajout d'un fournisseur : (1) on lit ce qu'il dit de ses modèles (texte ou non, prix, gratuit, communautaire),
// (2) on garde une présélection variée (une seule version par famille), (3) chaque candidat passe un petit examen
// à réponses vérifiables, chronométré, (4) l'équipe est formée avec ceux qui ont réussi.
const NON_CONVERSATION =
  /(embed|rerank|retriev|guard|safety|moderat|reward|tts|whisper|transcri|speech|audio|asr\b|image|imagen|veo|lyria|banana|dall-?e|stable-?diff|sdxl|flux|clip|ocr|parse|detect|segment|cosmos|nemo-?retriever|nv-?ingest|deplot|kosmos|paligemma|-live|live-|realtime|search-preview|computer-use|robotics|genie|antigravity|deep-research|davinci|babbage|text-similarity|\baqa\b|bge|e5-|gte-|gliner|pii|calibration|synthetic|video|vision-only|translate|aya-vision|starcoder2?(?!.*instruct)|santacoder|codegen|(?:^|[-/_])base(?:$|[-_])|-pretrain|completion|^kilo-auto|auto-?rout)/i;

/** Lit la description d'un modèle renvoyée par /models (OpenAI, OpenRouter, Kilo, Hugging Face, Pollinations…). */
export function decrireModele(m) {
  const id = typeof m === "string" ? m : String(m?.id || m?.name || m?.model || "");
  const o = typeof m === "object" && m ? m : {};
  const sorties = o.architecture?.output_modalities || o.output_modalities || null;
  const texte = !sorties || sorties.includes("text");
  const n = (v) => {
    const x = parseFloat(v);
    return Number.isFinite(x) ? x : null;
  };
  let prix = null,
    gratuit = /:free$/i.test(id) || o.isFree === true || o.is_free === true;
  if (o.pricing && typeof o.pricing === "object") {
    const pIn = n(o.pricing.prompt ?? o.pricing.input ?? o.pricing.promptTextTokens),
      pOut = n(o.pricing.completion ?? o.pricing.output ?? o.pricing.completionTextTokens);
    if (pIn !== null && pIn >= 0) prix = (pIn + (pOut || 0)) * (pIn < 0.01 ? 1e6 : 1); // par million de jetons
    if (pIn === 0 && (pOut || 0) === 0) gratuit = true;
  }
  if (Array.isArray(o.providers) && o.providers.length) {
    // Hugging Face : plusieurs hébergeurs
    const live = o.providers.filter((p) => !p.status || p.status === "live");
    if (!live.length) return { id, utilisable: false };
    const pr = live
      .map((p) => (p.pricing ? (n(p.pricing.input) || 0) + (n(p.pricing.output) || 0) : null))
      .filter((x) => x !== null);
    if (pr.length) prix = Math.min(...pr);
    if (live.some((p) => p.is_free)) gratuit = true;
  }
  const auto = String(o.pricing?.prompt) === "-1";
  const utilisable =
    !!id &&
    texte &&
    !auto &&
    o.community !== true &&
    o.paid_only !== true &&
    (o.category ? o.category === "text" : true) &&
    !NON_CONVERSATION.test(id);
  return { id, utilisable, prix, gratuit };
}

/** Famille d'un modèle (pour n'en garder qu'une version) : « gemini-3.8-flash » et « gemini-3.7-flash » → même famille. */
export function familleModele(id) {
  return String(id)
    .toLowerCase()
    .replace(/^models\//, "")
    .replace(/^.*\//, "")
    .replace(/:(free|latest|\d{3,}|\d{4}-\d{2}-\d{2})$/, "")
    .replace(/-(preview|latest|exp|experimental|\d{4}(?:-\d{2}){0,2}|\d{2}-\d{4}|v\d+)$/g, "")
    .replace(/-(preview|latest|exp)$/g, "")
    .replace(/(\d+)\.(\d+)/g, "#")
    .replace(/-\d{6,}$/, "");
}

/** Présélection pour l'examen : au plus 8 modèles variés, les plus prometteurs, en évitant les payants quand on connaît les prix. */
export function preselectionner(modeles, max = 8) {
  const l = (modeles || []).map(decrireModele).filter((d) => d.utilisable);
  const prixConnus = l.some((d) => d.prix !== null || d.gratuit);
  const abordable = (d) => !prixConnus || d.gratuit || d.prix === null || d.prix <= 3;
  const note = (d) =>
    niveauModele(d.id) * 100 +
    Math.min(taille(d.id), 700) / 10 +
    version(d.id) +
    (/instruct|chat|-it\b|turbo/i.test(d.id) ? 5 : 0) -
    (/preview|beta|exp|test|deprecated/i.test(d.id) ? 8 : 0) +
    (d.gratuit ? 15 : 0) -
    (d.prix ? Math.min(d.prix, 30) : 0);
  const parFamille = new Map();
  for (const d of l.filter(abordable).sort((a, b) => note(b) - note(a) || a.id.localeCompare(b.id))) {
    const f = familleModele(d.id);
    if (!parFamille.has(f)) parFamille.set(f, d);
  }
  const uniques = [...parFamille.values()];
  const pris = [],
    prendre = (d) => {
      if (d && !pris.includes(d) && pris.length < max) pris.push(d);
    };
  uniques
    .filter((d) => !CODE.test(d.id) && !RAISON.test(d.id))
    .slice(0, 5)
    .forEach(prendre);
  prendre(uniques.find((d) => CODE.test(d.id)));
  prendre(uniques.find((d) => RAISON.test(d.id)));
  prendre(
    uniques
      .filter((d) => LEGERS.test(d.id) || (taille(d.id) && taille(d.id) <= 12))
      .sort((a, b) => note(b) - note(a))[0],
  );
  uniques.forEach(prendre);
  return pris.map((d) => d.id);
}

// L'examen : 3 réponses vérifiables (calcul, connaissance, consigne exacte) en un seul appel court.
export const EXAMEN = {
  question:
    "Réponds exactement sur trois lignes, sans rien ajouter :\nLigne 1 : le résultat de 17 × 23.\nLigne 2 : la capitale de l'Australie.\nLigne 3 : le mot « bonjour » écrit à l'envers.",
  noter: (t) => {
    const s = sansPensee(String(t || "")).toLowerCase();
    return (/\b391\b/.test(s) ? 1 : 0) + (/canberra/.test(s) ? 1 : 0) + (/ruojnob/.test(s) ? 1 : 0);
  },
};
