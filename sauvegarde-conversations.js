// sauvegarde-conversations.js — Conversations sur l'appareil : titre automatique, paires
// question/réponse, sauvegarde (localStorage + images dans IndexedDB), réhydratation, conversation
// courante.
import * as IMG from "./stockage.js";
import * as CR from "./creations.js";
import * as JN from "./journal.js";
import { render } from "./affichage-messages.js";
import { S, st } from "./etat.js";
import { rhist } from "./historique.js";

export const cur0 = () => st.convs.find((c) => c.id === st.cur);

// Titre de conversation : la question sans formule de politesse, coupée proprement à un mot entier.
export function titreAuto(t) {
  let x =
    String(t)
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^(?:(?:bonjour|salut|coucou|hello|bonsoir|hey)(?: onna[iï]a)?[ ,!.]*)+/i, "")
      .replace(
        /^(?:(?:est-ce que |stp |svp |s'il te pla[iî]t |peux-tu |tu peux |pourrais-tu |j'aimerais (?:que tu )?|je voudrais (?:que tu )?))+/i,
        "",
      )
      .replace(/[?!.]+$/, "")
      .trim() || String(t).trim();
  x = x[0].toUpperCase() + x.slice(1);
  if (x.length <= 42) return x;
  const c = x.slice(0, 42),
    k = c.lastIndexOf(" ");
  return (k > 20 ? c.slice(0, k) : c) + "…";
}

// Paires question / réponse d'une conversation (pour rendre à Onnaïa le contexte d'une conversation rouverte)
export function paires(c) {
  const out = [];
  if (!c) return out;
  for (let i = 0; i < c.m.length; i++) {
    const m = c.m[i];
    if (m.r !== "user") continue;
    const a = c.m[i + 1];
    if (a && a.r === "ai" && !a.err && !a.img)
      out.push({
        q:
          m.c +
          (m.file && m.file.name
            ? " [" +
              ({ image: "photo", video: "vidéo", audio: "audio" }[m.file.kind] || "fichier") +
              " jointe par l'utilisateur et lue par Onnaïa : " +
              m.file.name +
              "]"
            : ""),
        a: a.c,
      });
  }
  return out;
}

/** Fichiers (images, vidéos, musiques) rangés dans « Mes créations » ou le Studio : jamais effacés avec une conversation. */
export function idsProteges() {
  const ids = new Set();
  try {
    for (const x of CR.lire()) for (const v of x.versions || []) if (v.ref) ids.add(v.ref);
  } catch {}
  for (const h of S.g("studio", []) || []) if (h && h.mediaId) ids.add(h.mediaId);
  return ids;
}

/** Efface les fichiers d'une conversation supprimée, sauf ceux gardés dans « Mes créations ». */
export function supprimerFichiers(ids) {
  const p = idsProteges();
  return IMG.supprimer((ids || []).filter((id) => id && !p.has(id)));
}

export const idsImages = (c) =>
  (c.m || [])
    .flatMap((m) => [
      m.imgId,
      m.mediaId,
      m.file && m.file.fullId,
      m.file && m.file.videoId,
      ...Object.values(m.exe || {}).flatMap((v) => v.ids || []),
    ])
    .filter(Boolean);

export const persistable = (c) => ({
  ...c,
  m: c.m.map((m) => {
    let o = m;
    if (o.img && (o.imgId || !/^https?:/.test(o.img))) {
      o = { ...o, img: null };
      if (!o.imgId) o = { ...o, c: o.c + " (image non conservée)" };
    }
    if (o.mediaSrc) o = { ...o, mediaSrc: null };
    if (o.file && o.file.full) o = { ...o, file: { ...o.file, full: undefined } };
    if (o.file && o.file.videoSrc) o = { ...o, file: { ...o.file, videoSrc: undefined } };
    if (o.exe)
      o = {
        ...o,
        exe: Object.fromEntries(
          Object.entries(o.exe)
            .filter(([, v]) => !v.enCours)
            .map(([k, v]) => [k, { ...v, imgs: undefined }]),
        ),
      };
    return o;
  }),
});

// 3.9.0 : plus aucune conversation effacée toute seule (avant : au-delà de 50, ou quand la place manquait).
// Plus de place → l'utilisateur est prévenu (espace.js, via S.s) et choisit lui-même quoi supprimer.
export function save() {
  const ok = S.s("convs", st.convs.map(persistable));
  if (!ok) JN.log("stockage_plein", { n: st.convs.length });
  S.s("cur", st.cur);
  if (LARGE.matches) rhist();
}

export const LARGE = matchMedia("(min-width:1100px)");

// Rend leurs images aux messages d'une conversation (elles vivent dans IndexedDB, pas dans la conversation).
export async function rehydrater(c) {
  if (!c) return;
  let change = false;
  for (const m of c.m) {
    if (m.mediaId && !m.mediaSrc) {
      const u = await IMG.lire(m.mediaId);
      if (u) {
        m.mediaSrc = u;
        change = true;
      }
    }
    if (m.imgId && !m.img) {
      const u = await IMG.lire(m.imgId);
      if (u) {
        m.img = u;
        change = true;
      }
    }
    if (m.file && m.file.videoId && !m.file.videoSrc) {
      const u = await IMG.lire(m.file.videoId);
      if (u) {
        m.file.videoSrc = u;
        change = true;
      }
    }
    if (m.file && m.file.fullId && !m.file.full) {
      const u = await IMG.lire(m.file.fullId);
      if (u) {
        m.file.full = u;
        change = true;
      }
    }
    for (const v of Object.values(m.exe || {}))
      if (v.ids && v.ids.length && !v.imgs) {
        v.imgs = (await Promise.all(v.ids.map((id) => IMG.lire(id)))).filter(Boolean);
        change = true;
      }
  }
  if (change && cur0() === c) render();
}

export function cur() {
  let c = cur0();
  if (!c) {
    c = { id: Date.now(), t: "", d: Date.now(), m: [] };
    st.convs.push(c);
    st.cur = c.id;
  }
  return c;
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherSauvegardeConversations() {
  try {
    LARGE.addEventListener("change", () => {
      if (LARGE.matches) rhist();
    });
  } catch {}
}
