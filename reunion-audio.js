// reunion-audio.js — Mode réunion (3.8.0) : enregistrement continu sur l'appareil.
// Le micro enregistre sans coupure. Le son est aussi découpé en morceaux WAV de 60 s (16 kHz mono) qui se chevauchent
// de 4 s, envoyés à la transcription pendant la réunion. Chaque morceau est gardé sur l'appareil (IndexedDB, base
// séparée des images) jusqu'à la réunion suivante : « Retranscrire tout » peut donc tout refaire, même après une coupure.
// L'écran reste allumé pendant l'enregistrement (Wake Lock), sinon le téléphone couperait le micro.
import { enWav } from "./medias.js";
import { MORCEAU_S, CHEVAUCHEMENT_S } from "./reunion.js";

const TAUX = 16000;

// ---------- Morceaux gardés sur l'appareil ----------
const DB = "onnaia-reunion",
  ST = "m";
let base = null;
const ouvrir = () =>
  (base ??= new Promise((ok) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(ST, { keyPath: "k" });
      r.onsuccess = () => ok(r.result);
      r.onerror = r.onblocked = () => ok(null);
    } catch {
      ok(null);
    }
  }));
const fin = (tx) => new Promise((ok) => ((tx.oncomplete = () => ok(true)), (tx.onerror = tx.onabort = () => ok(false))));

export async function garderMorceau(reunion, n, blob) {
  const d = await ouvrir();
  if (!d) return false;
  const tx = d.transaction(ST, "readwrite");
  tx.objectStore(ST).put({ k: reunion + "-" + String(n).padStart(5, "0"), r: reunion, n, blob });
  return fin(tx);
}
/** Morceaux d'une réunion, dans l'ordre. */
export async function morceaux(reunion) {
  const d = await ouvrir();
  if (!d) return [];
  const l = await new Promise((ok) => {
    const q = d.transaction(ST, "readonly").objectStore(ST).getAll();
    q.onsuccess = () => ok(q.result || []);
    q.onerror = () => ok([]);
  });
  return l.filter((x) => x.r === reunion).sort((a, b) => a.n - b.n);
}
/** Efface les morceaux de toutes les réunions sauf celle indiquée (une seule réunion gardée à la fois). */
export async function effacerAutres(garder = null) {
  const d = await ouvrir();
  if (!d) return;
  const tx = d.transaction(ST, "readwrite"),
    s = tx.objectStore(ST),
    q = s.getAll();
  q.onsuccess = () => {
    for (const x of q.result || []) if (x.r !== garder) s.delete(x.k);
  };
  await fin(tx);
}

// ---------- Enregistrement ----------
/**
 * Démarre l'enregistrement. onMorceau({ n, blob, debut }) reçoit chaque morceau WAV (debut : secondes depuis le départ).
 * onNiveau(0..1) : volume, pour l'indicateur. Renvoie { pause, reprendre, duree, enPause, arreter, annuler }.
 */
export async function demarrer({ onMorceau = () => {}, onNiveau = () => {} } = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !AC) throw new Error("enregistrement impossible sur cet appareil");
  const flux = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const ctx = new AC();
  try {
    await ctx.resume();
  } catch {}
  const src = ctx.createMediaStreamSource(flux),
    proc = ctx.createScriptProcessor(4096, 1, 1),
    ratio = ctx.sampleRate / TAUX,
    parMorceau = MORCEAU_S * TAUX,
    reprise = CHEVAUCHEMENT_S * TAUX;
  let blocs = [],
    taille = 0,
    nouveaux = 0, // échantillons jamais envoyés (hors reprise)
    total = 0, // échantillons enregistrés depuis le départ (hors pauses)
    pos = 0,
    n = 0,
    pause = false;

  // Enregistrement complet et compressé, pour « Télécharger l'enregistrement »
  let rec = null;
  const bouts = [];
  try {
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
    rec = new MediaRecorder(flux, type ? { mimeType: type } : undefined);
    rec.ondataavailable = (e) => e.data && e.data.size && bouts.push(e.data);
    rec.start(1000);
  } catch {
    rec = null;
  }

  // Écran allumé pendant la réunion (repris quand on revient sur l'appli)
  let verrou = null;
  const verrouiller = async () => {
    try {
      if (document.visibilityState === "visible" && navigator.wakeLock) verrou = await navigator.wakeLock.request("screen");
    } catch {}
  };
  const surVisibilite = () => verrouiller();
  document.addEventListener("visibilitychange", surVisibilite);
  verrouiller();

  const emettre = () => {
    if (!taille) return;
    const data = new Float32Array(taille);
    let o = 0;
    for (const b of blocs) {
      data.set(b, o);
      o += b.length;
    }
    const debut = Math.max(0, (total - taille) / TAUX);
    n++;
    try {
      onMorceau({ n, blob: enWav(data, TAUX), debut });
    } catch {}
    const garde = data.slice(Math.max(0, data.length - reprise));
    blocs = [garde];
    taille = garde.length;
    nouveaux = 0;
  };

  proc.onaudioprocess = (e) => {
    if (pause) return;
    const inp = e.inputBuffer.getChannelData(0),
      out = [];
    let crete = 0;
    // Passage à 16 kHz : moyenne des échantillons de chaque intervalle (filtre simple contre les sifflements)
    while (pos < inp.length) {
      const a = Math.floor(pos),
        b = Math.min(inp.length, Math.max(a + 1, Math.floor(pos + ratio)));
      let s = 0;
      for (let i = a; i < b; i++) s += inp[i];
      const v = s / (b - a);
      out.push(v);
      if (Math.abs(v) > crete) crete = Math.abs(v);
      pos += ratio;
    }
    pos -= inp.length;
    const f = Float32Array.from(out);
    blocs.push(f);
    taille += f.length;
    nouveaux += f.length;
    total += f.length;
    try {
      onNiveau(Math.min(1, crete * 2.5));
    } catch {}
    if (taille >= parMorceau) emettre();
  };
  src.connect(proc);
  proc.connect(ctx.destination); // nécessaire pour que le navigateur fasse tourner le traitement (aucun son n'est rejoué)

  const couper = () => {
    try {
      proc.disconnect();
      src.disconnect();
    } catch {}
    flux.getTracks().forEach((t) => t.stop());
    try {
      ctx.close();
    } catch {}
    document.removeEventListener("visibilitychange", surVisibilite);
    try {
      verrou && verrou.release();
    } catch {}
  };

  return {
    duree: () => total / TAUX,
    enPause: () => pause,
    pause: () => {
      pause = true;
      try {
        rec && rec.state === "recording" && rec.pause();
      } catch {}
    },
    reprendre: () => {
      pause = false;
      try {
        rec && rec.state === "paused" && rec.resume();
      } catch {}
    },
    /** Arrête : envoie le dernier morceau (s'il contient plus d'une seconde de son nouveau) et rend l'enregistrement complet. */
    arreter: () =>
      new Promise((ok) => {
        if (nouveaux > TAUX) emettre();
        const rendre = () => {
          couper();
          ok(bouts.length ? new Blob(bouts, { type: (rec && rec.mimeType) || "audio/webm" }) : null);
        };
        if (!rec || rec.state === "inactive") return rendre();
        rec.onstop = rendre;
        try {
          rec.stop();
        } catch {
          rendre();
        }
      }),
    annuler: () => {
      try {
        rec && rec.state !== "inactive" && rec.stop();
      } catch {}
      couper();
    },
  };
}
