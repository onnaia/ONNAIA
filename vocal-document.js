// vocal-document.js — Ouverture du mode document et de la conversation vocale (modules chargés à la
// demande), choix de l'assistant vocal.
import * as JN from "./journal.js";
import { peut } from "./droits.js";
import * as LIVE from "./live.js";
import { modelesParFonction } from "./onnaia-corps.mjs";
import { WORKER_URL } from "./config.js";
import { render } from "./affichage-messages.js";
import { assistantCourant } from "./assistants-ui.js";
import { fermerOutils, preremplir } from "./barre-ecriture.js";
import { needTools } from "./chargeur-outils.js";
import { FR } from "./consentement.js";
import { audioDispo } from "./creation-medias.js";
import { ponctuer, stopMic } from "./dictee.js";
import { send } from "./envoi.js";
import { S, esc, st, toast } from "./etat.js";
import { isStandalone, plat } from "./installation.js";
import { nx } from "./moteur-ia.js";
import { copy } from "./navigation.js";
import { md } from "./rendu-markdown.js";
import { cur, cur0, save } from "./sauvegarde-conversations.js";
import { transcrireAuto } from "./transcription.js";
import {
  indiceParole,
  langueParole,
  meilleureVoix,
  parlerPerso,
  phrases,
  pourLire,
  voixPersoChoisie,
} from "./voix.js";

// ---------- Mode document et conversation vocale (modules chargés à la demande) ----------
export async function ouvrirDocument(texte, oo = {}) {
  fermerOutils();
  let D;
  try {
    D = await import("./document.js");
  } catch {
    toast("Mode document indisponible");
    return;
  }
  D.ouvrirDocument({
    texte,
    md: (t) => md(t),
    toast,
    copier: copy,
    journal: (t, d) => JN.log(t, d),
    envoyerAuChat: (t) => preremplir(t),
    transformer: async (t, consigne, o) => {
      if (!navigator.onLine) throw new Error("pas de connexion");
      nx.instructionsPerso = String(S.g("instructions", "") || "");
      return await nx.transformerTexte(t, consigne, o);
    },
    exporter: async (fmt, t, titre) => {
      toast("Création du fichier…");
      try {
        const T = await needTools(),
          r = await T.makeFile(fmt, t, titre),
          res = await T.saveBlob(r.blob, r.name);
        toast(res === "cancel" ? "Annulé" : "Fichier prêt : " + r.name);
      } catch (e) {
        toast("Création impossible : " + ((e && e.message) || "erreur"));
      }
    },
  });
  if (oo.liste)
    setTimeout(() => {
      try {
        const d = document.getElementById("doc"),
          b = d && d.querySelector('[data-d="liste"]');
        if (b) b.click();
      } catch {}
    }, 60);
}

// Choix de l'assistant vocal : la voix d’Onnaïa (toutes ses IA) ou l'assistant vocal en direct d'une clé (Gemini Live, OpenAI Realtime…)
function assistantsVocaux() {
  return peut("byok") ? LIVE.assistantsLive(st.perso || [], modelesParFonction) : [];
}

function choisirVocal() {
  const l = assistantsVocaux(),
    der = S.g("vocal_choix", "onnaia");
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Conversation vocale</h2><p class="note">Choisis qui te répond. Onnaïa retient ton choix pour la prochaine fois.</p><div class="choix-as"><button type="button" data-a="vocchoix" data-i="-1" class="' +
    (der === "onnaia" ? "on" : "") +
    "\"><span>🎙️ <b>Onnaïa</b></span><small>Toutes les IA d’Onnaïa, voix de ton appareil (ou celle de ta clé si tu l'as choisie)</small></button>" +
    l
      .map(
        (x, i) =>
          '<button type="button" data-a="vocchoix" data-i="' +
          i +
          '" class="' +
          (der === x.nom ? "on" : "") +
          '"><span>⚡ <b>' +
          esc(x.p.nom) +
          "</b> en direct</span><small>" +
          esc(x.m) +
          " : répond avec sa propre voix, tu peux lui couper la parole (consomme le crédit de ta clé)</small></button>",
      )
      .join("") +
    '</div><button class="b2" data-a="frclose">Annuler</button></div>';
  const b = FR.querySelector(".on") || FR.querySelector('[data-a="vocchoix"]');
  if (b) b.focus();
}

export function lancerVocalChoisi(i) {
  FR.hidden = true;
  const l = assistantsVocaux(),
    a = i >= 0 ? l[i] : null;
  S.s("vocal_choix", a ? a.nom : "onnaia");
  if (!a) {
    ouvrirVocal(-1);
    return;
  }
  if (st.busy) {
    toast("Attends la fin de la réponse en cours");
    return;
  }
  if (!navigator.onLine) {
    toast("La conversation vocale a besoin d'une connexion");
    return;
  }
  stopMic();
  try {
    if (speechSynthesis.speaking) speechSynthesis.cancel();
  } catch {}
  JN.log("live", { etat: "debut", nom: a.p.nom, modele: a.m });
  const as = assistantCourant();
  LIVE.ouvrirLive({
    a,
    consignes:
      "Tu es Onnaïa, une assistante vocale bienveillante. Réponds toujours en français de France, à l'oral : phrases courtes et naturelles, sans listes ni symboles." +
      (as && as.id !== "general" && as.consignes ? " Rôle : " + String(as.consignes).slice(0, 1500) : "") +
      (S.g("instructions", "")
        ? " Préférences de l'utilisateur : " + String(S.g("instructions", "")).slice(0, 800)
        : ""),
    journal: (k, d) => JN.log(k, d),
    toast,
    secours: () => ouvrirVocal(-1),
    surFin: (tours) => {
      if (!tours.length) return;
      const c = cur();
      if (!c.m.length && !c.mode && st.modeSuivant) {
        c.mode = st.modeSuivant;
        st.modeSuivant = null;
      }
      for (const x of tours) {
        if (x.r === "user") c.m.push({ r: "user", c: x.c });
        else c.m.push({ r: "ai", p: "local", c: x.c + "\n\n_En direct · " + a.p.nom + "_" });
      }
      save();
      render();
    },
  });
}

export async function ouvrirVocal(choix) {
  fermerOutils();
  if (st.busy) {
    toast("Attends la fin de la réponse en cours");
    return;
  }
  if (!navigator.onLine) {
    toast("La conversation vocale a besoin d'une connexion");
    return;
  }
  if (choix === undefined && assistantsVocaux().length) {
    choisirVocal();
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition,
    enreg = audioDispo() && !!(navigator.mediaDevices && window.MediaRecorder);
  const navig = !!SR && !(isStandalone() && plat() === "ios") && !(enreg && S.g("vocal_relais", false));
  if (!navig && !enreg) {
    toast("La conversation vocale n'est pas disponible sur ce navigateur");
    return;
  }
  if (!("speechSynthesis" in window)) {
    toast("La voix de l'appareil est indisponible sur ce navigateur");
    return;
  }
  stopMic();
  try {
    if (speechSynthesis.speaking) speechSynthesis.cancel();
  } catch {}
  // Phrase d'accueil dite tout de suite, dans le geste de l'utilisateur : c'est ce qui autorise la voix sur iPhone.
  try {
    const u = new SpeechSynthesisUtterance("Je t'écoute.");
    u.lang = "fr-FR";
    const v = meilleureVoix();
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch {}
  let V;
  try {
    V = await import("./vocal.js");
  } catch {
    toast("Conversation vocale indisponible");
    return;
  }
  V.ouvrirVocal({
    navigateur: navig,
    toast,
    journal: (t, d) => JN.log(t, d),
    voix: meilleureVoix,
    parler: voixPersoChoisie() ? (ph, o2) => parlerPerso(ph, o2) : null,
    preparer: (t) => phrases(pourLire(t).slice(0, 1800)),
    transcrire: async (b) => {
      const t = await transcrireAuto(
        new File([b], "vocal." + (/mp4/.test(b.type) ? "m4a" : "webm"), { type: b.type }),
        WORKER_URL,
        { langue: langueParole(), indice: indiceParole() },
      );
      return ponctuer(t.texte || "");
    },
    repondre: async (t) => {
      const n0 = cur().m.length;
      st.vocal = true;
      nx.annuaire.vocal = true;
      try {
        await send(t);
      } finally {
        st.vocal = false;
        nx.annuaire.vocal = false;
      }
      const c = cur0(),
        m = c && c.m[c.m.length - 1];
      return m && m.r === "ai" && c.m.length > n0 + 1
        ? m.img
          ? "Voici l'image demandée, elle est affichée à l'écran."
          : m.c
        : "";
    },
  });
}
