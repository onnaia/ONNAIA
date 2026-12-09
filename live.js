// ONNAÏA — conversation vocale EN DIRECT avec l'assistant vocal d'une clé de l'utilisateur (Gemini Live, OpenAI Realtime).
// Le son du micro part en continu vers l'IA, qui répond avec sa propre voix et peut être interrompue en parlant.
// La clé reste sur l'appareil (connexion directe navigateur → fournisseur), rien ne passe par le relais ni n'est gardé.
// En cas d'échec à la connexion, l'appli revient toute seule à la conversation vocale habituelle d’Onnaïa.
import { ic } from "./icones.js";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Sorte de protocole d'un fournisseur : "gemini", "openai", ou null (pas encore pris en charge). */
export function sorteLive(url) {
  const u = String(url || "");
  if (/generativelanguage\.googleapis\.com/.test(u)) return "gemini";
  if (/api\.openai\.com/.test(u)) return "openai";
  return null;
}
/** Assistants vocaux en direct disponibles dans les clés : [{p, m, sorte, nom}] (le plus récent d'abord pour chaque clé). */
export function assistantsLive(perso = [], modelesParFonction) {
  const l = [];
  for (const p of perso || []) {
    if (!p || p.actif === false || !p.apiKey || !p.url) continue;
    const sorte = sorteLive(p.url); if (!sorte) continue;
    const ms = (modelesParFonction(p.ids || []).live || []).map((m) => String(m).replace(/^models\//, ""))
      .filter((m) => sorte === "openai" ? /realtime/i.test(m) && !/transcri/i.test(m) : /live|native-audio/i.test(m));
    const rang = (m) => (/native-audio/i.test(m) ? 3 : 0) + (/gpt-realtime(?!.*mini)/i.test(m) ? 3 : 0) + parseFloat((m.match(/(\d+(?:\.\d+)?)/) || [])[1] || 0) / 10 - (/preview/i.test(m) ? 0.05 : 0) - (/mini/i.test(m) ? 1 : 0);
    for (const m of ms.sort((a, b) => rang(b) - rang(a))) l.push({ p, m, sorte, nom: p.nom + " · " + m });
  }
  return l;
}

// ---- Son : micro (nombres décimaux) ⇄ PCM 16 bits en base64 ----
export function versPcm16(f32, de, vers) {
  const n = Math.max(1, Math.floor(f32.length * vers / de)), out = new Int16Array(n);
  for (let i = 0; i < n; i++) { const x = f32[Math.min(f32.length - 1, Math.floor(i * de / vers))]; out[i] = Math.max(-1, Math.min(1, x)) * 0x7fff; }
  const b = new Uint8Array(out.buffer); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function depuisPcm16(b64) {
  const s = atob(b64), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const v = new Int16Array(b.buffer, 0, b.length >> 1), f = new Float32Array(v.length); for (let i = 0; i < v.length; i++) f[i] = v[i] / 0x8000;
  return f;
}

// ---- Protocoles ----
export function adresseLive(sorte, m, key) {
  if (sorte === "gemini") return { url: "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=" + encodeURIComponent(key), proto: undefined, entree: 16000 };
  return { url: "wss://api.openai.com/v1/realtime?model=" + encodeURIComponent(m), proto: ["realtime", "openai-insecure-api-key." + key], entree: 24000 };
}
export function reglageLive(sorte, m, consignes) {
  if (sorte === "gemini") return { setup: { model: "models/" + m, generationConfig: { responseModalities: ["AUDIO"] }, systemInstruction: { parts: [{ text: consignes }] }, inputAudioTranscription: {}, outputAudioTranscription: {} } };
  return { type: "session.update", session: { type: "realtime", instructions: consignes, audio: { input: { format: { type: "audio/pcm", rate: 24000 }, turn_detection: { type: "server_vad" }, transcription: { model: "gpt-4o-mini-transcribe", language: "fr" } }, output: { format: { type: "audio/pcm", rate: 24000 } } } } };
}
export function envoiSon(sorte, b64) {
  return sorte === "gemini" ? { realtimeInput: { audio: { data: b64, mimeType: "audio/pcm;rate=16000" } } } : { type: "input_audio_buffer.append", audio: b64 };
}
/** Lit un message du fournisseur -> { pret, sons[], interrompu, finTour, entendu, dit, erreur } */
export function lireLive(sorte, d) {
  const r = { pret: false, sons: [], interrompu: false, finTour: false, entendu: "", dit: "", erreur: "" };
  if (!d || typeof d !== "object") return r;
  if (sorte === "gemini") {
    if (d.setupComplete) r.pret = true;
    const sc = d.serverContent || {};
    for (const p of (sc.modelTurn && sc.modelTurn.parts) || []) if (p.inlineData && /audio/.test(p.inlineData.mimeType || "audio") && p.inlineData.data) r.sons.push(p.inlineData.data);
    if (sc.interrupted) r.interrompu = true;
    if (sc.turnComplete) r.finTour = true;
    if (sc.inputTranscription && sc.inputTranscription.text) r.entendu = sc.inputTranscription.text;
    if (sc.outputTranscription && sc.outputTranscription.text) r.dit = sc.outputTranscription.text;
    if (d.error) r.erreur = String(d.error.message || d.error);
    return r;
  }
  const t = String(d.type || "");
  if (t === "session.created" || t === "session.updated") r.pret = true;
  if ((t === "response.output_audio.delta" || t === "response.audio.delta") && d.delta) r.sons.push(d.delta);
  if (t === "input_audio_buffer.speech_started") r.interrompu = true;
  if (t === "response.done") r.finTour = true;
  if (t === "conversation.item.input_audio_transcription.completed" && d.transcript) r.entendu = d.transcript;
  if ((t === "response.output_audio_transcript.delta" || t === "response.audio_transcript.delta") && d.delta) r.dit = d.delta;
  if (t === "error") r.erreur = String(d.error && d.error.message || "erreur");
  return r;
}

/** Ouvre la conversation en direct. o = { a: {p, m, sorte}, consignes, journal, toast, secours(), surFin(tours) }.
 *  À appeler dans le geste de l'utilisateur (le son est débloqué tout de suite, iPhone compris). */
export function ouvrirLive(o) {
  const { a } = o, AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !window.WebSocket || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { o.secours && o.secours("navigateur"); return; }
  const ctx = new AC(); try { ctx.resume(); } catch {}
  document.getElementById("vocal")?.remove();
  const el = document.createElement("div");
  el.id = "vocal"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Conversation vocale en direct");
  el.innerHTML = `<div class="voc-h"><span>En direct · ${esc(a.p.nom)}</span><button type="button" data-v2="fermer" aria-label="Terminer la conversation vocale" title="Terminer">${ic("fermer", 20)}</button></div>
<button type="button" class="voc-orbe" data-v2="orbe" aria-label="Couper ou rétablir le micro"><img src="avatar.webp" alt=""></button>
<p class="voc-etat" aria-live="polite">Connexion à l'assistant vocal…</p><p class="voc-txt" aria-live="polite"></p>
<div class="voc-b"><button type="button" data-v2="micro">${ic("pause", 16)}<span>Couper le micro</span></button><button type="button" data-v2="fermer" class="fin">Terminer</button></div>
<p class="voc-note">Conversation en direct avec ${esc(a.m)} (ta clé ${esc(a.p.nom)}). Parle quand tu veux, même pendant qu'il répond : il s'arrête pour t'écouter.</p>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), orbe = $(".voc-orbe");
  const etat = (p, t) => { el.dataset.phase = p; $(".voc-etat").textContent = t; };
  let ws = null, flux = null, src = null, proc = null, fini = false, pret = false, muet = false, lecture = ctx.currentTime, sources = new Set();
  const tours = []; let ent = "", dit = "";
  const pousser = () => { if (ent.trim()) tours.push({ r: "user", c: ent.trim() }); if (dit.trim()) tours.push({ r: "ai", c: dit.trim() }); ent = ""; dit = ""; };
  const montrer = () => { $(".voc-txt").innerHTML = (ent ? "<b>Toi :</b> " + esc(ent) + "<br>" : "") + (dit ? "<b>" + esc(a.p.nom) + " :</b> " + esc(dit.slice(-400)) : ""); };
  function couperSon() { for (const s of sources) { try { s.stop(); } catch {} } sources.clear(); lecture = ctx.currentTime; }
  function jouer(b64) {
    const f = depuisPcm16(b64); if (!f.length) return;
    const buf = ctx.createBuffer(1, f.length, 24000); buf.getChannelData(0).set(f);
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination);
    lecture = Math.max(lecture, ctx.currentTime + 0.03); s.start(lecture); lecture += buf.duration;
    sources.add(s); s.onended = () => { sources.delete(s); if (!sources.size && pret && !fini) etat("ecoute", "Je t'écoute…"); };
    etat("parle", a.p.nom + " parle… (parle pour l'interrompre)");
  }
  function fermer(raison) {
    if (fini) return; fini = true; pousser();
    try { proc && proc.disconnect(); src && src.disconnect(); } catch {}
    try { flux && flux.getTracks().forEach((t) => t.stop()); } catch {}
    try { ws && ws.close(); } catch {}
    couperSon(); try { ctx.close(); } catch {}
    el.remove(); o.journal && o.journal("live", { etat: "fin", raison, tours: tours.length });
    o.surFin && o.surFin(tours);
  }
  function echec(msg) {
    o.journal && o.journal("live", { etat: "erreur", sorte: a.sorte, modele: a.m, msg: String(msg).slice(0, 140) });
    if (!pret) { fermer("echec"); o.toast && o.toast("Assistant vocal en direct indisponible (" + String(msg).slice(0, 80) + ") : conversation vocale habituelle d’Onnaïa"); o.secours && o.secours("echec"); }
    else { etat("erreur", "Connexion perdue : " + String(msg).slice(0, 80)); setTimeout(() => fermer("coupure"), 2500); }
  }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-v2]"); if (!b) return; const k = b.dataset.v2;
    if (k === "fermer") fermer("utilisateur");
    else if (k === "micro" || k === "orbe") { muet = !muet; const bm = $('[data-v2="micro"]'); bm.querySelector("span").textContent = muet ? "Rétablir le micro" : "Couper le micro"; etat(muet ? "pause" : "ecoute", muet ? "Micro coupé" : "Je t'écoute…"); }
  });
  const delai = setTimeout(() => { if (!pret) echec("pas de réponse du fournisseur"); }, 15000);
  (async () => {
    try { flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (x) { clearTimeout(delai); const refus = /denied|not.?allowed|permission/i.test(String(x && (x.name || x.message))); etat("erreur", refus ? "Micro refusé : autorise-le dans les réglages du navigateur" : "Le micro ne répond pas"); o.journal && o.journal("live", { etat: "micro", refus }); setTimeout(() => fermer("micro"), 3000); return; }
    if (fini) { flux.getTracks().forEach((t) => t.stop()); return; }
    const ad = adresseLive(a.sorte, a.m, a.p.apiKey);
    try { ws = ad.proto ? new WebSocket(ad.url, ad.proto) : new WebSocket(ad.url); } catch (x) { clearTimeout(delai); echec(x && x.message || "connexion impossible"); return; }
    ws.onopen = () => { try { ws.send(JSON.stringify(reglageLive(a.sorte, a.m, o.consignes || "Tu es Onnaïa, une assistante vocale. Réponds toujours en français, de façon naturelle et brève."))); } catch {} };
    ws.onerror = () => { clearTimeout(delai); echec("connexion refusée (clé ou modèle ?)"); };
    ws.onclose = (ev) => { clearTimeout(delai); if (!fini) echec(ev && ev.reason ? ev.reason : "connexion fermée"); };
    ws.onmessage = async (ev) => {
      let d; try { d = JSON.parse(typeof ev.data === "string" ? ev.data : await ev.data.text()); } catch { return; }
      const r = lireLive(a.sorte, d);
      if (r.erreur && !pret) { clearTimeout(delai); echec(r.erreur); return; }
      if (r.pret && !pret) { pret = true; clearTimeout(delai); etat("ecoute", "Je t'écoute…"); o.journal && o.journal("live", { etat: "connecte", sorte: a.sorte, modele: a.m }); demarrerMicro(); }
      if (r.interrompu) { couperSon(); if (dit) pousser(); etat("ecoute", "Je t'écoute…"); }
      if (r.entendu) { if (dit) pousser(); ent += (ent ? " " : "") + r.entendu; montrer(); }
      if (r.dit) { dit += r.dit; montrer(); }
      for (const s of r.sons) jouer(s);
      if (r.finTour) pousser();
    };
  })();
  function demarrerMicro() {
    src = ctx.createMediaStreamSource(flux); proc = ctx.createScriptProcessor(4096, 1, 1);
    const muetNoeud = ctx.createGain(); muetNoeud.gain.value = 0;
    proc.onaudioprocess = (e) => {
      if (fini || muet || !ws || ws.readyState !== 1) return;
      const f = e.inputBuffer.getChannelData(0); let n = 0; for (let i = 0; i < f.length; i += 64) n = Math.max(n, Math.abs(f[i]));
      orbe.style.setProperty("--niv", (1 + Math.min(1, n * 3) * 0.35).toFixed(3));
      try { ws.send(JSON.stringify(envoiSon(a.sorte, versPcm16(f, ctx.sampleRate, adresseLive(a.sorte, a.m, "").entree)))); } catch {}
    };
    src.connect(proc); proc.connect(muetNoeud); muetNoeud.connect(ctx.destination);
  }
  return { fermer };
}
