// catalogues-modeles.js — Catalogue des IA connues (Cloudflare, Puter, Groq, OpenRouter) : niveaux
// par fonction, coût, vitesse attendue avant toute mesure.
import { CATALOGUE_FAL, estFal } from "./adaptateur-fal.js";
import { CATALOGUE_NVIDIA_VISUEL, estNvidia } from "./adaptateur-nvidia.js";
import { CATALOGUE_STABILITY, estStability } from "./adaptateur-stability.js";

// ============================================================
// ANNUAIRE — fonctionnalité -> IA (transports), dans l'ordre du moins coûteux au plus coûteux.
// Il ne décide jamais de l'intention : le cerveau (comprendre) choisit la fonctionnalité, l'annuaire choisit l'IA.
// Bascule silencieuse : si une IA échoue, la suivante prend le relais. Panne totale = on le dit, on n'invente rien.
// Une panne de MODÈLE n'écarte que ce modèle ; une panne de FOURNISSEUR écarte tous ses modèles quelques minutes.
// ============================================================

// ===== v2.0 : catalogue des IA (données). [modèle, coût relatif, niveaux 1-5 par fonctionnalité, (gratuit)] =====
const _N = (n, o = {}) => ({
  general: n,
  explication_simple: n,
  code: n,
  creative: n,
  translation: n,
  long_context: n,
  ...o,
});

export const CATALOGUE_CF = [
  // Modèles Workers AI vérifiés (nov. 2026) et utilisables avec le forfait gratuit. Les modèles « Workers Paid » (glm-5.3, deepseek-v4.1-flash…) ne sont volontairement pas listés.
  ["@cf/ibm-granite/granite-4.0-h-micro", 1, { general: 1 }],
  [
    "@cf/zai-org/glm-4.7-flash",
    2,
    { general: 3, explication_simple: 3, code: 3, translation: 3, long_context: 3 },
  ],
  ["@cf/meta/llama-3.1-8b-instruct-fast", 2, { general: 2, explication_simple: 3, translation: 3 }],
  [
    "@cf/google/gemma-4-26b-a4b-it",
    3,
    { general: 4, explication_simple: 4, creative: 4, translation: 4, long_context: 3, code: 3 },
  ],
  ["@cf/openai/gpt-oss-20b", 4, { general: 4, explication_simple: 4, code: 4, long_context: 3 }],
  [
    "@cf/mistralai/mistral-small-3.1-24b-instruct",
    6,
    { general: 4, explication_simple: 4, creative: 4, translation: 4, long_context: 4, code: 3 },
  ],
  [
    "@cf/openai/gpt-oss-120b",
    8,
    { general: 5, explication_simple: 5, code: 5, long_context: 4, creative: 4 },
  ],
  ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", 8, _N(4)],
  [
    "@cf/qwen/qwen3.8-27b",
    9,
    { general: 5, explication_simple: 5, code: 4, translation: 4, long_context: 4, creative: 4 },
  ],
  ["@cf/qwen/qwen2.5-coder-32b-instruct", 10, { code: 4 }], // ancien (2024) : suit mal les consignes longues, jamais devant les meilleurs
];

// Puter : crédits du compte de l'utilisateur (« User-Pays »). Identifiants vérifiés sur developer.puter.com (nov. 2026).
export const CATALOGUE_PUTER = [
  ["openai/gpt-5.4-nano", 1, { general: 3, explication_simple: 3, translation: 3, code: 3 }],
  [
    "google/gemini-3.8-flash",
    2,
    { general: 4, explication_simple: 4, creative: 4, translation: 5, long_context: 5, code: 4 },
  ],
  ["mistralai/mistral-small-2603", 2, { general: 4, explication_simple: 4, creative: 4, translation: 4 }],
  ["openai/gpt-5.4-mini", 3, { general: 4, explication_simple: 4, code: 4, translation: 4 }],
  ["deepseek/deepseek-v4-pro", 5, { code: 5, general: 5, long_context: 4 }],
  ["qwen/qwen4-max", 6, { general: 5, translation: 5, code: 5, explication_simple: 5 }],
  ["moonshotai/kimi-k3", 7, { long_context: 5, general: 5 }],
  ["anthropic/claude-sonnet-5-5", 9, _N(5)],
  ["openai/gpt-5.5", 10, _N(5)],
  ["anthropic/claude-opus-5-5", 14, _N(5)],
];

// Groq (via le Worker, clé en secret) : uniquement des modèles « production » (les préversions Groq sont réservées à l'évaluation). [modèle, coût relatif, niveaux 1-5]
export const CATALOGUE_GROQ = [
  [
    "openai/gpt-oss-20b",
    3,
    { general: 4, explication_simple: 4, code: 4, long_context: 3, translation: 3, creative: 3 },
  ],
  [
    "openai/gpt-oss-120b",
    7,
    { general: 5, explication_simple: 5, code: 5, long_context: 4, creative: 4, translation: 4 },
  ],
];

// OpenRouter (via le Worker) : modèles gratuits « :free » présents au catalogue, vérifiés le 08/12/2026.
// Ensuite, la mise à jour MENSUELLE ajoute toute seule les nouveaux modèles gratuits (NIVEAU_NOUVEAU_OR) et écarte les disparus.
export const CATALOGUE_OR = [
  ["recursive/flint-v1.1:free", 1, { general: 3, explication_simple: 2, code: 3 }],
  ["meta/muse-ember-1.1:free", 2, { general: 3, explication_simple: 3, translation: 3, long_context: 3 }],
  ["openrouter/free", 3, { general: 3, explication_simple: 3, code: 3, creative: 3, translation: 3 }],
  [
    "google/gemma-4-26b-a4b-it:free",
    4,
    { general: 4, explication_simple: 4, creative: 4, translation: 4, long_context: 3, code: 3 },
  ],
  [
    "google/gemma-4-31b-it:free",
    3,
    { general: 4, explication_simple: 4, creative: 4, translation: 5, long_context: 3, code: 3 },
  ], // 3.6.3 : le secours OpenRouter choisi (Gemma 4 31B)
  // 3.9.0 : retirés car absents du catalogue OpenRouter le 08/12/2026 : liquid/lfm-2.5-2.6b, liquid/lfm-3-1.7b, recursive/flint-v1.0,
  // xingchen-agi/xing4.0-29b-a4b, dots-studio/dots-3-note-preview, nvidia/nemotron-3.5-lightning, nvidia/nemotron-3-nano-omni-30b-a3b-reasoning.
];

// Niveau de départ d'un modèle gratuit apparu chez OpenRouter (mise à jour mensuelle) : prudent, puis corrigé par les mesures réelles.
export const NIVEAU_NOUVEAU_OR = { general: 3, explication_simple: 3, creative: 3, translation: 3 };

export const CATALOGUES = {
  cloudflare: CATALOGUE_CF,
  puter: CATALOGUE_PUTER,
  groq: CATALOGUE_GROQ,
  openrouter: CATALOGUE_OR,
};

// Vitesse attendue (ms) avant toute mesure sur l'appareil : mesurée sur un banc réel (mêmes 6 questions, vraie consigne
// Onnaïa, 30/11/2026). Ensuite, c'est la vitesse réellement observée chez l'utilisateur qui compte.
export const VITESSES = {
  "openai/gpt-oss-20b": 900,
  "openai/gpt-oss-120b": 1200,
  "@cf/ibm-granite/granite-4.0-h-micro": 2700,
  "@cf/meta/llama-3.1-8b-instruct-fast": 2500,
  "@cf/openai/gpt-oss-20b": 5000,
  "@cf/qwen/qwen3.8-27b": 5000,
  "@cf/mistralai/mistral-small-3.1-24b-instruct": 5500,
  "@cf/openai/gpt-oss-120b": 6700,
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": 10500,
  "@cf/google/gemma-4-26b-a4b-it": 14900,
  "@cf/qwen/qwen2.5-coder-32b-instruct": 8000,
  "@cf/zai-org/glm-4.7-flash": 37000,
  "recursive/flint-v1.1:free": 26000,
  "openrouter/free": 16000,
};

// 3.6.3 : OpenRouter estimé à 6 s (au lieu de 15 s) : avec 15 s, tous ses modèles passaient pour « lents » et n'étaient jamais choisis
// (journal 2/12 : 0 réponse OpenRouter sur 59). La vitesse réellement mesurée sur l'appareil remplace ensuite cette estimation.
export const VITESSE_DEFAUT = { groq: 1500, cloudflare: 7000, openrouter: 6000, puter: 4000 };

/** Modèles qu'un fournisseur propose mais ne liste pas (adaptateurs) : ajoutés à sa liste pour être rangés par fonction. */
export const catalogueSupplementaire = (url) =>
  estNvidia(url) ? CATALOGUE_NVIDIA_VISUEL : catalogueSupplementaireTous(url);

/** Modèles qu'un fournisseur propose mais ne liste pas (adaptateurs) : ajoutés à sa liste pour être rangés par fonction. */
export const catalogueSupplementaireTous = (url) =>
  estFal(url) ? CATALOGUE_FAL : estStability(url) ? CATALOGUE_STABILITY : [];
