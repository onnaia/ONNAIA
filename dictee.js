// dictee.js — Dictée vocale : reconnaissance du navigateur ou enregistrement + transcription.
import { WORKER_URL } from "./config.js";
import * as JN from "./journal.js";
import * as MED from "./medias.js";
import { audioDispo } from "./creation-medias.js";
import { $, toast } from "./etat.js";
import { isStandalone, plat } from "./installation.js";
import { transcrireAuto } from "./transcription.js";
import { indiceParole, langueParole } from "./voix.js";

export let rec = null,
  micOn = false,
  micBase = "";

const INTERRO =
  /^(qui|que|quoi|quand|où|ou|comment|pourquoi|combien|quel|quelle|quels|quelles|est[- ]ce|peux[- ]tu|peut[- ]on|as[- ]tu|es[- ]tu|tu peux|tu sais|sais[- ]tu|y a[- ]t[- ]il|c'est quoi)\b/i;

export function ponctuer(t) {
  t = String(t || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!t) return t;
  t = t[0].toUpperCase() + t.slice(1);
  if (/[.!?…]$/.test(t)) return t;
  if (INTERRO.test(t)) return t + " ?";
  return t.split(" ").length >= 6 ? t + "." : t;
}

export function stopMic() {
  micOn = false;
  micBase = "";
  if (rec) {
    try {
      rec.onresult = null;
      rec.onend = null;
      rec.onerror = null;
      rec.abort ? rec.abort() : rec.stop();
    } catch {}
    rec = null;
  }
  $("#mic").classList.remove("on");
}

// Dictée par enregistrement + transcription : fonctionne partout (iPhone en app installée compris), 2 min au plus.
export let enreg = null,
  enregT = 0;

const dicteeDirect = { t: 0, base: "", fini: true };

export async function dicteeEnreg() {
  if (enreg) {
    const e = enreg;
    enreg = null;
    clearTimeout(enregT);
    clearInterval(dicteeDirect.t);
    $("#mic").classList.remove("on");
    const d = e.duree(),
      blob = await e.arreter();
    const base = dicteeDirect.base;
    dicteeDirect.fini = true;
    if (d < 0.7) {
      toast("Trop court");
      return;
    }
    toast("Transcription…");
    try {
      const t = await transcrireAuto(
        new File([blob], "dictee." + (/mp4/.test(blob.type) ? "m4a" : "webm"), { type: blob.type }),
        WORKER_URL,
        { langue: langueParole(), indice: indiceParole() },
      );
      const inp = $("#in");
      if (!t.texte) {
        inp.value = base;
        inp.dispatchEvent(new Event("input"));
        toast("Je n'ai rien entendu");
        return;
      }
      inp.value = (base + " " + ponctuer(t.texte)).trim();
      inp.dispatchEvent(new Event("input"));
      inp.focus();
      JN.log("mic", { etat: "transcrit", s: Math.round(d) });
    } catch (x) {
      const inp = $("#in");
      inp.value = inp.value.replace(/ …$/, "");
      inp.dispatchEvent(new Event("input"));
      toast("Transcription impossible : " + String((x && x.message) || x).slice(0, 60));
    }
    return;
  }
  try {
    enreg = await MED.demarrerEnregistrement();
    $("#mic").classList.add("on");
    toast("🎙️ Je t'écoute… touche le micro pour terminer");
    JN.log("mic", { etat: "enregistrement" });
    enregT = setTimeout(() => {
      if (enreg) dicteeEnreg();
    }, 120000);
    // Texte en direct : toutes les 5 s (8 s après 20 s de parole ; 3.5.1 : moins d'envois, quotas épargnés), ce qui a été dit jusqu'ici est transcrit et affiché ;
    // la transcription finale, plus précise, remplace ce brouillon quand on touche le micro.
    const e = enreg;
    dicteeDirect.base = $("#in").value.trim();
    dicteeDirect.fini = false;
    let enCours = false,
      dernier = 0;
    dicteeDirect.t = setInterval(async () => {
      const d = e.duree();
      if (enCours || enreg !== e || d < 2.5 || d > 90 || Date.now() - dernier < (d > 20 ? 8000 : 5000))
        return;
      enCours = true;
      dernier = Date.now();
      try {
        const b = e.apercu();
        const t = await transcrireAuto(
          new File([b], "dictee." + (/mp4/.test(b.type) ? "m4a" : "webm"), { type: b.type }),
          WORKER_URL,
          { langue: langueParole(), indice: indiceParole() },
        );
        if (enreg === e && !dicteeDirect.fini && t.texte) {
          const inp = $("#in");
          inp.value = (dicteeDirect.base + " " + t.texte).trim() + " …";
          inp.dispatchEvent(new Event("input"));
        }
      } catch {
      } finally {
        enCours = false;
      }
    }, 500);
  } catch (x) {
    enreg = null;
    toast(
      /denied|not ?allowed|permission/i.test(String(x && (x.name || x.message)))
        ? "Micro refusé : autorise-le dans les réglages"
        : "Micro impossible : " + String((x && x.message) || x).slice(0, 50),
    );
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherDictee() {
  $("#mic").onclick = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (enreg || (!SR && audioDispo()) || (isStandalone() && plat() === "ios" && audioDispo())) {
      dicteeEnreg();
      return;
    }
    if (!SR) {
      toast(
        plat() === "ios"
          ? "Sur iPhone, dicte avec le micro 🎤 du clavier"
          : "Micro non disponible dans ce navigateur : essaie Chrome ou Edge",
      );
      JN.log("mic", { etat: "indisponible" });
      return;
    }
    if (micOn) {
      stopMic();
      JN.log("mic", { etat: "stop" });
      return;
    }
    try {
      rec = new SR();
      rec.lang = "fr-FR";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      micOn = true;
      micBase = $("#in").value.trim();
      $("#mic").classList.add("on");
      JN.log("mic", { etat: "start" });
      rec.onresult = (e) => {
        let interim = "";
        for (let k = e.resultIndex; k < e.results.length; k++) {
          const r = e.results[k];
          if (r.isFinal) micBase = (micBase + " " + ponctuer(r[0].transcript)).trim();
          else interim += r[0].transcript;
        }
        const inp = $("#in");
        inp.value = (micBase + (interim ? " " + interim.trim() : "")).trim();
        inp.dispatchEvent(new Event("input"));
      };
      rec.onerror = (e) => {
        JN.log("mic", { etat: "erreur", err: e && e.error });
        if (e && (e.error === "not-allowed" || e.error === "service-not-allowed")) {
          stopMic();
          if (e.error === "service-not-allowed" && audioDispo()) {
            dicteeEnreg();
            return;
          }
          toast("Micro refusé : autorise-le dans les réglages");
        }
      };
      rec.onend = () => {
        if (micOn) {
          try {
            rec.start();
          } catch {
            stopMic();
          }
        }
      };
      rec.start();
    } catch (x) {
      stopMic();
      toast("Micro impossible");
      JN.log("mic", { etat: "exception", msg: String((x && x.message) || x) });
    }
  };
}
