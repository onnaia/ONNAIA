// Réglages fixes d’ONNAÏA (public).
// Les clés Groq / OpenRouter / Tavily / Cloudflare NE SONT PAS ici : ce sont des secrets du Worker Cloudflare.
export const VERSION = "3.9.5";
export const WORKER_URL = "https://onnaia-relais.onnaia.workers.dev/";
// Fournisseurs proposés pour ajouter une IA personnelle (API de type OpenAI).
// « cat » : fournisseur dont Onnaïa connaît déjà les modèles → l'IA personnelle remplace alors les crédits partagés d’Onnaïa.
export const MODELES_PERSO = [
  { nom: "Groq", cat: "groq", url: "https://api.groq.com/openai/v1", model: "*", aide: "console.groq.com/keys" },
  { nom: "OpenRouter", cat: "openrouter", url: "https://openrouter.ai/api/v1", model: "*", aide: "openrouter.ai/keys" },
  { nom: "Cloudflare", cat: "cloudflare", url: "https://api.cloudflare.com/client/v4/accounts/TON_ACCOUNT_ID/ai/v1", model: "*", aide: "dash.cloudflare.com → Workers AI → Utiliser l'API REST (remplace TON_ACCOUNT_ID dans l'adresse)" },
  { nom: "OpenAI", url: "https://api.openai.com/v1", model: "*", aide: "platform.openai.com/api-keys" },
  { nom: "Google Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai", model: "*", aide: "aistudio.google.com/apikey" },
  { nom: "Mistral", url: "https://api.mistral.ai/v1", model: "*", aide: "console.mistral.ai/api-keys" },
  { nom: "NVIDIA", url: "https://integrate.api.nvidia.com/v1", model: "*", aide: "build.nvidia.com (clé nvapi-…) : texte, images, vidéo Cosmos. Clé d'essai : usage personnel et tests seulement, n'y mets pas de données personnelles" },
  { nom: "DeepSeek", url: "https://api.deepseek.com/v1", model: "*", aide: "platform.deepseek.com/api_keys" },
  { nom: "xAI (Grok)", url: "https://api.x.ai/v1", model: "*", aide: "console.x.ai" },
  { nom: "Together AI", url: "https://api.together.xyz/v1", model: "*", aide: "api.together.ai/settings/api-keys" },
  { nom: "Cerebras", url: "https://api.cerebras.ai/v1", model: "*", aide: "cloud.cerebras.ai" },
  { nom: "Fireworks", url: "https://api.fireworks.ai/inference/v1", model: "*", aide: "fireworks.ai/account/api-keys" },
  // v2.5 : liste agrandie (adresses compatibles OpenAI vérifiées dans la documentation de chaque fournisseur)
  { nom: "OVHcloud", url: "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1", model: "*", aide: "ovhcloud.com → Public Cloud → AI Endpoints → clés API (hébergé en France)" },
  { nom: "Kilo", url: "https://api.kilo.ai/api/gateway", model: "*", aide: "app.kilo.ai → API Keys" },
  { nom: "Ollama", url: "https://ollama.com/v1", model: "*", aide: "ollama.com/settings/keys (modèles Ollama Cloud)" },
  { nom: "SambaNova", url: "https://api.sambanova.ai/v1", model: "*", aide: "cloud.sambanova.ai → API Keys" },
  { nom: "Cohere", url: "https://api.cohere.ai/compatibility/v1", model: "*", aide: "dashboard.cohere.com/api-keys", defauts: ["command-a-03-2025", "command-r-plus-08-2024", "command-r7b-12-2024", "command-a-reasoning-08-2025"] },
  { nom: "Pollinations", url: "https://gen.pollinations.ai/v1", model: "*", aide: "enter.pollinations.ai", defauts: ["openai", "openai-large", "mistral", "deepseek"] },
  { nom: "Hugging Face", url: "https://router.huggingface.co/v1", model: "*", aide: "huggingface.co/settings/tokens (jeton avec le droit « Inference Providers »)" },
  { nom: "fal", url: "https://queue.fal.run", model: "*", aide: "fal.ai/dashboard/keys (payant à l'usage) : images, vidéos (Veo, Kling…), musique — passe par le relais Onnaïa" },
  { nom: "Stability AI", url: "https://api.stability.ai", model: "*", aide: "platform.stability.ai/account/keys (crédits) : images Stable Image Ultra, Core, SD 3.5" },
  { nom: "ElevenLabs", url: "https://api.elevenlabs.io/v1", model: "*", aide: "elevenlabs.io/app/settings/api-keys : voix très naturelles, dictée (Scribe), musique selon l'offre" },
  { nom: "Replicate", url: "https://api.replicate.com/v1", model: "*", aide: "replicate.com/account/api-tokens (payant à l'usage) : images, vidéos, musique, voix — passe par le relais Onnaïa" },
  { nom: "Anthropic (Claude)", url: "https://api.anthropic.com/v1", model: "*", aide: "console.anthropic.com → API Keys (payant)", defauts: ["claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-5-5"] } /* liste lue par l'adaptateur Anthropic ; les « défauts » ne servent que si la liste est indisponible */,
  { nom: "Perplexity", url: "https://api.perplexity.ai", model: "*", aide: "perplexity.ai/settings/api (payant, réponses avec recherche web)", sansListe: true, defauts: ["sonar-pro", "sonar", "sonar-reasoning-pro"] },
  { nom: "DeepInfra", url: "https://api.deepinfra.com/v1/openai", model: "*", aide: "deepinfra.com/dash/api_keys" },
  { nom: "Hyperbolic", url: "https://api.hyperbolic.xyz/v1", model: "*", aide: "app.hyperbolic.xyz/settings" },
  { nom: "Scaleway", url: "https://api.scaleway.ai/v1", model: "*", aide: "console.scaleway.com → Generative APIs (hébergé en France)" },
  { nom: "Moonshot (Kimi)", url: "https://api.moonshot.ai/v1", model: "*", aide: "platform.moonshot.ai/console/api-keys" },
  { nom: "Nebius", url: "https://api.studio.nebius.com/v1", model: "*", aide: "studio.nebius.com → API Keys" },
  { nom: "GitHub Models", url: "https://models.github.ai/inference", model: "*", aide: "github.com/settings/tokens (jeton avec le droit « models »)" },
  { nom: "Autre", url: "", model: "*", aide: "Adresse d'une API compatible OpenAI + ta clé : Onnaïa trouve les modèles toute seule." },
];
