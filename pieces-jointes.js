// pieces-jointes.js — Pièces jointes de la barre d'écriture : joindre, coller, glisser-déposer,
// miniature, lecture du texte d'une image (OCR), carte d'action proposée pour un fichier.
import { ic } from "./icones.js";
import * as MED from "./medias.js";
import * as JN from "./journal.js";
import { render, say } from "./affichage-messages.js";
import { invite, updSb } from "./barre-ecriture.js";
import { DATAEXT } from "./blocs-code.js";
import { needTools } from "./chargeur-outils.js";
import { audioDispo, retoucheDispo } from "./creation-medias.js";
import { send } from "./envoi.js";
import { $, L, definirPf, esc, pf, st, toast } from "./etat.js";
import { racine, reclavier } from "./mise-en-page.js";
import { cur } from "./sauvegarde-conversations.js";
import { demarrerTache, finirTache, vivant, wait } from "./taches.js";
import { transcrireAuto } from "./transcription.js";

async function runOcr() {
  if (!pf || pf.kind !== "image" || st.busy) return;
  st.card = null;
  const tok = demarrerTache(cur(), "Lecture du texte de l'image (sur le téléphone, gratuit)…");
  updSb();
  render();
  let again = false;
  try {
    const T = await needTools();
    const txt = await T.ocrImage(pf.file || pf.img, (p) => wait("Lecture du texte… " + p));
    if (!txt || txt.length < 3) {
      toast("Aucun texte détecté dans l'image");
      return;
    }
    definirPf({
      name: pf.name + " (texte lu)",
      size: txt.length,
      kind: "text",
      text: txt.slice(0, 20000),
      trunc: txt.length > 20000,
      src: "ocr",
    });
    chip();
    again = true;
  } catch (e) {
    L("ocr_error", { msg: String((e && e.message) || e).slice(0, 120) });
    toast("Lecture impossible : " + ((e && e.message) || "erreur"));
  } finally {
    finirTache(tok);
    updSb();
    render();
  }
  if (again && vivant(tok)) await proposeCard();
}

export function mkThumb(d) {
  return new Promise((ok) => {
    try {
      const im = new Image();
      im.onload = () => {
        try {
          const k = Math.min(1, 140 / Math.max(im.naturalWidth, im.naturalHeight)),
            cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.round(im.naturalWidth * k));
          cv.height = Math.max(1, Math.round(im.naturalHeight * k));
          cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height);
          ok(cv.toDataURL("image/jpeg", 0.6));
        } catch {
          ok("");
        }
      };
      im.onerror = () => ok("");
      im.src = d;
    } catch {
      ok("");
    }
  });
}

// ---------- Fichier joint -> carte d'action (sans nom d'IA) ----------
export async function proposeCard() {
  let T;
  try {
    T = await needTools();
  } catch (e) {
    toast("Cette fonction n'a pas pu se charger. Vérifie ta connexion.");
    return;
  }
  const an = T.analyzeDoc(pf);
  let acts = an.actions.filter((x) => x.id !== "retouche" || retoucheDispo());
  const a0 = acts[0];
  st.card = {
    label: an.label,
    actions: acts,
    sel: a0.id,
    open: false,
    size: kb(pf.size),
    vis: pf.kind === "image",
  };
  render();
}

export function cardPick(id) {
  const cd = st.card;
  if (!cd) return;
  if (!cd.actions.find((x) => x.id === id)) return;
  cd.sel = id;
  cd.open = false;
  render();
}

export async function cardOk() {
  const cd = st.card;
  if (!cd) return;
  const a = cd.actions.find((x) => x.id === cd.sel);
  if (a.id === "retouche") {
    st.card = null;
    render();
    const i = $("#in");
    i.placeholder = "Décris la transformation (ex. « style aquarelle »)";
    i.focus();
    return;
  }
  if (a.id === "transcription" && pf && pf.text) {
    const c = cur(),
      t = pf.text,
      n = pf.name;
    definirPf(null);
    chip();
    st.card = null;
    c.m.push({ r: "user", c: "Transcription de « " + n + " »" });
    if (!c.t) c.t = "Transcription · " + n.slice(0, 30);
    say(c, { p: "local", c: t });
    return;
  }
  if (a.local) {
    await runOcr();
    return;
  }
  st.card = null;
  await send(a.prompt);
}

export function cardHtml() {
  const cd = st.card;
  if (!cd || st.busy) return "";
  const a = cd.actions.find((x) => x.id === cd.sel);
  return (
    '<div class="m ai"><div class="bb card">' +
    ic(cd.vis ? "image" : "document", 16, "enligne") +
    " Ce document ressemble à <b>" +
    esc(cd.label) +
    "</b> (" +
    esc(cd.size) +
    ").<br>Je propose : « <b>" +
    esc(a.label) +
    '</b> ».<div class="cbtn"><button data-a="cardok">' +
    (a.local ? "Lancer" : "Envoyer") +
    '</button><button data-a="cardalt">Autre action</button><button data-a="cardno">Annuler</button></div>' +
    (cd.open
      ? '<div class="clist">' +
        cd.actions
          .map((x) => '<button data-a="cardpick" data-id="' + x.id + '">' + esc(x.label) + "</button>")
          .join("") +
        "</div>"
      : "") +
    "</div></div>"
  );
}

// Coller une image ou un fichier, ou le glisser-déposer dans la fenêtre
function joindreFichier(f) {
  try {
    const dt = new DataTransfer();
    dt.items.add(f);
    const inp = $("#attfile");
    inp.files = dt.files;
    inp.dispatchEvent(new Event("change"));
  } catch {
    toast("Utilise le trombone pour joindre ce fichier");
  }
}

const TXT =
    /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|html?|css|js|mjs|ts|tsx|jsx|py|java|c|h|cpp|cs|go|rs|php|rb|sh|sql|log|ya?ml|toml|ini|cfg|conf|env|svg|srt|vtt|tex)$/i,
  IMGEXT = /\.(png|jpe?g|gif|webp|heic|heif|bmp)$/i,
  PDOC = /\.(pdf|docx|xlsx|xls|ods|pptx|odt|odp)$/i;

export const kb = (n) =>
  n < 1024 ? n + " o" : n < 1048576 ? Math.round(n / 1024) + " Ko" : (n / 1048576).toFixed(1) + " Mo";

export function chip() {
  const c = $("#fchip");
  if (!pf) {
    c.style.display = "none";
    {
      const th = $("#fth");
      if (th) th.style.display = "none";
    }
    $("#focr").style.display = "none";
    {
      const fe = $("#fed");
      if (fe) fe.style.display = "none";
    }
    $("#bar").classList.remove("hf");
    $("#v-chat").classList.remove("hf");
    $("#in").placeholder = invite();
  } else {
    c.style.display = "flex";
    {
      const th = $("#fth");
      if (th) {
        if ((pf.kind === "image" || pf.kind === "video") && pf.img) {
          th.src = pf.img;
          th.style.display = "block";
        } else th.style.display = "none";
      }
    }
    $("#focr").style.display = pf.kind === "image" ? "inline-block" : "none";
    {
      const fe = $("#fed");
      if (fe) fe.style.display = pf.kind === "image" ? "inline-block" : "none";
    }
    $("#bar").classList.add("hf");
    $("#v-chat").classList.add("hf");
    $("#fname").innerHTML =
      (pf.kind === "image"
        ? ""
        : ic(
            pf.kind === "video" ? "video" : pf.src === "audio" ? "journalAudio" : "document",
            15,
            "enligne",
          ) + " ") +
      esc(pf.name) +
      " · " +
      kb(pf.size) +
      (pf.trunc ? " · coupé" : "");
    $("#in").placeholder = innerWidth < 400 ? "Ta question…" : "Pose ta question sur ce fichier…";
  }
  updSb();
  try {
    reclavier();
  } catch {}
}

// #146 : pièces jointes multiples. Plusieurs documents / textes se cumulent dans UNE
// seule pièce « texte » (le moteur ne voit toujours qu'un fichier, donc rien ne change
// en aval). Les médias (image, vidéo, audio) restent à une pièce à la fois : le nouveau
// remplace l'ancien, comme avant. On ne fusionne jamais un média, pour ne rien casser.
function poserFichier(np, prev) {
  if (prev && prev.kind === "text" && np.kind === "text") {
    const noms = prev.fichiers ? prev.fichiers.slice() : [prev.name];
    noms.push(np.name);
    const bloc = (nom, txt) => "===== Fichier : " + nom + " =====\n" + txt;
    const texte = (prev.fichiers ? prev.text : bloc(prev.name, prev.text)) + "\n\n" + bloc(np.name, np.text);
    definirPf({
      name: noms.length + " fichiers",
      fichiers: noms,
      size: (prev.size || 0) + (np.size || 0),
      kind: "text",
      text: texte.slice(0, 150000),
      trunc: !!prev.trunc || !!np.trunc || texte.length > 150000,
      src: prev.src || np.src,
      donnee: prev.donnee || null,
    });
    return true;
  }
  definirPf(np);
  return false;
}

export function shrink(f, max = 1024) {
  return new Promise((ok, ko) => {
    const u = URL.createObjectURL(f),
      im = new Image();
    im.onload = () => {
      try {
        const w = im.naturalWidth,
          h = im.naturalHeight;
        if (!w || !h) throw new Error("vide");
        const go = (mx, q) => {
          const k = Math.min(1, mx / Math.max(w, h)),
            cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.round(w * k));
          cv.height = Math.max(1, Math.round(h * k));
          const cx = cv.getContext("2d");
          cx.fillStyle = "#fff";
          cx.fillRect(0, 0, cv.width, cv.height);
          cx.drawImage(im, 0, 0, cv.width, cv.height);
          return cv.toDataURL("image/jpeg", q);
        };
        let d = go(max, 0.75);
        if (d.length > 900000) d = go(Math.min(768, max), 0.6);
        URL.revokeObjectURL(u);
        ok(d);
      } catch (e) {
        URL.revokeObjectURL(u);
        ko(e);
      }
    };
    im.onerror = () => {
      URL.revokeObjectURL(u);
      ko(new Error("image illisible"));
    };
    im.src = u;
  });
}

// Largeur et hauteur d'une image (pour garder ses proportions à la retouche)
export function dimensionsImage(src) {
  return new Promise((ok) => {
    const im = new Image();
    im.onload = () => ok({ largeur: im.naturalWidth, hauteur: im.naturalHeight });
    im.onerror = () => ok({});
    im.src = src;
  });
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherPiecesJointes() {
  $("#in").addEventListener("paste", (e) => {
    const f = [...((e.clipboardData && e.clipboardData.files) || [])][0];
    if (f) {
      e.preventDefault();
      joindreFichier(f);
    }
  });

  addEventListener("dragover", (e) => {
    if ([...((e.dataTransfer && e.dataTransfer.types) || [])].includes("Files")) {
      e.preventDefault();
      racine.classList.add("depot");
    }
  });

  addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) racine.classList.remove("depot");
  });

  addEventListener("drop", (e) => {
    racine.classList.remove("depot");
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) {
      e.preventDefault();
      joindreFichier(f);
    }
  });

  $("#att").onclick = () => $("#attfile").click();

  $("#attfile").onchange = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const prev = pf; // #146 : pièce déjà jointe (pour cumuler les documents)
    try {
      if (f.type.startsWith("image/") || IMGEXT.test(f.name)) {
        const d = await shrink(f);
        definirPf({ name: f.name, size: f.size, kind: "image", img: d, file: f });
      } else if (PDOC.test(f.name) || /pdf|officedocument|opendocument/.test(f.type)) {
        toast("Lecture du document…");
        const T = await needTools();
        const r = await T.readDoc(f, (p) => toast(p));
        if (!r.text || r.text.length < 3) throw new Error("aucun texte");
        poserFichier(
          {
            name: f.name,
            size: f.size,
            kind: "text",
            text: r.text.slice(0, 150000),
            trunc: !!r.trunc || r.text.length > 150000,
            src: r.src,
          },
          prev,
        );
      } else if (
        f.type.startsWith("text/") ||
        TXT.test(f.name) ||
        ["application/json", "application/xml"].includes(f.type)
      ) {
        const raw = await f.slice(0, 200000).text();
        if (raw.includes("\u0000")) throw new Error("binaire");
        poserFichier(
          {
            name: f.name,
            size: f.size,
            kind: "text",
            text: raw.slice(0, 150000),
            trunc: f.size > 200000 || raw.length > 150000,
          },
          prev,
        );
      } else if (f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv|avi|3gp)$/i.test(f.name)) {
        toast("Préparation de la vidéo (sur ton appareil)…");
        let mo = null;
        try {
          mo = await MED.mosaiqueVideo(f);
        } catch (x) {
          JN.log("video_images", {
            ok: false,
            msg: String((x && x.message) || x).slice(0, 100),
            nom: f.name,
            taille: f.size,
          });
          mo = { image: null, duree: null };
        }
        /* 3.5.1 : la vidéo reste jointe (une clé peut la regarder entière) */ let tr = "";
        if (audioDispo() && navigator.onLine) {
          try {
            const t = await transcrireAuto(f, { onProgress: (p) => toast(p) });
            tr = t.texte;
          } catch (x) {
            JN.log("video_son", { msg: String((x && x.message) || x).slice(0, 80) });
          }
        }
        definirPf({
          name: f.name,
          size: f.size,
          kind: "video",
          img: mo.image,
          text: tr,
          duree: mo.duree,
          file: f,
        });
      } else if (
        f.type.startsWith("audio/") ||
        /\.(mp3|m4a|wav|ogg|oga|opus|aac|flac|weba|amr)$/i.test(f.name)
      ) {
        if (!audioDispo()) throw new Error("transcription indisponible pour le moment");
        if (!navigator.onLine) throw new Error("pas de connexion");
        toast("Transcription de l'audio…");
        const t = await transcrireAuto(f, { onProgress: (p) => toast(p) });
        if (!t.texte) throw new Error("aucune parole détectée");
        const d = t.duree
          ? " (" +
            Math.floor(t.duree / 60) +
            " min " +
            String(Math.round(t.duree % 60)).padStart(2, "0") +
            " s)"
          : "";
        definirPf({
          name: f.name,
          size: f.size,
          kind: "text",
          src: "audio",
          text: "Transcription de « " + f.name + " »" + d + " :\n" + t.texte,
          trunc: !!t.tronque,
        });
        JN.log("audio_transcrit", { s: Math.round(t.duree || 0) });
      } else {
        toast("Format non pris en charge");
        return;
      }
      if (DATAEXT.test(f.name) && f.size <= 25e6 && pf.kind === "text") pf.donnee = await f.arrayBuffer();
      st.card = null;
      chip();
      render();
      $("#in").focus();
      toast(
        pf.fichiers
          ? pf.fichiers.length + " fichiers joints" + (pf.trunc ? " · coupé" : "")
          : pf.trunc
            ? "Fichier coupé"
            : "Fichier prêt",
      );
    } catch (x) {
      L("file_error", { name: f.name, msg: String((x && x.message) || x).slice(0, 120) });
      toast("Impossible de lire : " + String((x && x.message) || x).slice(0, 60));
    } finally {
      e.target.value = "";
    }
  };

  $("#fx").onclick = () => {
    definirPf(null);
    st.card = null;
    chip();
    render();
  };

  $("#focr").onclick = () => runOcr();

  {
    const fe = $("#fed");
    if (fe)
      fe.onclick = () => {
        if (!pf || pf.kind !== "image") return;
        MED.ouvrirEditeur(pf.img, {
          onValider: (url) => {
            pf.img = url;
            pf.file = null;
            pf.size = Math.round(url.length * 0.75);
            chip();
            toast("Photo retouchée");
            JN.log("photo_editee", {});
          },
        });
      };
  }
}
