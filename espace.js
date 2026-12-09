// espace.js — Protection des données sur l'appareil (3.9.0).
// Règle : Onnaïa n'efface JAMAIS rien toute seule (ni conversation, ni création, ni fichier). Quand l'espace manque,
// il prévient l'utilisateur avec un message clair et un accès direct à ses créations ; c'est lui qui choisit quoi supprimer.
// - proteger() : demande au navigateur de ne pas vider les données d’Onnaïa quand l'appareil manque de place.
// - signalerPlein() : appelé par tout enregistrement qui échoue ; prévient (au plus une fois toutes les 10 min).
// - verifier() : contrôle discret au démarrage et après chaque création ; prévient AVANT que ce soit plein (85 %).

export const MESSAGE_PLEIN =
  "L'espace de stockage d’Onnaïa est presque plein. Pour ne perdre aucune donnée, libère de la place : " +
  "enregistre sur ton appareil ou supprime d'anciennes créations et conversations.";

const EVENEMENT = "onnaia-espace-plein",
  INTERVALLE = 10 * 60e3,
  SEUIL = 0.85,
  LOCAL_MAX = 5e6; // localStorage : environ 5 millions de caractères selon les navigateurs

let dernier = 0;

/** Prévient l'interface (qui affiche le message). `raison` sert au journal technique. */
export function signalerPlein(raison = "inconnue") {
  const t = Date.now();
  if (t - dernier < INTERVALLE) return false;
  dernier = t;
  try {
    dispatchEvent(new CustomEvent(EVENEMENT, { detail: { raison } }));
  } catch {}
  return true;
}

/** L'interface s'abonne ici (une seule fois, au démarrage). */
export function quandPlein(fn) {
  try {
    addEventListener(EVENEMENT, (e) => fn((e && e.detail) || {}));
  } catch {}
}

/** Stockage protégé : le navigateur ne videra pas les données d’Onnaïa pour faire de la place. */
export async function proteger() {
  try {
    const s = navigator.storage;
    if (s && s.persist && !(await s.persisted())) return await s.persist();
    return true;
  } catch {
    return false;
  }
}

/** Taille approximative (en caractères) de ce qu’Onnaïa garde dans le stockage local. */
export function tailleLocale() {
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      n += k.length + (localStorage.getItem(k) || "").length;
    }
  } catch {}
  return n;
}

/** Prévient avant que l'espace soit plein. → "local" | "fichiers" | null */
export async function verifier() {
  if (tailleLocale() > LOCAL_MAX * SEUIL) return signalerPlein("local") ? "local" : null;
  try {
    const e = navigator.storage && navigator.storage.estimate && (await navigator.storage.estimate());
    if (e && e.quota && e.usage / e.quota > SEUIL) return signalerPlein("fichiers") ? "fichiers" : null;
  } catch {}
  return null;
}
