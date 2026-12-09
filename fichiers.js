// fichiers.js — Fichiers créés par Onnaïa : vignette, carte fichier, téléchargement, menu de
// téléchargement et export d'un message.
import { ic } from "./icones.js";
import * as JN from "./journal.js";
import { needTools } from "./chargeur-outils.js";
import { L, V, esc, g, st, toast } from "./etat.js";
import { plat } from "./installation.js";
import { kb } from "./pieces-jointes.js";
import { cur0 } from "./sauvegarde-conversations.js";
import { nomIA } from "./transparence.js";

export async function showDl(i) {
  const c = cur0(),
    m = c && c.m[i];
  if (!m) return;
  let T;
  try {
    T = await needTools();
  } catch (e) {
    toast(e.message);
    return;
  }
  st.dlm = m;
  g("dlbox").innerHTML =
    '<div class="set-title" style="margin-bottom:8px">Télécharger la réponse</div>' +
    T.exportFormats(m.c)
      .map((f) => '<button class="b2" data-fmt="' + f.fmt + '">' + esc(f.label) + "</button>")
      .join("") +
    '<button class="b2" data-fmt="">Fermer</button>';
  g("dlmenu").style.display = "flex";
}

export async function exportMsg(fmt) {
  toast("Création du fichier…");
  try {
    const T = await needTools();
    if (fmt === "convjson") {
      const c = st.dlm.conv,
        d = {
          app: "ONNAÏA",
          version: V,
          titre: c.t || "Conversation",
          exporte: new Date().toISOString(),
          messages: c.m.map((m) => ({
            role: m.r === "user" ? "utilisateur" : "onnaia",
            texte: m.c,
            ...(m.ia ? { ia: (nomIA(m.ia) || {}).modele || m.ia } : {}),
            ...(m.src && m.src.length ? { sources: m.src } : {}),
          })),
        };
      const res = await T.saveBlob(
        new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
        (String(c.t || "conversation")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 30) || "conversation") + ".json",
      );
      toast(res === "cancel" ? "Annulé" : "Fichier prêt");
      return;
    }
    const r = await T.makeFile(fmt, st.dlm.c, (cur0() && cur0().t) || "onnaia"),
      res = await T.saveBlob(r.blob, r.name);
    toast(res === "cancel" ? "Annulé" : "Fichier prêt : " + r.name);
  } catch (e) {
    L("export_error", { msg: String((e && e.message) || e).slice(0, 120) });
    toast("Création impossible : " + ((e && e.message) || "erreur"));
  }
}

export function fileThumb(f) {
  if (!f) return "";
  if (f.kind === "video" && f.videoSrc)
    return (
      '<div class="ath athv"><video class="gmedia" controls playsinline preload="metadata" src="' +
      esc(f.videoSrc) +
      '"' +
      (f.thumb ? ' poster="' + esc(f.thumb) + '"' : "") +
      "></video><span>" +
      esc(f.name) +
      "</span></div>"
    );
  if ((f.kind === "image" || f.kind === "video") && (f.thumb || f.full))
    return (
      '<div class="ath"><img class="th" data-lb="' +
      esc(f.full || f.thumb) +
      '" src="' +
      esc(f.thumb || f.full) +
      '" alt="' +
      esc(f.name) +
      '"><span>' +
      esc(f.name) +
      "</span></div>"
    );
  return (
    '<div class="ath"><div class="fi">' +
    ic(
      { image: "image", video: "video", audio: "journalAudio" }[f.kind] ||
        (f.src === "audio" ? "journalAudio" : "document"),
      20,
    ) +
    "</div><span>" +
    esc(f.name) +
    (f.size ? " · " + kb(f.size) : "") +
    "</span></div>"
  );
}

// 3.6.1 : fichier prêt à enregistrer quand on demande une conversion ou un fichier (« convertis en Word », « un fichier Excel »…)
const NOMS_FMT = {
  docx: "Word",
  pdf: "PDF",
  xlsx: "Excel",
  csv: "CSV",
  txt: "Texte",
  md: "Markdown",
  json: "JSON",
  html: "Page web",
  odt: "OpenDocument texte",
  ods: "Tableur OpenDocument",
  pptx: "PowerPoint",
  srt: "Sous-titres",
  xml: "XML",
  rtf: "RTF",
};

function baseFichier(u, c, m) {
  const titre = m && String(m.c || "").match(/^#{1,3}\s+(.{2,60})$/m),
    b =
      u.fichier && u.fichier.src
        ? String(u.fichier.src)
            .replace(/\.[a-z0-9]{1,5}$/i, "")
            .replace(/\s*\(texte lu\)$/, "")
        : titre
          ? titre[1].replace(/[*_`#]/g, "").trim()
          : c.t || "onnaia";
  return (
    b
      .replace(/[\\/:*?"<>|]+/g, "-")
      .trim()
      .slice(0, 60) || "onnaia"
  );
}

export function carteFichier(c, i, m) {
  if (!c || m.r === "user" || m.err || m.cmp || m.img || m.mediaSrc || m.appli || !m.c) return "";
  const u = c.m[i - 1];
  if (!u || u.r !== "user" || !u.fichier) return "";
  const d = u.fichier;
  if (d.inconnu)
    return `<div class="fcarte"><span class="fi" aria-hidden="true">${ic("document", 20)}</span><div class="ft"><b>Fichier .${esc(d.inconnu)} : pas encore possible</b><small>Onnaïa sait créer Word, PDF, Excel, CSV, PowerPoint, OpenDocument, page web, texte, Markdown, JSON, XML, RTF et sous-titres.</small></div><div class="fb"><button type="button" class="b2 act" data-a="fdl" data-f="docx" data-i="${i}">${ic("telecharger", 15)} En Word</button><button type="button" class="b2 act" data-a="fdl" data-f="pdf" data-i="${i}">${ic("telecharger", 15)} En PDF</button></div></div>`;
  const nom = baseFichier(u, c, m) + "." + d.fmt;
  return `<div class="fcarte"><span class="fi" aria-hidden="true">${ic("document", 20)}</span><div class="ft"><b>${esc(nom)}</b><small>${esc(NOMS_FMT[d.fmt] || d.fmt)} · prêt à enregistrer</small></div><div class="fb"><button type="button" class="b2 act pri" data-a="fdl" data-i="${i}">${ic("telecharger", 15)} Télécharger</button>${navigator.share ? `<button type="button" class="b2 act" data-a="fpart" data-i="${i}">${ic("partager", 15)} Partager</button>` : ""}<button type="button" class="b2 act" data-a="fcop" data-i="${i}">${ic("copier", 15)} Copier</button></div></div>`;
}

async function fichierDe(c, i, fmt) {
  const m = c.m[i],
    u = c.m[i - 1],
    T = await needTools();
  const f = fmt || (u.fichier && u.fichier.fmt) || "docx";
  try {
    return await T.makeFile(f, T.nettoyerPourFichier(m.c), c.t || "onnaia", baseFichier(u, c, m));
  } catch (e) {
    const msg = String((e && e.message) || e);
    const pourquoi = /tableau/i.test(msg)
      ? "il n'y a pas de tableau dans la réponse (essaie Excel ou Word)"
      : /JSON/.test(msg)
        ? "la réponse ne contient pas de JSON valide"
        : msg;
    JN.log("fichier_erreur", { fmt: f, msg: msg.slice(0, 120) });
    throw new Error("Impossible de créer ce fichier " + (NOMS_FMT[f] || f) + " : " + pourquoi);
  }
}

export async function actionFichier(a, c, i, fmt) {
  toast("Création du fichier…");
  try {
    const r = await fichierDe(c, i, fmt);
    if (a === "fpart") {
      const file = new File([r.blob], r.name, { type: r.blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: r.name });
          toast("Fichier partagé");
        } catch (e) {
          if (!e || e.name !== "AbortError") throw e;
        }
        return;
      }
    }
    if (plat() === "ios" || a === "fpart") {
      const T = await needTools(),
        res = await T.saveBlob(r.blob, r.name);
      toast(res === "cancel" ? "Annulé" : "Fichier prêt : " + r.name);
    } else {
      const url = URL.createObjectURL(r.blob),
        l = document.createElement("a");
      l.href = url;
      l.download = r.name;
      document.body.appendChild(l);
      l.click();
      setTimeout(() => {
        l.remove();
        URL.revokeObjectURL(url);
      }, 4000);
      toast("Fichier enregistré : " + r.name);
    }
    JN.log("fichier_cree", { fmt: fmt || (c.m[i - 1].fichier || {}).fmt, action: a });
  } catch (e) {
    toast(String((e && e.message) || e).slice(0, 160));
  }
}
