// ONNAÏA — rend lisible une vidéo que le téléphone ne sait pas lire (Cosmos de NVIDIA renvoie du VP9 dans un MP4 :
// l'iPhone affiche un bouton lecture barré). Tout se fait sur l'appareil : la vidéo est décodée image par image
// (WebCodecs) puis ré-enregistrée (MediaRecorder) dans un format que le téléphone lit. Rien n'est envoyé ailleurs.

// --- Lecture minimale d'un MP4 : codec, taille, et emplacement de chaque image ---
function boites(dv, debut, fin) {
  const out = [];
  for (let p = debut; p + 8 <= fin;) {
    let t = dv.getUint32(p), ent = 8;
    const type = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
    if (t === 1) { t = Number(dv.getBigUint64(p + 8)); ent = 16; } else if (t === 0) t = fin - p;
    if (t < ent || p + t > fin) break;
    out.push({ type, debut: p + ent, fin: p + t });
    p += t;
  }
  return out;
}
const trouver = (dv, b, chemin) => { let cur = b; for (const n of chemin) { const x = boites(dv, cur.debut, cur.fin).find((y) => y.type === n); if (!x) return null; cur = x; } return cur; };

export function lireMp4(buf) {
  const dv = new DataView(buf), racine = { debut: 0, fin: buf.byteLength };
  const moov = trouver(dv, racine, ["moov"]);
  if (!moov) return null;
  for (const trak of boites(dv, moov.debut, moov.fin).filter((b) => b.type === "trak")) {
    const hdlr = trouver(dv, trak, ["mdia", "hdlr"]);
    if (!hdlr || String.fromCharCode(...new Uint8Array(buf, hdlr.debut + 8, 4)) !== "vide") continue;
    const stbl = trouver(dv, trak, ["mdia", "minf", "stbl"]), mdhd = trouver(dv, trak, ["mdia", "mdhd"]);
    if (!stbl || !mdhd) return null;
    const v = dv.getUint8(mdhd.debut), echelle = dv.getUint32(mdhd.debut + (v === 1 ? 20 : 12));
    const stsd = trouver(dv, stbl, ["stsd"]), entree = stsd.debut + 8;
    const codec4 = String.fromCharCode(...new Uint8Array(buf, entree + 4, 4)), largeur = dv.getUint16(entree + 32), hauteur = dv.getUint16(entree + 34);
    let codec = codec4;
    if (codec4 === "vp09") {
      const vpcc = boites(dv, entree + 86, entree + dv.getUint32(entree)).find((b) => b.type === "vpcC");
      const pp = (x) => String(x).padStart(2, "0");
      codec = vpcc ? "vp09." + pp(dv.getUint8(vpcc.debut + 4)) + "." + pp(dv.getUint8(vpcc.debut + 5)) + "." + pp(dv.getUint8(vpcc.debut + 6) >> 4) : "vp09.00.10.08";
    }
    // Tailles, morceaux, durées, images clés
    const stsz = trouver(dv, stbl, ["stsz"]), stsc = trouver(dv, stbl, ["stsc"]), stts = trouver(dv, stbl, ["stts"]);
    const stco = trouver(dv, stbl, ["stco"]) || trouver(dv, stbl, ["co64"]), large = !trouver(dv, stbl, ["stco"]), stss = trouver(dv, stbl, ["stss"]);
    const tailleFixe = dv.getUint32(stsz.debut + 4), n = dv.getUint32(stsz.debut + 8), tailles = [];
    for (let i = 0; i < n; i++) tailles.push(tailleFixe || dv.getUint32(stsz.debut + 12 + i * 4));
    const nMorceaux = dv.getUint32(stco.debut + 4), morceaux = [];
    for (let i = 0; i < nMorceaux; i++) morceaux.push(large ? Number(dv.getBigUint64(stco.debut + 8 + i * 8)) : dv.getUint32(stco.debut + 8 + i * 4));
    const regles = []; for (let i = 0, k = dv.getUint32(stsc.debut + 4); i < k; i++) regles.push([dv.getUint32(stsc.debut + 8 + i * 12), dv.getUint32(stsc.debut + 12 + i * 12)]);
    const durees = []; for (let i = 0, k = dv.getUint32(stts.debut + 4); i < k; i++) { const c = dv.getUint32(stts.debut + 8 + i * 8), d = dv.getUint32(stts.debut + 12 + i * 8); for (let j = 0; j < c; j++) durees.push(d); }
    const cles = stss ? new Set(Array.from({ length: dv.getUint32(stss.debut + 4) }, (_, i) => dv.getUint32(stss.debut + 8 + i * 4) - 1)) : null;
    const images = []; let s = 0, t = 0;
    for (let m = 0; m < nMorceaux && s < n; m++) {
      const r = regles.filter((x) => x[0] <= m + 1).pop(), parMorceau = r ? r[1] : 1;
      let pos = morceaux[m];
      for (let j = 0; j < parMorceau && s < n; j++, s++) { images.push({ pos, taille: tailles[s], t: t / echelle, cle: cles ? cles.has(s) : true }); pos += tailles[s]; t += durees[s] || durees[durees.length - 1] || 1; }
    }
    const duree = t / echelle;
    return { codec, codec4, largeur, hauteur, images, duree, fps: images.length > 1 && duree > 0 ? images.length / duree : 24 };
  }
  return null;
}

/** La vidéo est-elle lisible ici ? (false si on est sûr que non) */
export function lisibleIci(infos) {
  if (!infos || infos.codec4 !== "vp09") return true;
  try { return !!document.createElement("video").canPlayType('video/mp4; codecs="' + infos.codec + '"'); } catch { return true; }
}

/**
 * Rend une vidéo lisible sur cet appareil. -> { blob, converti, illisible }
 * converti : une nouvelle vidéo a été faite ; illisible : impossible ici (proposer de la télécharger, VLC la lit).
 */
export async function videoLisible(blob, { surProgres = null, signal = null } = {}) {
  let infos = null;
  try { infos = lireMp4(await blob.arrayBuffer()); } catch { infos = null; }
  if (lisibleIci(infos)) return { blob, converti: false, illisible: false };
  try { return { blob: await convertir(blob, infos, { surProgres, signal }), converti: true, illisible: false }; }
  catch (e) { return { blob, converti: false, illisible: true, raison: String(e && e.message || e).slice(0, 160) }; }
}

async function convertir(blob, infos, { surProgres, signal }) {
  if (!window.VideoDecoder || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error("conversion impossible sur cet appareil");
  const config = { codec: infos.codec, codedWidth: infos.largeur, codedHeight: infos.hauteur };
  const ok = await VideoDecoder.isConfigSupported(config).catch(() => ({ supported: false }));
  if (!ok.supported) throw new Error("ce téléphone ne sait pas décoder ce format");
  const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp8", "video/webm"].find((x) => MediaRecorder.isTypeSupported(x));
  if (!type) throw new Error("enregistrement vidéo impossible ici");
  const buf = await blob.arrayBuffer(), fps = Math.max(1, Math.min(60, Math.round(infos.fps)));
  const toile = document.createElement("canvas"); toile.width = infos.largeur; toile.height = infos.hauteur;
  const ctx = toile.getContext("2d"), flux = toile.captureStream(fps);
  const enr = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: Math.min(8e6, infos.largeur * infos.hauteur * fps * 0.25) }), parts = [];
  enr.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
  const file = []; let erreur = null;
  const dec = new VideoDecoder({ output: (f) => file.push(f), error: (e) => { erreur = e; } });
  dec.configure(config);
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, toile.width, toile.height);
  enr.start(500);
  const total = infos.images.length, pas = 1000 / fps, t0 = performance.now();
  let envoyees = 0, montrees = 0;
  try {
    while (montrees < total) {
      if (signal && signal.aborted) throw new Error("annulé");
      if (erreur) throw erreur;
      // Alimente le décodeur sans prendre trop d'avance (mémoire du téléphone)
      while (envoyees < total && file.length + dec.decodeQueueSize < 6) {
        const im = infos.images[envoyees];
        dec.decode(new EncodedVideoChunk({ type: im.cle || envoyees === 0 ? "key" : "delta", timestamp: Math.round(im.t * 1e6), data: new Uint8Array(buf, im.pos, im.taille) }));
        envoyees++;
        if (envoyees === total) dec.flush().catch((e) => { erreur = e; });
      }
      // Montre chaque image à son heure : l'enregistreur capte l'animation en temps réel
      const due = t0 + montrees * pas;
      if (file.length && performance.now() >= due) {
        const f = file.shift(); ctx.drawImage(f, 0, 0, toile.width, toile.height); f.close(); montrees++;
        surProgres && surProgres(Math.round((montrees / total) * 100));
      }
      await new Promise((r) => setTimeout(r, file.length ? Math.max(0, Math.min(pas / 2, due - performance.now())) : 4));
      if (performance.now() - t0 > total * pas + 20000) throw new Error("conversion trop longue");
    }
    await new Promise((r) => setTimeout(r, pas * 2));
  } finally {
    file.forEach((f) => { try { f.close(); } catch {} });
    try { dec.close(); } catch {}
  }
  const fini = new Promise((r) => { enr.onstop = r; });
  enr.stop(); await fini;
  flux.getTracks().forEach((t) => t.stop());
  const sortie = new Blob(parts, { type: enr.mimeType || type });
  if (sortie.size < 1000) throw new Error("vidéo convertie vide");
  return sortie;
}
