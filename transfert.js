// ONNAÏA — TRANSFERT vers un autre appareil, sans compte ni serveur.
// Les données sont compressées puis CHIFFRÉES (AES-GCM 256 bits, clé dérivée d'un code de 12 caractères par PBKDF2-SHA-256)
// dans un fichier que l'utilisateur envoie lui-même (AirDrop, mail, messagerie…). Sans le code, le fichier est illisible.
// Le code s'affiche à l'écran (et en QR code) : il ne passe jamais par Internet avec le fichier.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans I, L, O, 0, 1 (faciles à confondre)
const ENTETE = [0x4e, 0x58, 0x54, 0x31]; // « NXT1 »
const ITERATIONS = 210000;
const te = new TextEncoder(), td = new TextDecoder();

/** Code de transfert, ex. « K7QM-2XPA-RT9C » (environ 59 bits de hasard). */
export function genererCode() {
  const r = crypto.getRandomValues(new Uint8Array(12));
  const c = [...r].map((x) => ALPHABET[x % ALPHABET.length]).join("");
  return c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8);
}
/** Code saisi par l'utilisateur, nettoyé (minuscules, espaces, tirets). null si invalide. */
export function normaliserCode(s) {
  const c = String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 12 && [...c].every((x) => ALPHABET.includes(x)) ? c.slice(0, 4) + "-" + c.slice(4, 8) + "-" + c.slice(8) : null;
}
async function cle(code, sel) {
  const base = await crypto.subtle.importKey("raw", te.encode(code.replace(/-/g, "")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: ITERATIONS, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const flux = async (octets, transfo) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(transfo)).arrayBuffer());

/** Données -> octets chiffrés (Uint8Array). */
export async function emballer(donnees, code) {
  const json = te.encode(JSON.stringify(donnees));
  const zip = typeof CompressionStream === "function" ? await flux(json, new CompressionStream("gzip")) : json;
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await cle(code, sel), zip));
  const out = new Uint8Array(4 + 1 + 16 + 12 + chiffre.length);
  out.set(ENTETE, 0); out[4] = typeof CompressionStream === "function" ? 1 : 0; out.set(sel, 5); out.set(iv, 21); out.set(chiffre, 33);
  return out;
}
/** Octets chiffrés -> données. Erreur « format » (pas un fichier Onnaïa) ou « code » (mauvais code ou fichier abîmé). */
export async function deballer(octets, code) {
  const o = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  if (o.length < 50 || ENTETE.some((x, i) => o[i] !== x)) throw new Error("format");
  let clair;
  try { clair = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: o.slice(21, 33) }, await cle(code, o.slice(5, 21)), o.slice(33))); }
  catch { throw new Error("code"); }
  const json = o[4] === 1 ? await flux(clair, new DecompressionStream("gzip")) : clair;
  const d = JSON.parse(td.decode(json));
  if (!d || d.app !== "ONNAÏA" || d.type !== "transfert") throw new Error("format");
  return d;
}

// ---------- Fusion : rien n'est effacé, rien n'est en double ----------
const liste = (x) => (Array.isArray(x) ? x : []);
const dateConv = (c) => +(c.u || c.d || (c.m && c.m.length && c.m[c.m.length - 1].t) || 0) || 0;
/**
 * local, recu : { convs, projets, assistants, routines, memoires, instructions, saved }.
 * -> { resultat (mêmes clés), ajouts: { conversations, projets, assistants, routines, souvenirs, favoris } }
 */
export function fusionner(local, recu) {
  const L = local || {}, R = recu || {}, ajouts = { conversations: 0, projets: 0, assistants: 0, routines: 0, souvenirs: 0, favoris: 0 };
  // conversations : par identifiant ; si la même existe, on garde la plus complète
  const convs = liste(L.convs).slice(), parId = new Map(convs.map((c, i) => [c.id, i]));
  for (const c of liste(R.convs)) {
    if (!c || !c.id || !Array.isArray(c.m)) continue;
    if (!parId.has(c.id)) { parId.set(c.id, convs.length); convs.push(c); ajouts.conversations++; }
    else { const i = parId.get(c.id); if (c.m.length > convs[i].m.length) { convs[i] = { ...c, pin: convs[i].pin || c.pin }; ajouts.conversations++; } }
  }
  convs.sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || dateConv(b) - dateConv(a));
  const parCle = (l, r, k, compteur) => { const out = liste(l).slice(), vus = new Set(out.map(k)); for (const x of liste(r)) { if (!x) continue; const c = k(x); if (!vus.has(c)) { vus.add(c); out.push(x); ajouts[compteur]++; } } return out; };
  const projets = parCle(L.projets, R.projets, (p) => p.id || p.nom, "projets");
  const assistants = liste(L.assistants).slice();
  for (const a of liste(R.assistants)) {
    if (!a || !a.nom) continue;
    const meme = assistants.find((x) => x.nom === a.nom && x.consignes === a.consignes);
    if (!meme) { assistants.push(a); ajouts.assistants++; }
    else if (liste(a.docs).length && !liste(meme.docs).length) meme.docs = a.docs;
  }
  const routines = parCle(L.routines, R.routines, (r) => r.id || r.demande, "routines");
  const memoires = parCle(L.memoires, R.memoires, (m) => JSON.stringify(m), "souvenirs");
  const saved = parCle(L.saved, R.saved, (m) => JSON.stringify(m && (m.c || m)).slice(0, 500), "favoris");
  const instructions = String(L.instructions || "").trim() ? L.instructions : R.instructions || "";
  return { resultat: { convs, projets, assistants, routines, memoires, instructions, saved }, ajouts };
}
