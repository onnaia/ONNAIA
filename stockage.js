// Images, vidéos et musiques conservées sur l'appareil (IndexedDB) : les conversations ne gardent que l'identifiant,
// le fichier revient à chaque ouverture. 3.9.0 : rien n'est jamais effacé tout seul ; au-delà des seuils, l'utilisateur est prévenu.
import { signalerPlein } from "./espace.js";
import { reparerVideo } from "./video-niveau.js";
const DB = "onnaia-images", ST = "i", SEUIL_NOMBRE = 400, SEUIL_OCTETS = 400e6;
let db = null, ready = null;
const ouvrir = () => (ready ??= new Promise((res) => {
  try {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: "id" });
    r.onsuccess = () => { db = r.result; res(db); };
    r.onerror = () => res(null); r.onblocked = () => res(null);
  } catch { res(null); }
}));
const req = (r) => new Promise((ok) => { r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
export const nouvelId = () => "img" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

async function versBlob(src) {
  if (src instanceof Blob) return src;
  const r = await fetch(src);                // data: ou https: (CORS requis pour https:)
  if (!r.ok) throw new Error("HTTP " + r.status);
  return await r.blob();
}
/** Enregistre une image (data:, blob:, https:). -> id, ou null si impossible (l'adresse https reste alors la seule trace). */
export async function garder(src, id = nouvelId()) {
  try {
    const d = await ouvrir(); if (!d) return null;
    const blob = await versBlob(src);
    if (!blob || !blob.size || !/^(image|video|audio)\//.test(blob.type || "image/jpeg")) return null; // images, et aussi vidéos et musiques créées avec une clé perso
    const ok = await new Promise((res) => { try { const tx = d.transaction(ST, "readwrite"); tx.objectStore(ST).put({ id, blob, t: Date.now(), n: blob.size }); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch { res(false); } });
    if (!ok) { signalerPlein("fichiers"); return null; }
    surveiller();
    return id;
  } catch { return null; }
}
/** -> adresse blob: utilisable dans <img>, ou null. */
export async function lire(id) {
  try {
    const d = await ouvrir(); if (!d || !id) return null;
    const row = await req(d.transaction(ST, "readonly").objectStore(ST).get(id));
    if (!row || !row.blob) return null;
    // 3.9.6 : vidéo de plus de 10 s créée avant le 17/12 (niveau H.264 6.2 refusé par l'iPhone) : en-tête corrigé à la volée
    return URL.createObjectURL(/^video\//.test(row.blob.type || "") ? await reparerVideo(row.blob) : row.blob);
  } catch { return null; }
}
export async function supprimer(ids) {
  try {
    const d = await ouvrir(); if (!d) return;
    const s = d.transaction(ST, "readwrite").objectStore(ST);
    for (const id of ids || []) if (id) s.delete(id);
  } catch {}
}
export async function toutEffacer() { try { const d = await ouvrir(); if (d) d.transaction(ST, "readwrite").objectStore(ST).clear(); } catch {} }
// 3.9.0 : plus d'effacement des plus anciens fichiers. Beaucoup de fichiers gardés → l'utilisateur est prévenu.
async function surveiller() {
  try {
    const d = await ouvrir(); if (!d) return;
    const rows = (await req(d.transaction(ST, "readonly").objectStore(ST).getAll())) || [];
    const total = rows.reduce((a, r) => a + (r.n || 0), 0);
    if (rows.length > SEUIL_NOMBRE || total > SEUIL_OCTETS) signalerPlein("fichiers");
  } catch {}
}
/** Toutes les images gardées : [{ id, blob }] (pour le transfert vers un autre appareil). */
export async function toutLire() {
  try {
    const d = await ouvrir(); if (!d) return [];
    const rows = await req(d.transaction(ST, "readonly").objectStore(ST).getAll());
    return (rows || []).filter((r) => r && r.id && r.blob).map((r) => ({ id: r.id, blob: r.blob }));
  } catch { return []; }
}
