// images.js — Génération d'image depuis la conversation : traduction en anglais, Puter, Cloudflare,
// image gratuite.
import { WORKER_URL } from "./config.js";
import { messageQuota, quotaDepuis } from "./compte.js";
import * as JN from "./journal.js";
import { genererImagePerso } from "./onnaia-corps.mjs";
import * as IMG from "./stockage.js";
import { say } from "./affichage-messages.js";
import { audCompte } from "./audience.js";
import { needTools } from "./chargeur-outils.js";
import { cleCrea, courseCreation, satureP, scoreCrea } from "./creation-medias.js";
import { st } from "./etat.js";
import { cfV, nx, puterOK } from "./moteur-ia.js";
import { artefactMedia } from "./panneau-creations.js";
import { noterLent, pauseActive, pauseSpe, persoPour, reussiSpe } from "./pauses-ia.js";
import { limite, puterGuardImg } from "./puter.js";
import { vivant, wait } from "./taches.js";
import { enrichirPrompt, estModifImage, styleImage } from "./style-image.js";
export { enrichirPrompt, estModifImage, styleImage };

// ---------- Studio de création (Image · Vidéo · Musique) : même moteur que la conversation, tous les réglages ----------
export async function imageGratuite(prompt, R = {}, o = {}) {
  const base = o.base || "", pEn0 = await enAnglais(prompt, { base }),
    pEn = enrichirPrompt(pEn0 === prompt && base ? base + ", " + prompt : pEn0, (base ? base + " ; " : "") + prompt);
  if (puterOK && !nx.annuaire.fournisseurEnPause("puter")) {
    try {
      const im = await puterGuardImg(pEn);
      if (im && im.src) {
        const b = await (await fetch(im.src)).blob();
        return { blob: b, via: "Puter" };
      }
    } catch (e) {
      JN.log("image_echec", { voie: "puter", msg: String((e && e.message) || e).slice(0, 100) });
    }
  }
  const r = await limite(
    fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: true, prompt: pEn, traduit: !FR_RE.test(pEn0), style: styleImage((base ? base + " ; " : "") + prompt) }),
    }),
    60000,
  );
  if (!r.ok) throw new Error("HTTP " + r.status);
  const j = await r.json();
  if (!j.image) throw new Error("image vide");
  return { blob: await (await fetch(j.image)).blob(), via: "Onnaïa (gratuit) · " + (j.model || "flux") };
}

// ---------- Génération d'image : traduction en anglais -> compte Puter (ses crédits) -> Cloudflare Flux (crédits Onnaïa) ----------
export const promptEn = new Map(),
  FR_RE =
    /[àâäçéèêëîïôöùûüœ]|\b(le|la|les|un|une|des|du|de|d'|et|avec|sur|dans|qui|au|aux|en|pour|sous|près|vue)\b/i;

// Les générateurs d'images comprennent mieux l'anglais : la demande (et seulement elle) est traduite avant l'envoi.
// 3.7.2 : avec o.base (description de l'image précédente), la modification est FUSIONNÉE avec elle : le sujet n'est jamais perdu.
export async function enAnglais(prompt, o = {}) {
  const base = String(o.base || "").trim(), cle = base ? base + " ⟶ " + prompt : prompt;
  if (promptEn.has(cle)) return promptEn.get(cle);
  if (base) {
    try {
      nx.annuaire.reglage = { niveau: 2, difficulte: "simple", premium: false };
      const r = await nx.annuaire.appelerViaAnnuaire({
        fonctionnalite: "translation",
        rapide: true,
        timeoutMs: 15000,
        messages: [
          {
            role: "system",
            content:
              "You write prompts for an image generator. Merge the ORIGINAL image description and the requested CHANGE into ONE complete English description of the new image. Keep every detail of the original (subject, action, setting, style) unless the change replaces it. Reply with the description only: no quotes, no comments.",
          },
          { role: "user", content: "ORIGINAL: " + base.slice(0, 700) + "\nCHANGE: " + prompt + "\n(Answer in English.)" },
        ],
      });
      const t = String(r.texte || "").replace(/^["'«\s]+|["'»\s]+$/g, "").replace(/\s*\n+\s*/g, " ").trim();
      if (t && t.length >= 8 && t.length <= 900) {
        promptEn.set(cle, t);
        JN.log("image_traduction", { ok: true, fusion: true, via: r.transportId });
        return t;
      }
    } catch (e) {
      JN.log("image_traduction", { ok: false, fusion: true, msg: String((e && e.message) || e).slice(0, 100) });
    }
    JN.log("image_traduction", { ok: false, fusion: true, msg: "réponse inutilisable" });
    return base + ", " + prompt; // secours : le relais traduira, le sujet reste là
  }
  if (!FR_RE.test(prompt)) return prompt;
  try {
    nx.annuaire.reglage = { niveau: 2, difficulte: "simple", premium: false };
    const r = await nx.annuaire.appelerViaAnnuaire({
      fonctionnalite: "translation",
      rapide: true,
      timeoutMs: 12000,
      messages: [
        {
          role: "system",
          content:
            "You translate image descriptions from French into English. Reply with the English translation only: no quotes, no comments. Keep every detail (subjects, colors, style, quantity, setting). Add nothing.",
        },
        { role: "user", content: prompt },
      ],
    });
    const t = String(r.texte || "")
      .replace(/^["'«\s]+|["'»\s]+$/g, "")
      .replace(/\s*\n+\s*/g, " ")
      .trim();
    // une « traduction » nettement plus longue que la demande, ou qui décrit une photo jamais demandée, est une invention : rejetée
    const invente =
      /^(a |an |the )?(black and white |colou?r )?(photo|photograph|picture|image|illustration) (of|showing)\b/i.test(
        t,
      ) && !/photo|image|illustration|portrait/i.test(prompt);
    if (t && t.length <= Math.max(160, prompt.length * 2.6) && !invente) {
      promptEn.set(prompt, t);
      JN.log("image_traduction", { ok: true, via: r.transportId });
      return t;
    }
  } catch (e) {
    JN.log("image_traduction", { ok: false, msg: String((e && e.message) || e).slice(0, 100) });
  }
  return prompt;
}

export async function genImage(c, prompt, tok = st.req, o = {}) {
  const debutImage = Date.now();
  wait(o.base ? "Nouvelle version de l'image… (10 à 30 s)" : "Génération de l'image… (10 à 30 s)");
  const base = String(o.base || "").trim(),
    demande = prompt,
    desc = base ? (base + " ; " + prompt).slice(-700) : prompt; /* description complète gardée pour les retouches suivantes */
  let url = null,
    last = "";
  let T = null;
  try {
    T = await needTools();
  } catch {}
  const pEn0 = await enAnglais(demande, { base });
  if (!vivant(tok)) return;
  const pEn = enrichirPrompt(pEn0, desc);
  prompt = desc;
  const voies = [];
  let modeleImg = "",
    fournImg = "";
  const dejaEn = !FR_RE.test(pEn0); /* encore en français (traduction impossible) : le relais traduira */
  for (const { p, m, k } of persoPour("images"))
    voies.push({
      nom: "perso",
      cle: cleCrea(p.nom, m),
      saute: () => !!pauseActive(k) || satureP(p),
      lent: () => noterLent(k),
      f: async (sig) => {
        const u = await genererImagePerso({
          url: p.url,
          apiKey: p.apiKey,
          model: m,
          prompt: /^(gpt-image|dall-?e|imagen)/i.test(m) ? prompt : pEn,
          fetchFn: (...x) => fetch(...x),
          signal: sig,
          timeoutMs: 150000,
        });
        reussiSpe(k);
        return { u, modele: m, fourn: p.nom };
      },
      echec: (e, ms) => {
        pauseSpe(k, e);
        JN.log("image_echec", {
          voie: "perso",
          nom: p.nom,
          modele: m,
          ms,
          msg: String((e && e.message) || e).slice(0, 300),
        });
      },
    });
  const pannePuter = (e) => {
    const l = String((e && e.message) || e);
    JN.log("image_echec", { voie: "puter", msg: l.slice(0, 200) });
    nx.annuaire.poserPanneFournisseur("puter", {
      kind: /credit|quota|limit|insufficient|402|429/i.test(l) ? "quota" : "unknown",
      raison: l,
      dureeMs: /credit|quota|limit|insufficient|402|429/i.test(l) ? 3 * 3600e3 : 5 * 60e3,
    });
  };
  if (puterOK && !nx.annuaire.fournisseurEnPause("puter"))
    voies.push({
      nom: "puter",
      f: async () => {
        const im = await puterGuardImg(pEn);
        if (!im || !im.src) throw new Error("image vide");
        return { u: im.src, modele: "", fourn: "Puter" };
      },
      echec: pannePuter,
    });
  if (cfV >= 2 && !nx.annuaire.fournisseurEnPause("cloudflare"))
    voies.push({
      nom: "cloudflare",
      cle: cleCrea("cloudflare", "@cf/black-forest-labs/flux-1-schnell"),
      f: async (sig) => {
        const r = await limite(
          fetch(WORKER_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: true, prompt: pEn, traduit: dejaEn, style: styleImage(desc) }),
            signal: sig,
          }),
          60000,
        );
        if (!r.ok) throw new Error("HTTP " + r.status);
        const j = await r.json();
        if (!j.image) throw new Error("image vide");
        return { u: j.image, modele: j.model || "@cf/black-forest-labs/flux-1-schnell", fourn: "Cloudflare" };
      },
      echec: (e, ms) =>
        JN.log("image_echec", { voie: "cloudflare", ms, msg: String((e && e.message) || e).slice(0, 200) }),
    });
  // 3.6.2 : une voie qui a reçu plusieurs avis négatifs attend plus longtemps avant d'être lancée (une meilleure a le temps de finir)
  for (const v of voies) if (v.cle && scoreCrea(v.cle) <= -2) v.differe = true;
  // Course (3.5.1) + arrêt réel : le bouton stop coupe toutes les créations en cours
  const ac = new AbortController(),
    garde = setInterval(() => {
      if (!vivant(tok)) {
        ac.abort();
        clearInterval(garde);
      }
    }, 400);
  let voieImg = "",
    msImg = 0;
  try {
    const r = await courseCreation(voies, { signal: ac.signal });
    url = r.u;
    modeleImg = r.modele;
    fournImg = r.fourn;
    msImg = r.ms;
    voieImg =
      voies.find((v) => v.f === r.vf)?.nom ||
      (r.fourn === "Puter" ? "puter" : r.fourn === "Cloudflare" ? "cloudflare" : "perso");
    JN.log("image_ok", {
      voie: voieImg,
      modele: modeleImg || undefined,
      nom: fournImg,
      ms: msImg,
      prompt,
      prompt_en: pEn !== prompt,
      style: styleImage(desc),
      fusion: !!base,
    });
  } catch (e) {
    last = String((e && e.message) || e);
    if (e && e.arrete) JN.log("image_arretee", {});
  } finally {
    clearInterval(garde);
  }
  if (!vivant(tok)) return;
  if (url) {
    audCompte("images");
    const blob = url instanceof Blob ? url : null,
      src = blob ? URL.createObjectURL(blob) : url,
      id = await IMG.garder(blob || url);
    say(c, {
      p: "local",
      c: o.note || (base ? "Voici la nouvelle version de l'image." : "Voici ton image."),
      img: src,
      imgId: id,
      prompt,
      imgIA: {
        modele: voieImg === "puter" ? "" : modeleImg,
        fournisseur:
          voieImg === "puter" ? "Puter" : voieImg === "perso" ? fournImg + " (ta clé)" : "Cloudflare",
        traduit: pEn !== prompt && voieImg !== "perso",
      },
      ms: msImg,
    });
    try {
      artefactMedia(c, "image", prompt, id, src);
    } catch {}
  } else {
    // 3.9.0 : limite du jour d’Onnaïa atteinte pendant cette création : on le dit simplement (et comment continuer)
    const qn = quotaDepuis(debutImage);
    say(c, {
      p: "local",
      err: 1,
      pbtn: !puterOK ? 1 : 0,
      ...(qn && qn.compte && !qn.complet ? { cpt: 1 } : {}),
      c: qn ? messageQuota(qn, puterOK) : "Impossible de générer l'image pour le moment. Réessaie dans quelques instants.",
    });
  }
}
