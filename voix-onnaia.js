// voix-onnaia.js — La « bouche » : voix unique d’Onnaïa, sans nom de fournisseur.
import { cap } from "./utilitaires-texte.js";

// ---------- 4. BOUCHE — voix unique Onnaïa ----------
export function voixOnnaia(texteBrut) {
  let s = String(texteBrut || "").trim();
  // Enlève les auto-présentations de fournisseur, sans toucher au contenu / à la vérité.
  s = s.replace(
    /en tant que (claude|chatgpt|gpt|gemini|llama|mistral|deepseek|grok|une ia|un ia|un assistant ia)[^,\n]*,?\s*/gi,
    "",
  );
  s = s.replace(/je suis (claude|chatgpt|gpt|gemini|llama|mistral|deepseek|grok)[^,\n]*,?\s*/gi, "");
  s = s.replace(/en tant qu['’]ia[^.\n]*[.\n]?/gi, "");
  s = s.replace(/je suis une ia[^.\n]*[.\n]?/gi, "");
  s = s.replace(
    /\b(propulse par|powered by|fourni par) (claude|chatgpt|gpt|gemini|groq|cloudflare|openrouter)[^.\n]*/gi,
    "",
  );
  const retire = s !== String(texteBrut || "").trim();
  s = s
    .replace(/[ \t]+(?=\n|$)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!s) return s;
  // v1.1 : le contenu n'est jamais modifié. Majuscule rendue seulement si on vient de retirer une auto-présentation en tête de phrase.
  if (retire && /^[a-zà-ÿ]/.test(s)) s = cap(s);
  return s;
}
