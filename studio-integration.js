// studio-integration.js — Lien entre l'appli et le studio de création (studio.js) : retouche et
// ouverture du studio.
import { WORKER_URL } from "./config.js";
import { retoucherImagePerso } from "./onnaia-corps.mjs";
import * as JN from "./journal.js";
import * as IMG from "./stockage.js";
import { say } from "./affichage-messages.js";
import { fermerOutils } from "./barre-ecriture.js";
import {
  MARQUE_IA,
  candidatsMedia,
  cleVia,
  decrirePourRecreer,
  retoucheDirecteRefusee,
  creerMedia,
  noterAvisCrea,
  texteReglages,
  versBlob,
} from "./creation-medias.js";
import { S, expert, toast } from "./etat.js";
import { FR_RE, enAnglais, estModifImage, imageGratuite } from "./images.js";
import { view } from "./navigation.js";
import { notifier } from "./notifications.js";
import { pauseActive, pauseSpe, persoPour, raisonIndispo, reussiSpe } from "./pauses-ia.js";
import { dimensionsImage, shrink } from "./pieces-jointes.js";
import { limite } from "./puter.js";
import { cur } from "./sauvegarde-conversations.js";

// Retouche depuis le studio : une clé perso qui sait retoucher d'abord, sinon la retouche gratuite d’Onnaïa (relais)
async function retoucherStudio({ prompt, image, base = "" }) {
  const fic =
    image instanceof File ? image : new File([image], "photo.png", { type: image.type || "image/png" });
  for (const { p, m, k } of persoPour("retouche")) {
    if (pauseActive(k)) continue;
    try {
      const u = await retoucherImagePerso({
        url: p.url,
        apiKey: p.apiKey,
        model: m,
        image: fic,
        prompt,
        fetchFn: (...x) => fetch(...x),
      });
      reussiSpe(k);
      return { blob: await versBlob(u), via: p.nom + " · " + m };
    } catch (e) {
      pauseSpe(k, e);
      JN.log("retouche_echec", {
        via: "perso",
        nom: p.nom,
        msg: String((e && e.message) || e).slice(0, 200),
      });
    }
  }
  const du = await shrink(fic, 512); // 3.9.2 : la retouche gratuite (Flux 2) prend la photo en référence à 512 px au plus
  // 3.7.2 : retouche directe refusée sur le compte gratuit → nouvelle image d'après la description (de la création ou de la photo)
  const recreer = async () => {
    const desc = base || (await decrirePourRecreer(du));
    const g = await imageGratuite(prompt, {}, { base: desc });
    JN.log("route", { via: "retouche_recreation", depuis: base ? "studio" : "photo" });
    return { blob: g.blob, via: g.via + " · nouvelle version (retouche directe indisponible en gratuit)" };
  };
  if (retoucheDirecteRefusee()) return recreer();
  const pEn = await enAnglais(prompt);
  const r = await limite(
    fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "retouche",
        image: du,
        ...(await dimensionsImage(URL.createObjectURL(fic))),
        prompt: pEn,
        traduit: pEn !== prompt || !FR_RE.test(prompt),
      }),
    }),
    90000,
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.image) {
    if (r.status !== 429 && r.status !== 401) {
      if (r.status === 403 || j.kind === "modele_indisponible") S.s("retouche_refus", Date.now());
      return recreer();
    }
    throw new Error(j.error || "retouche impossible (HTTP " + r.status + ")");
  }
  return { blob: await versBlob(j.image), via: "Onnaïa (gratuit) · retouche" };
}

export async function ouvrirStudio(o = {}) {
  fermerOutils();
  let ST;
  try {
    ST = await import("./studio.js");
  } catch {
    toast("Studio indisponible");
    return;
  }
  JN.log("studio", { etape: "ouvert", sorte: o.type || undefined });
  ST.ouvrirStudio(
    {
      S,
      IMG,
      toast,
      notifier,
      journal: (k, d) => JN.log(k, d),
      avis: (h, val, avant) => noterAvisCrea(cleVia(h.via), val, avant),
      texteReglages,
      creerMedia,
      imageGratuite,
      estModifImage,
      retoucher: retoucherStudio,
      expert, // 3.9.0 : réglages techniques du Studio seulement en mode expert
      candidats: (type, tous) => candidatsMedia(type === "image" ? "images" : type, false, tous),
      raison: (type) => raisonIndispo(type === "image" ? "images" : type),
      envoyer: (h) => {
        const c = cur(),
          img = !/^(video|audio)/.test(h.mime || "");
        const m = {
          p: "local",
          c:
            (h.type === "video" ? "Vidéo" : h.type === "musique" ? "Musique" : "Image") +
            " créée dans le studio" +
            (h.via ? " avec **" + h.via + "**" : "") +
            " : « " +
            h.prompt +
            " »" +
            MARQUE_IA(h.via || ""),
          studio: { type: h.type, prompt: h.prompt, R: h.R || {} },
        };
        if (img) {
          m.img = h.src;
          m.imgId = h.mediaId;
          m.prompt = h.prompt;
          m.imgIA = { modele: h.via || "", fournisseur: "Studio" };
        } else {
          m.media = h.type === "video" ? "video" : "audio";
          m.mediaId = h.mediaId;
          m.mediaSrc = h.src;
        }
        say(c, m);
        view("chat");
      },
    },
    o,
  );
}
