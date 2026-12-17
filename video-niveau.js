// ONNAÏA — répare les vidéos de plus de 10 s créées par le serveur avant le 17/12 : au raccord des morceaux, la cadence
// était perdue et l'en-tête annonçait le niveau H.264 6.2, que l'iPhone refuse (vidéo noire, téléchargement impossible).
// L'image elle-même est bonne : seul ce chiffre est corrigé (en-tête « avcC » et SPS), sans réencoder, sur l'appareil.
// Toute autre vidéo est rendue telle quelle (même objet).

const MOOV_MAX = 16e6;
// Niveau H.264 4.1 : lu par tous les iPhone, il couvre jusqu'au 1080p à 30 images/s (8192 macroblocs par image,
// 245 760 par seconde) et le débit des vidéos du serveur. Au-delà, la vidéo est laissée telle quelle.
const NIVEAU = 41, MB_IMAGE = 8192, MB_SECONDE = 245760;

function boites(dv, debut, fin) {
  const out = [];
  for (let p = debut; p + 8 <= fin;) {
    let t = dv.getUint32(p), ent = 8;
    const type = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
    if (t === 1) { if (p + 16 > fin) break; t = Number(dv.getBigUint64(p + 8)); ent = 16; } else if (t === 0) t = fin - p;
    if (t < ent || p + t > fin) break;
    out.push({ type, debut: p + ent, fin: p + t });
    p += t;
  }
  return out;
}
const trouver = (dv, b, chemin) => {
  let cur = b;
  for (const n of chemin) { cur = boites(dv, cur.debut, cur.fin).find((y) => y.type === n); if (!cur) return null; }
  return cur;
};

// Emplacement de la boîte « moov » (en tête ou en fin de fichier), en ne lisant que les en-têtes des boîtes.
async function trouverMoov(blob) {
  for (let p = 0, n = 0; p + 8 <= blob.size && n < 64; n++) {
    const dv = new DataView(await blob.slice(p, p + 16).arrayBuffer());
    let t = dv.getUint32(0), ent = 8;
    if (t === 1) { if (dv.byteLength < 16) return null; t = Number(dv.getBigUint64(8)); ent = 16; } else if (t === 0) t = blob.size - p;
    if (t < ent || p + t > blob.size) return null;
    if (String.fromCharCode(dv.getUint8(4), dv.getUint8(5), dv.getUint8(6), dv.getUint8(7)) === "moov")
      return t <= MOOV_MAX ? { debut: p, fin: p + t, ent } : null;
    p += t;
  }
  return null;
}

// Images par seconde de la piste (durée et nombre d'images) ; 30 si on ne sait pas.
function cadence(dv, mdhd, stsz) {
  const v = dv.getUint8(mdhd.debut),
    echelle = dv.getUint32(mdhd.debut + (v === 1 ? 20 : 12)),
    duree = v === 1 ? Number(dv.getBigUint64(mdhd.debut + 24)) : dv.getUint32(mdhd.debut + 16),
    n = dv.getUint32(stsz.debut + 8);
  return echelle && duree && n ? n / (duree / echelle) : 30;
}

/** -> le même blob si rien à corriger, sinon une copie dont l'en-tête annonce un niveau lisible. Ne lève jamais d'erreur. */
export async function reparerVideo(blob) {
  try {
    if (!blob || !blob.size || !/^video\/(mp4|quicktime)\b/.test(blob.type || "video/mp4")) return blob;
    const m = await trouverMoov(blob);
    if (!m) return blob;
    const buf = await blob.slice(m.debut, m.fin).arrayBuffer(), dv = new DataView(buf);
    let change = false;
    for (const trak of boites(dv, m.ent, buf.byteLength).filter((b) => b.type === "trak")) {
      const mdhd = trouver(dv, trak, ["mdia", "mdhd"]), stbl = trouver(dv, trak, ["mdia", "minf", "stbl"]);
      const stsd = stbl && trouver(dv, stbl, ["stsd"]), stsz = stbl && trouver(dv, stbl, ["stsz"]);
      if (!mdhd || !stsd || !stsz || stsd.fin - stsd.debut < 8) continue;
      for (const e of boites(dv, stsd.debut + 8, stsd.fin)) {
        if (e.type !== "avc1" || e.fin - e.debut < 78) continue; // avc3 : SPS aussi dans l'image, on n'y touche pas
        const avcC = boites(dv, e.debut + 78, e.fin).find((b) => b.type === "avcC");
        if (!avcC || avcC.fin - avcC.debut < 7 || dv.getUint8(avcC.debut + 3) < 60) continue; // seul le niveau 6.x fautif
        const mbs = Math.ceil(dv.getUint16(e.debut + 24) / 16) * Math.ceil(dv.getUint16(e.debut + 26) / 16),
          fps = cadence(dv, mdhd, stsz);
        if (mbs > MB_IMAGE || mbs * fps > MB_SECONDE) continue; // vraie très grande vidéo : laissée telle quelle
        // Liste des SPS vérifiée en entier avant d'écrire quoi que ce soit
        const sps = [];
        let p = avcC.debut + 6, ok = true;
        for (let i = 0, k = dv.getUint8(avcC.debut + 5) & 31; i < k; i++) {
          if (p + 2 > avcC.fin) { ok = false; break; }
          const l = dv.getUint16(p);
          if (l < 4 || p + 2 + l > avcC.fin || (dv.getUint8(p + 2) & 31) !== 7) { ok = false; break; }
          sps.push(p + 2 + 3); // octet level_idc du SPS (après l'en-tête NAL, profile_idc et les drapeaux)
          p += 2 + l;
        }
        if (!ok || !sps.length) continue;
        dv.setUint8(avcC.debut + 3, NIVEAU);
        for (const q of sps) dv.setUint8(q, NIVEAU);
        change = true;
      }
    }
    return change ? new Blob([blob.slice(0, m.debut), buf, blob.slice(m.fin)], { type: blob.type || "video/mp4" }) : blob;
  } catch {
    return blob;
  }
}
