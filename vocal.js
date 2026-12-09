// ONNAÏA — conversation vocale mains libres : tu parles, Onnaïa répond à voix haute, puis t'écoute de nouveau.
// Écoute : reconnaissance vocale du navigateur si elle existe, sinon enregistrement avec détection du silence puis
// transcription (Whisper via le relais). Voix : celle de l'appareil (gratuite). Le micro ne sert que pendant ce mode.
import { ic } from "./icones.js";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * Enregistre la parole jusqu'à la fin de la phrase. -> Blob, ou null si rien n'a été dit.
 * 3.6.1 (journal : bruit autour = écoute sans fin) : on ne mesure plus le volume total mais l'énergie de la bande de la
 * voix (300 à 3400 Hz) ; le bruit de fond est suivi en continu (il baisse vite, monte lentement) ; la fin de phrase est
 * relative : le niveau retombe près du bruit de fond OU très en dessous du niveau de la voix entendue. Garde-fous :
 * 20 s au plus après le début de la parole, et `finir` (signal) envoie tout de suite ce qui a été enregistré.
 */
export async function ecouterJusquAuSilence({ signal, finir = null, onNiveau = null, silenceMs = 1100, maxMs = 45000, apresParoleMs = 20000, attenteMs = 15000 } = {}) {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), src = ac.createMediaStreamSource(flux), an = ac.createAnalyser();
  an.fftSize = 2048; an.smoothingTimeConstant = 0.4; src.connect(an);
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
  const mr = new MediaRecorder(flux, type ? { mimeType: type } : undefined), morceaux = [];
  mr.ondataavailable = (e) => { if (e.data && e.data.size) morceaux.push(e.data); };
  mr.start(250);
  const temps = new Float32Array(an.fftSize), freq = new Float32Array(an.frequencyBinCount), t0 = performance.now();
  const hz = (ac.sampleRate || 48000) / an.fftSize, b0 = Math.max(1, Math.floor(300 / hz)), b1 = Math.min(freq.length - 1, Math.ceil(3400 / hz));
  const bande = () => { an.getFloatFrequencyData(freq); let s = 0; for (let k = b0; k <= b1; k++) { const d = freq[k]; if (d > -160) s += Math.pow(10, d / 10); } return s / (b1 - b0 + 1); };
  let parle = false, debut = 0, dernier = 0, fond = 0, ambiance = 0, lisse = 0, lent = 0, voixMoy = 0, n = 0, auDessus = 0, precedent = t0;
  const fin = await new Promise((ok) => {
    let stop = false;
    const conclure = (v) => { if (!stop) { stop = true; ok(v); } };
    if (signal) signal.addEventListener("abort", () => conclure("annule"), { once: true });
    if (finir) finir.addEventListener("abort", () => conclure(performance.now() - t0 > 600 ? "manuel" : "rien"), { once: true });
    const tick = () => {
      if (stop) return;
      if (signal && signal.aborted) return conclure("annule");
      const now = performance.now(), dt = Math.min(200, now - precedent); precedent = now;
      const e = bande();
      an.getFloatTimeDomainData(temps); let s = 0; for (const v of temps) s += v * v; const rms = Math.sqrt(s / temps.length);
      onNiveau && onNiveau(Math.min(1, rms / 0.12));
      // Bruit de fond : mesuré au départ (~0,3 s), puis suivi en continu (descend vite, monte lentement, même pendant la parole)
      if (n++ < 18) fond = n === 1 ? e : Math.max(fond, e);
      else fond = e < fond ? fond * 0.8 + e * 0.2 : fond * (parle ? 0.998 : 0.99) + e * (parle ? 0.002 : 0.01);
      // Ambiance : niveau MOYEN avant la parole (télé, gens qui parlent derrière : le minimum ne suffit pas)
      lisse = n === 1 ? e : lisse * 0.85 + e * 0.15; lent = n === 1 ? e : lent * 0.96 + e * 0.04; // ~0,1 s et ~0,4 s
      if (!parle) ambiance = n <= 18 ? Math.max(ambiance, lisse) : ambiance * 0.97 + lisse * 0.03;
      const plancher = Math.max(fond, ambiance * 0.5, 1e-9);
      if (!parle) {
        // Début de parole : nettement au-dessus du bruit (x6 en énergie, ~8 dB) pendant environ 100 ms (pas un simple choc)
        if (n > 18 && e > plancher * 6) { auDessus += dt; if (auDessus >= 100) { parle = true; debut = now; dernier = now; voixMoy = lisse; } }
        else auDessus = Math.max(0, auDessus - dt / 3);
      } else {
        // Fin de phrase (niveau lissé sur ~0,1 s) : retour près du bruit de fond ou de l'ambiance, ou nette baisse par
        // rapport au niveau moyen de la voix (le quart : ~-6 dB), ce qui marche même avec une télé presque aussi forte.
        const seuilFin = Math.max(fond * 2.5, ambiance * 2, voixMoy * 0.25);
        if (lent > seuilFin) dernier = now;
        if (lisse > seuilFin) voixMoy = lent > voixMoy ? voixMoy * 0.95 + lent * 0.05 : voixMoy * 0.998 + lent * 0.002; // monte vite, descend lentement
        if (now - dernier > silenceMs) return conclure("silence");
        if (parle && now - debut > apresParoleMs) return conclure("max");
      }
      if (now - t0 > maxMs) return conclure(parle ? "max" : "rien");
      if (!parle && now - t0 > attenteMs) return conclure("rien");
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const blob = await new Promise((ok) => { mr.onstop = () => ok(new Blob(morceaux, { type: mr.mimeType || type || "audio/webm" })); try { mr.stop(); } catch { ok(null); } });
  flux.getTracks().forEach((t) => t.stop()); try { ac.close(); } catch {}
  return fin === "silence" || fin === "max" || fin === "manuel" ? blob : null;
}

/** Reconnaissance vocale du navigateur : une phrase. -> texte ("" si rien). */
// 3.6.1 : avec du bruit autour, la reconnaissance du navigateur peut ne jamais conclure. Garde-fous : plus aucun mot
// nouveau pendant 2,2 s après avoir entendu quelque chose, ou 20 s de parole -> on garde ce qui a été compris ;
// `finir` (toucher l'avatar) fait de même tout de suite.
export function ecouterNavigateur({ signal, finir = null, lang = "fr-FR", onPartiel = null, calmeMs = 2200, apresParoleMs = 20000 } = {}) {
  return new Promise((ok, ko) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return ko(new Error("indisponible"));
    const r = new SR(); let final = "", partiel = "", fini = false, calme = null, limite = null;
    const garder = () => terminer((final + " " + partiel).trim());
    r.lang = lang; r.continuous = false; r.interimResults = true; r.maxAlternatives = 1;
    const terminer = (v, err) => { if (fini) return; fini = true; clearTimeout(calme); clearTimeout(limite); try { r.abort(); } catch {} err ? ko(err) : ok(v); };
    r.onresult = (e) => { let p = ""; for (let k = e.resultIndex; k < e.results.length; k++) { const x = e.results[k]; if (x.isFinal) final += x[0].transcript; else p += x[0].transcript; } partiel = p; onPartiel && onPartiel((final + " " + p).trim());
      if ((final + p).trim()) { clearTimeout(calme); calme = setTimeout(garder, calmeMs); if (!limite) limite = setTimeout(garder, apresParoleMs); } };
    r.onerror = (e) => { if (e && (e.error === "no-speech" || e.error === "aborted")) terminer(final.trim()); else terminer(null, new Error(e && e.error || "erreur")); };
    r.onend = () => terminer(final.trim());
    if (signal) signal.addEventListener("abort", () => terminer(""), { once: true });
    if (finir) finir.addEventListener("abort", garder, { once: true });
    try { r.start(); } catch (x) { terminer(null, x); }
  });
}

/**
 * Lit des phrases avec la voix de l'appareil. -> Promise<{ demarre }> : demarre = false si la voix n'a jamais commencé
 * (iPhone : la voix doit être débloquée par un geste). La fin est détectée par les événements de la voix, avec des
 * garde-fous, sans jamais conclure trop tôt (ce qui rallumerait le micro et couperait la voix).
 */
export function parler(phrases, { voix = null, signal } = {}) {
  return new Promise((ok) => {
    if (!("speechSynthesis" in window) || !phrases.length) return ok({ demarre: true });
    const S = window.speechSynthesis;
    let reste = phrases.length, fini = false, demarre = false, muet = 0;
    const total = phrases.join(" ").length;
    const finir = () => { if (fini) return; fini = true; clearInterval(veille); clearTimeout(garde); clearTimeout(blocage); ok({ demarre }); };
    const garde = setTimeout(finir, Math.min(240000, 8000 + total * 90)); // durée maximale raisonnable (~11 caractères/s)
    const blocage = setTimeout(() => { if (!demarre) { try { S.cancel(); } catch {} finir(); } }, 5000); // voix bloquée
    const veille = setInterval(() => {
      try {
        if (S.paused) S.resume(); // Chrome met parfois la lecture en pause toute seule
        if (!demarre) return;
        if (!S.speaking && !S.pending) { if (++muet >= 2) finir(); } else muet = 0; // 2 s de silence confirmé
      } catch { finir(); }
    }, 1000);
    if (signal) signal.addEventListener("abort", () => { try { S.cancel(); } catch {} finir(); }, { once: true });
    let v = null; try { v = voix ? (S.getVoices() || []).find((x) => (x.voiceURI || x.name) === (voix.voiceURI || voix.name)) || null : null; } catch {}
    for (const p of phrases) {
      const u = new SpeechSynthesisUtterance(p); u.lang = (v && v.lang) || "fr-FR"; if (v) u.voice = v; u.rate = 1; u.pitch = 1; u.volume = 1;
      u.onstart = () => { demarre = true; };
      u.onend = () => { demarre = true; if (--reste <= 0) finir(); };
      u.onerror = (e) => { if (e && /not-allowed/.test(e.error || "")) { finir(); return; } if (--reste <= 0) finir(); };
      S.speak(u);
    }
    try { S.resume(); } catch {}
  });
}
/** Attend que la voix de l'appareil ait fini de parler (au plus « max » ms). */
export function attendreSilence(max = 4000) {
  return new Promise((ok) => { const t0 = Date.now(); const f = () => { let parle = false; try { parle = speechSynthesis.speaking || speechSynthesis.pending; } catch {} if (!parle || Date.now() - t0 > max) ok(); else setTimeout(f, 200); }; setTimeout(f, 300); });
}

/**
 * Ouvre le mode vocal.
 * o = { navigateur: bool (reconnaissance du navigateur), transcrire(blob) -> Promise<string>, repondre(texte) -> Promise<string>,
 *       preparer(texte) -> string[] (phrases à lire), voix() -> SpeechSynthesisVoice|null, toast(msg), journal(type, data), onFermer() }
 */
export function ouvrirVocal(o = {}) {
  document.getElementById("vocal")?.remove();
  const el = document.createElement("div");
  el.id = "vocal"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Conversation vocale");
  el.innerHTML = `<div class="voc-h"><span>Conversation vocale</span><button type="button" data-v2="fermer" aria-label="Terminer la conversation vocale" title="Terminer">${ic("fermer",20)}</button></div>
<button type="button" class="voc-orbe" data-v2="orbe" aria-label="Interrompre ou reprendre"><img src="avatar.webp" alt=""></button>
<p class="voc-etat" aria-live="polite">Préparation…</p><p class="voc-txt" aria-live="polite"></p>
<div class="voc-b"><button type="button" data-v2="pause">${ic("pause",16)}<span>Pause</span></button><button type="button" data-v2="fermer" class="fin">Terminer</button></div>
<p class="voc-note">Parle naturellement, Onnaïa répond à voix haute puis t'écoute de nouveau. Touche l'avatar pour l'interrompre, ou pour envoyer sans attendre quand tu as fini de parler.</p>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), orbe = $(".voc-orbe");
  let actif = true, pause = false, ctl = null, finCtl = null, phase = "";
  let attente = null; // réponse à lire quand la voix est bloquée (iPhone) : un toucher la débloque
  let tourne = false; // une seule boucle d'écoute à la fois
  const etat = (p, t) => { phase = p; el.dataset.phase = p; $(".voc-etat").textContent = t; };
  const texte = (t) => { $(".voc-txt").innerHTML = t; };
  const niveau = (v) => { orbe.style.setProperty("--niv", (1 + v * 0.35).toFixed(3)); };
  async function boucle() {
    if (tourne) return; tourne = true;
    try { await tour(); } finally { tourne = false; }
  }
  async function tour() {
    // La phrase d'accueil (dite au moment du toucher, ce qui débloque la voix sur iPhone) doit finir avant d'écouter.
    await attendreSilence(4000);
    while (actif) {
      if (pause) { etat("pause", "En pause — touche « Reprendre » pour continuer"); niveau(0); return; }
      ctl = new AbortController();
      let dit = "";
      try {
        finCtl = new AbortController();
        etat("ecoute", "Je t'écoute… (touche l'avatar pour envoyer)");
        if (o.navigateur) dit = await ecouterNavigateur({ signal: ctl.signal, finir: finCtl.signal, onPartiel: (p) => texte("<b>Toi :</b> " + esc(p)) });
        else {
          const blob = await ecouterJusquAuSilence({ signal: ctl.signal, finir: finCtl.signal, onNiveau: niveau });
          niveau(0);
          if (!actif || pause) continue;
          if (blob && blob.size > 2000) { etat("transcription", "Je transcris…"); dit = await o.transcrire(blob); }
        }
      } catch (x) {
        if (!actif) return;
        const refus = /denied|not.?allowed|permission/i.test(String(x && (x.name || x.message)));
        etat("erreur", refus ? "Micro refusé : autorise-le dans les réglages du navigateur" : "Le micro ne répond pas : " + String(x && x.message || x).slice(0, 60));
        o.journal && o.journal("vocal", { etat: "erreur", refus });
        return;
      }
      if (!actif) return;
      if (pause) continue;
      dit = String(dit || "").trim();
      if (!dit || !/[\p{L}\p{N}]/u.test(dit)) continue; // rien entendu (ou juste « . ») : on réécoute
      if (/^(stop|arr[eê]te|termin[eé]|au revoir|fin de la conversation)[.!]?$/i.test(dit)) { fermer(); return; }
      texte("<b>Toi :</b> " + esc(dit));
      etat("reflexion", "Onnaïa réfléchit…");
      let rep = "";
      try { rep = await o.repondre(dit); } catch (x) { rep = ""; }
      if (!actif) return;
      if (!rep) { etat("erreur", "Pas de réponse pour le moment. Je réécoute…"); await new Promise((r) => setTimeout(r, 1200)); continue; }
      const ph = o.preparer ? o.preparer(rep) : [rep];
      texte("<b>Onnaïa :</b> " + esc(ph.join(" ").slice(0, 400)) + (ph.join(" ").length > 400 ? "…" : ""));
      await new Promise((r) => setTimeout(r, 450)); // l'iPhone libère le micro avant de parler (sinon son très faible)
      if (!actif) return;
      etat("parle", "Onnaïa parle… (touche l'avatar pour l'interrompre)");
      ctl = new AbortController();
      const res = (o.parler && (await o.parler(ph, { signal: ctl.signal }))) || await parler(ph, { voix: o.voix ? o.voix() : null, signal: ctl.signal }); // voix d'une clé perso si choisie, sinon celle de l'appareil
      if (!actif) return;
      if (!res.demarre && !ctl.signal.aborted) {
        // Voix bloquée par le téléphone : un toucher sur l'avatar la débloque (la lecture se lance dans ce geste).
        o.journal && o.journal("vocal", { etat: "voix_bloquee" });
        etat("bloque", "Touche l'avatar pour entendre la réponse");
        await new Promise((r) => { attente = { ph, r }; });
        if (!actif) return;
      }
      await new Promise((r) => setTimeout(r, 300)); // évite d'entendre la fin de sa propre voix
    }
  }
  function fermer() {
    if (!actif) return; actif = false; if (attente) { const a = attente; attente = null; a.r(); }
    try { ctl && ctl.abort(); } catch {} try { speechSynthesis.cancel(); } catch {}
    el.remove(); document.removeEventListener("keydown", clavier, true);
    o.journal && o.journal("vocal", { etat: "fin" }); o.onFermer && o.onFermer();
  }
  function clavier(e) { if (e.key === "Escape") { e.stopPropagation(); fermer(); } }
  document.addEventListener("keydown", clavier, true);
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v2]"); if (!b) return;
    const k = b.dataset.v2;
    if (k === "fermer") fermer();
    else if (k === "orbe" && phase === "bloque" && attente) {
      const a = attente; attente = null; etat("parle", "Onnaïa parle… (touche l'avatar pour l'interrompre)"); ctl = new AbortController();
      parler(a.ph, { voix: o.voix ? o.voix() : null, signal: ctl.signal }).then(() => a.r()); // appelé dans le geste : la voix part
    }
    else if (k === "orbe") { if (phase === "ecoute" && finCtl) { try { finCtl.abort(); } catch {} } else if (phase === "parle" || phase === "ecoute") { try { ctl && ctl.abort(); } catch {} } else if (phase === "pause" || phase === "erreur") { pause = false; $('[data-v2="pause"]').innerHTML = ic("pause", 16) + "<span>Pause</span>"; boucle(); } }
    else if (k === "pause") { pause = !pause; b.innerHTML = pause ? ic("lecture", 16) + "<span>Reprendre</span>" : ic("pause", 16) + "<span>Pause</span>"; if (pause) { try { ctl && ctl.abort(); } catch {} if (attente) { const x = attente; attente = null; x.r(); } } else if (phase === "pause" || phase === "erreur") boucle(); }
  });
  o.journal && o.journal("vocal", { etat: "debut", navigateur: !!o.navigateur });
  setTimeout(boucle, 200);
  return { fermer, element: el };
}
