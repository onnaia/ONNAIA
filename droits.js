// ONNAÏA — DROITS : le SEUL endroit qui décide ce que chaque offre permet (modèles, quotas, clés personnelles, priorité, publicité).
// Le reste de l'appli ne teste jamais une offre directement : il demande peut("byok"), quota("messages"), etc.
// Passer au freemium = brancher la vraie offre de l'utilisateur dans offreActuelle() (compte, achat…) ; rien d'autre ne change.
//
// Trois façons d'appeler une IA, toujours séparées :
//   - « partage » : les IA gratuites communes (Cloudflare, Groq, OpenRouter…) via le relais, quotas partagés ;
//   - « byok »    : la clé de l'utilisateur (gardée sur son appareil, jamais journalisée, jamais stockée par le relais) ;
//   - « service » : une clé payante fournie par Onnaïa (offre Ultra, gérée par le relais, jamais envoyée à l'appareil).
// Important : un quota ou un droit vérifié sur l'appareil n'est qu'un confort d'affichage ; la vraie limite sera vérifiée
// par le relais (sinon il suffirait de modifier l'appli pour la contourner).

export const OFFRES = {
  gratuit: { nom: "Gratuit", sources: ["partage"], byok: false, pub: true, priorite: 0, quotas: { messages: 60, images: 5, web: 20, vision: 10, transcription: 10 } },
  pro: { nom: "Pro", sources: ["partage", "byok"], byok: true, pub: false, priorite: 1, quotas: { messages: 300, images: 25, web: 100, vision: 50, transcription: 60, byok: 2000 } },
  ultra: { nom: "Ultra", sources: ["partage", "byok", "service"], byok: true, pub: false, priorite: 2, quotas: { messages: 1000, images: 80, web: 300, vision: 150, transcription: 200, byok: 5000, service: 400 } },
  // Phase actuelle (mise au point, pas de comptes) : tout est ouvert, sans limite ni publicité.
  fondateur: { nom: "Fondateur", sources: ["partage", "byok", "service"], byok: true, pub: false, priorite: 2, quotas: null },
};

let offre = "fondateur";
/** L'offre de l'utilisateur. Aujourd'hui : « fondateur » (pas de comptes). Demain : lue depuis le compte vérifié par le relais. */
export const offreActuelle = () => OFFRES[offre] ? offre : "fondateur";
export const definirOffre = (k) => { if (OFFRES[k]) offre = k; return offreActuelle(); };
export const infoOffre = () => ({ cle: offreActuelle(), ...OFFRES[offreActuelle()] });

/** Le droit d'utiliser une capacité : "byok", "pub" (afficher de la publicité), "source:service"… */
export function peut(capacite) {
  const o = OFFRES[offreActuelle()];
  if (capacite === "byok") return !!o.byok;
  if (capacite === "pub") return !!o.pub;
  if (capacite.startsWith("source:")) return o.sources.includes(capacite.slice(7));
  return true;
}
/** Quota du jour pour un type d'usage (null = illimité). */
export const quota = (type) => { const q = OFFRES[offreActuelle()].quotas; return q && q[type] != null ? q[type] : null; };
/** Priorité des requêtes en cas de charge (0 = normale) : envoyée au relais, qui pourra servir les offres payantes d'abord. */
export const priorite = () => OFFRES[offreActuelle()].priorite;

// Compteurs du jour (sur l'appareil, pour l'affichage) : restant("messages") → nombre ou null si illimité.
const jour = () => new Date().toISOString().slice(0, 10);
function lire() { try { const c = JSON.parse(localStorage.getItem("onnaia_usage") || "{}"); return c.j === jour() ? c : { j: jour(), n: {} }; } catch { return { j: jour(), n: {} }; } }
export function compter(type, n = 1) { const c = lire(); c.n[type] = (c.n[type] || 0) + n; try { localStorage.setItem("onnaia_usage", JSON.stringify(c)); } catch {} return c.n[type]; }
export function restant(type) { const q = quota(type); if (q == null) return null; return Math.max(0, q - (lire().n[type] || 0)); }
export const usageDuJour = () => ({ ...lire().n });
