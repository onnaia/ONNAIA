// ONNAÏA — médias : audio, vidéo, dictée et retouche de photos.
// Tout ce qui peut se faire sur l'appareil s'y fait (décodage, découpage, images clés, retouches) : seul le strict
// nécessaire part vers le relais (l'audio à transcrire, une mosaïque d'images pour la vidéo).

const ATTENTE = (ms) => new Promise((ok) => setTimeout(ok, ms));
export const MAX_AUDIO_S = 30 * 60;      // 30 min au plus par fichier
const MORCEAU_S = 4 * 60;                // découpé en morceaux de 4 min (≈ 10 Mo chacun une fois encodés)

export async function enBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

// WAV 16 kHz mono 16 bits : le format le plus sûr et le plus léger pour la transcription.
export function enWav(echantillons, taux) {
  const n = echantillons.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const ecrire = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  ecrire(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); ecrire(8, "WAVE"); ecrire(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, taux, true);
  v.setUint32(28, taux * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); ecrire(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, echantillons[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return new Blob([buf], { type: "audio/wav" });
}

// Décode un fichier audio ou vidéo et le découpe en morceaux WAV 16 kHz mono. -> { morceaux: [Blob], duree } ou null si illisible.
export async function audioEnMorceaux(fichier, max = MAX_AUDIO_S) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext, OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!AC || !OAC) return null;
  const ctx = new AC();
  try {
    const decode = await new Promise((ok, ko) => { const p = ctx.decodeAudioData(fichier instanceof ArrayBuffer ? fichier : null, ok, ko); if (p && p.then) p.then(ok, ko); }).catch(() => null);
    if (!decode) return null;
    const duree = Math.min(decode.duration, max), taux = 16000;
    const off = new OAC(1, Math.ceil(duree * taux), taux);
    const src = off.createBufferSource(); src.buffer = decode; src.connect(off.destination); src.start(0);
    const rendu = await off.startRendering(), data = rendu.getChannelData(0), pas = MORCEAU_S * taux, morceaux = [];
    for (let i = 0; i < data.length; i += pas) morceaux.push(enWav(data.subarray(i, Math.min(i + pas, data.length)), taux));
    return { morceaux, duree: decode.duration, tronque: decode.duration > max };
  } finally { try { ctx.close(); } catch {} }
}

// Transcription complète (morceau par morceau) via le relais. -> { texte, langue, duree, tronque }
// langue : "fr" pour la dictée et la conversation (sinon Whisper devine, et se trompe sur les phrases courtes) ;
// indice : quelques mots de contexte (noms propres, sujet) qui aident à bien transcrire.
export async function transcrire(fichier, workerUrl, { onProgress = () => {}, signal, langue = "", indice = "" } = {}) {
  const buf = await fichier.arrayBuffer();
  let res = await audioEnMorceaux(buf.slice(0));
  let morceaux = res && res.morceaux;
  if (!morceaux || !morceaux.length) {
    // Format que l'appareil ne sait pas décoder : on envoie le fichier tel quel s'il n'est pas trop gros.
    if (fichier.size > 11e6) throw new Error("format audio non lisible sur cet appareil et fichier trop lourd");
    morceaux = [fichier]; res = { duree: null, tronque: false };
  }
  const textes = []; let langueLue = null;
  for (let i = 0; i < morceaux.length; i++) {
    onProgress(morceaux.length > 1 ? `Transcription ${i + 1}/${morceaux.length}…` : "Transcription…");
    const r = await fetch(workerUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "transcription", audio: await enBase64(morceaux[i]), ...(langue ? { langue } : {}), ...(indice ? { indice: String(indice).slice(0, 400) } : {}) }), signal });
    const j = await r.json().catch(() => ({}));
    if (r.status === 422) continue; // silence dans ce morceau
    if (!r.ok) throw Object.assign(new Error(j.error || "transcription impossible (" + r.status + ")"), { status: r.status });
    if (j.texte) textes.push(j.texte); langueLue ??= j.langue;
  }
  return { texte: textes.join(" ").replace(/\s+/g, " ").trim(), langue: langueLue, duree: res.duree, tronque: !!res.tronque };
}

// Vidéo : 6 images clés réparties sur toute la durée, assemblées en UNE mosaïque (une seule image à analyser = moins de crédits).
export async function mosaiqueVideo(fichier, { n = 6, largeur = 384 } = {}) {
  const url = URL.createObjectURL(fichier), v = document.createElement("video");
  // iPhone (Safari) : une vidéo hors écran ne se charge pas tant qu'on ne la « réveille » pas (journal 3.5 : .MOV « trop longue à ouvrir »).
  // On la met dans la page (invisible), on demande son chargement, puis une lecture muette d'un instant ; on accepte le 1er signal utile.
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.preload = "auto"; v.crossOrigin = "anonymous";
  v.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none"; document.body.appendChild(v);
  v.src = url;
  try {
    await new Promise((ok, ko) => { let fait = false; const pret = () => { if (fait) return; if (v.readyState >= 2 || (v.readyState >= 1 && v.videoWidth)) { fait = true; ok(); } };
      for (const ev of ["loadeddata", "loadedmetadata", "canplay", "seeked", "timeupdate"]) v.addEventListener(ev, pret);
      v.onerror = () => { if (!fait) { fait = true; ko(new Error("vidéo illisible sur cet appareil")); } };
      try { v.load(); } catch {}
      setTimeout(() => { if (fait) return; try { const p = v.play(); if (p && p.then) p.then(() => { v.pause(); pret(); }).catch(() => { try { v.currentTime = 0.01; } catch {} }); } catch {} }, 600);
      setTimeout(() => { if (!fait) { fait = true; ko(new Error("vidéo trop longue à ouvrir")); } }, 25000); });
    try { v.pause(); } catch {}
    const d = isFinite(v.duration) && v.duration > 0 ? v.duration : 1, w = v.videoWidth || 640, h = v.videoHeight || 360;
    const lw = largeur, lh = Math.round(largeur * h / w), cols = 3, lignes = Math.ceil(n / cols);
    const cv = document.createElement("canvas"); cv.width = lw * cols; cv.height = lh * lignes;
    const cx = cv.getContext("2d"); cx.fillStyle = "#000"; cx.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < n; i++) {
      const t = d * (i + 0.5) / n;
      await new Promise((ok) => { const fin = () => { v.removeEventListener("seeked", fin); ok(); }; v.addEventListener("seeked", fin); v.currentTime = t; setTimeout(fin, 4000); });
      await ATTENTE(30);
      cx.drawImage(v, (i % cols) * lw, Math.floor(i / cols) * lh, lw, lh);
      cx.fillStyle = "rgba(0,0,0,.55)"; cx.fillRect((i % cols) * lw, Math.floor(i / cols) * lh, 58, 22);
      cx.fillStyle = "#fff"; cx.font = "bold 14px sans-serif";
      const s = Math.round(t); cx.fillText(Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"), (i % cols) * lw + 6, Math.floor(i / cols) * lh + 16);
    }
    return { image: cv.toDataURL("image/jpeg", 0.72), duree: d, largeur: w, hauteur: h };
  } finally { try { v.removeAttribute("src"); v.load(); v.remove(); } catch {} URL.revokeObjectURL(url); }
}

// Dictée universelle : enregistrement sur l'appareil (iPhone compris), puis transcription par le relais.
export async function demarrerEnregistrement() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("enregistrement impossible sur cet appareil");
  const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
  const rec = new MediaRecorder(flux, type ? { mimeType: type } : undefined), bouts = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) bouts.push(e.data); };
  rec.start(250);
  const debut = Date.now();
  return {
    duree: () => (Date.now() - debut) / 1000,
    // Ce qui a été enregistré jusqu'ici (pour afficher le texte pendant que l'on parle)
    apercu: () => new Blob(bouts, { type: rec.mimeType || "audio/webm" }),
    arreter: () => new Promise((ok) => { rec.onstop = () => { flux.getTracks().forEach((t) => t.stop()); ok(new Blob(bouts, { type: rec.mimeType || "audio/webm" })); }; try { rec.stop(); } catch { ok(new Blob(bouts)); } }),
    annuler: () => { try { rec.stop(); } catch {} flux.getTracks().forEach((t) => t.stop()); },
  };
}

// ---------- Éditeur photo (100 % sur l'appareil) : pivoter, retourner, recadrer au format, lumière, contraste, couleurs, N&B, taille ----------
export function ouvrirEditeur(src, { onValider, onAnnuler } = {}) {
  const im = new Image();
  const fond = document.createElement("div");
  fond.className = "edit"; fond.setAttribute("role", "dialog"); fond.setAttribute("aria-modal", "true"); fond.setAttribute("aria-label", "Retoucher la photo");
  fond.innerHTML = `<div class="edit-b"><canvas aria-label="Aperçu"></canvas>
    <div class="edit-o">
      <div class="edit-l"><button data-e="rg" aria-label="Pivoter à gauche">⟲</button><button data-e="rd" aria-label="Pivoter à droite">⟳</button><button data-e="fh" aria-label="Retourner horizontalement">⇋</button><button data-e="nb" aria-pressed="false">N&amp;B</button>
        <select data-e="fmt" aria-label="Format"><option value="">Format libre</option><option value="1">Carré</option><option value="1.3333">4:3</option><option value="1.7778">16:9</option><option value="0.5625">9:16</option></select></div>
      <label>Lumière <input type="range" data-e="lu" min="50" max="150" value="100"></label>
      <label>Contraste <input type="range" data-e="co" min="50" max="150" value="100"></label>
      <label>Couleurs <input type="range" data-e="sa" min="0" max="200" value="100"></label>
      <label>Taille max <select data-e="tl"><option value="0">Originale</option><option value="2048">2048 px</option><option value="1280">1280 px</option><option value="800">800 px</option></select></label>
      <div class="edit-l"><button data-e="ok" class="pri">Utiliser</button><button data-e="dl">Enregistrer</button><button data-e="no">Annuler</button></div>
    </div></div>`;
  document.body.appendChild(fond);
  const cv = fond.querySelector("canvas"), q = (k) => fond.querySelector(`[data-e="${k}"]`);
  const e = { rot: 0, fh: false, nb: false };
  const dessiner = (sortie = false) => {
    if (!im.naturalWidth) return null;
    let w = im.naturalWidth, h = im.naturalHeight; const r = e.rot % 180 !== 0;
    let sx = 0, sy = 0, sw = w, sh = h; const f = +q("fmt").value;
    if (f) { const ratio = r ? 1 / f : f; if (w / h > ratio) { sw = h * ratio; sx = (w - sw) / 2; } else { sh = w / ratio; sy = (h - sh) / 2; } }
    let cw = r ? sh : sw, ch = r ? sw : sh;
    const max = sortie ? +q("tl").value : 900; if (max && Math.max(cw, ch) > max) { const k = max / Math.max(cw, ch); cw *= k; ch *= k; }
    const c = sortie ? document.createElement("canvas") : cv; c.width = Math.round(cw); c.height = Math.round(ch);
    const x = c.getContext("2d");
    x.filter = `brightness(${q("lu").value}%) contrast(${q("co").value}%) saturate(${e.nb ? 0 : q("sa").value}%)`;
    x.translate(c.width / 2, c.height / 2); x.rotate(e.rot * Math.PI / 180); if (e.fh) x.scale(-1, 1);
    const dw = r ? c.height : c.width, dh = r ? c.width : c.height;
    x.drawImage(im, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    return c;
  };
  const fermer = () => fond.remove();
  fond.addEventListener("input", () => dessiner());
  fond.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-e]"); if (!b || b.tagName === "SELECT" || b.tagName === "INPUT") { if (ev.target === fond) { fermer(); onAnnuler && onAnnuler(); } return; }
    const k = b.dataset.e;
    if (k === "rg") e.rot = (e.rot + 270) % 360; else if (k === "rd") e.rot = (e.rot + 90) % 360; else if (k === "fh") e.fh = !e.fh;
    else if (k === "nb") { e.nb = !e.nb; b.setAttribute("aria-pressed", String(e.nb)); b.classList.toggle("on", e.nb); }
    else if (k === "no") { fermer(); onAnnuler && onAnnuler(); return; }
    else if (k === "ok" || k === "dl") {
      const c = dessiner(true); const url = c.toDataURL("image/jpeg", 0.9);
      if (k === "dl") { const a = document.createElement("a"); a.href = url; a.download = "onnaia-photo.jpg"; document.body.appendChild(a); a.click(); a.remove(); return; }
      fermer(); onValider && onValider(url); return;
    }
    dessiner();
  });
  fond.addEventListener("change", () => dessiner());
  im.onload = () => dessiner(); im.src = src;
  return { fermer };
}
