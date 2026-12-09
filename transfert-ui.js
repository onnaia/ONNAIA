// transfert-ui.js — Transfert vers un autre appareil (fichier chiffré + code) : envoi, réception,
// import.
import * as TR from "./transfert.js";
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import * as IMG from "./stockage.js";
import { render } from "./affichage-messages.js";
import { assistantsPerso } from "./assistants-ui.js";
import { FR } from "./consentement.js";
import { L, S, V, esc, st, toast } from "./etat.js";
import { rhist } from "./historique.js";
import { majModes } from "./modes.js";
import { nx } from "./moteur-ia.js";
import { routines } from "./notifications.js";
import { projets } from "./projets.js";
import { qrCode } from "./qr.js";
import { idsImages, persistable, rehydrater, save } from "./sauvegarde-conversations.js";

// ---------- TRANSFERT vers un autre appareil : fichier chiffré + code (QR), sans compte ni serveur ----------
const b64 = async (blob) => {
  const u = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return btoa(s);
};

const deb64 = (b, type) => {
  const s = atob(b),
    u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new Blob([u], { type });
};

export function transfertEnvoyer() {
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Transférer vers un autre appareil</h2><p class="note">Onnaïa prépare un <b>fichier chiffré</b> avec tes conversations (images comprises), projets, assistants et leurs documents, routines, souvenirs et consignes. Tes clés d\'IA personnelles ne sont pas copiées.</p><ol class="tr-etapes"><li>Envoie le fichier à ton autre appareil (AirDrop, mail, WhatsApp, clé USB…).</li><li>Sur l\'autre appareil, scanne le QR code (ou tape le code), puis choisis le fichier.</li></ol><p class="note">Sans le code, le fichier est illisible : ne les envoie pas ensemble.</p><div class="frrow"><button class="b2 pri" data-a="trprep">Préparer le transfert</button><button class="b2" data-a="frclose">Annuler</button></div></div>';
}

export async function transfertPreparer() {
  const z = FR.querySelector(".frrow");
  if (z) z.innerHTML = '<p class="note">Préparation et chiffrement…</p>';
  try {
    const ids = new Set(st.convs.flatMap(idsImages)),
      imgs = [];
    for (const x of await IMG.toutLire())
      if (ids.has(x.id)) imgs.push({ id: x.id, type: x.blob.type || "image/jpeg", b64: await b64(x.blob) });
    const donnees = {
      app: "ONNAÏA",
      type: "transfert",
      v: 1,
      version: V,
      date: new Date().toISOString(),
      convs: st.convs.map(persistable),
      projets: projets(),
      assistants: assistantsPerso(),
      routines: routines(),
      memoires: nx.memoires || [],
      instructions: String(S.g("instructions", "") || ""),
      saved: st.saved || [],
      images: imgs,
    };
    const code = TR.genererCode(),
      oct = await TR.emballer(donnees, code),
      nom = "onnaia-transfert-" + new Date().toISOString().slice(0, 10) + ".onnaia",
      fichier = new File([oct], nom, { type: "application/octet-stream" });
    let qr = "";
    try {
      qr = await qrCode(location.origin + location.pathname + "#transfert=" + code);
    } catch {}
    FR._fichier = fichier;
    JN.log("transfert", {
      sens: "envoi",
      convs: st.convs.length,
      images: imgs.length,
      ko: Math.round(oct.length / 1024),
    });
    FR.innerHTML =
      '<div class="frb"><h2>Transfert prêt</h2><p class="note">1. Envoie le fichier <b>' +
      esc(nom) +
      "</b> (" +
      Math.max(1, Math.round(oct.length / 1024)) +
      ' Ko) à ton autre appareil.</p><div class="frrow"><button class="b2 pri" data-a="trfichier">' +
      ic("partager", 16) +
      " Envoyer le fichier</button></div>" +
      "<p class=\"note\">2. Sur l'autre appareil, scanne ce QR code avec l'appareil photo, ou ouvre Onnaïa → Réglages → Confidentialité et données → « Recevoir » et tape le code :</p>" +
      (qr ? '<img class="tr-qr" src="' + qr + '" alt="QR code du transfert">' : "") +
      '<p class="tr-code" aria-label="Code de transfert">' +
      esc(code) +
      '</p><p class="note">Ce code n\'est affiché qu\'ici : il n\'est enregistré nulle part.</p><div class="frrow"><button class="b2" data-a="frclose">Terminé</button></div></div>';
  } catch (e) {
    L("transfert_erreur", { msg: String((e && e.message) || e).slice(0, 120) });
    FR.innerHTML =
      '<div class="frb"><h2>Transfert impossible</h2><p class="note">Le fichier n\'a pas pu être préparé sur cet appareil (navigateur trop ancien ou mémoire pleine).</p><div class="frrow"><button class="b2" data-a="frclose">Fermer</button></div></div>';
  }
}

export async function transfertDonnerFichier() {
  const f = FR._fichier;
  if (!f) return;
  try {
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: "Transfert ONNAÏA" });
      return;
    }
  } catch (e) {
    if (e && e.name === "AbortError") return;
  }
  const u = URL.createObjectURL(f),
    x = document.createElement("a");
  x.href = u;
  x.download = f.name;
  document.body.appendChild(x);
  x.click();
  setTimeout(() => {
    x.remove();
    URL.revokeObjectURL(u);
  }, 4000);
  toast("Fichier enregistré : envoie-le à ton autre appareil");
}

export function transfertRecevoir(code) {
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Recevoir depuis un autre appareil</h2><p class="note">Choisis le fichier <b>onnaia-transfert-….onnaia</b> reçu, et tape le code affiché sur l\'autre appareil. Rien de ce qui est déjà ici n\'est effacé : les conversations s\'ajoutent, sans doublon.</p>' +
    '<label class="b2 as-docadd">' +
    ic("trombone", 16) +
    ' <span id="tr-nom">Choisir le fichier</span><input type="file" id="tr-f" accept=".onnaia,application/octet-stream" hidden></label>' +
    '<input id="tr-code" class="tr-saisie" placeholder="Code (ex. K7QM-2XPA-RT9C)" aria-label="Code de transfert" autocomplete="off" autocapitalize="characters" spellcheck="false" value="' +
    esc(code || "") +
    '">' +
    '<p class="note" id="tr-msg" role="status"></p><div class="frrow"><button class="b2 pri" data-a="trimport">Importer</button><button class="b2" data-a="frclose">Annuler</button></div></div>';
}

export async function transfertImporter() {
  const f = FR._recuFichier,
    msg = (t) => {
      const e = document.getElementById("tr-msg");
      if (e) e.textContent = t;
    },
    code = TR.normaliserCode((document.getElementById("tr-code") || {}).value);
  if (!f) return msg("Choisis d'abord le fichier reçu.");
  if (!code) return msg("Le code doit avoir 12 caractères, comme sur l'autre appareil.");
  msg("Déchiffrement…");
  let d;
  try {
    d = await TR.deballer(new Uint8Array(await f.arrayBuffer()), code);
  } catch (e) {
    JN.log("transfert", { sens: "reception", ok: false, err: e.message });
    return msg(
      e.message === "code"
        ? "Code incorrect (ou fichier abîmé). Vérifie le code affiché sur l'autre appareil."
        : "Ce fichier n'est pas un transfert Onnaïa.",
    );
  }
  let imgs = 0;
  for (const x of (d.images || []).slice(0, 500)) {
    try {
      if (/^image\//.test(x.type || "") && (await IMG.garder(deb64(x.b64, x.type), x.id))) imgs++;
    } catch {}
  }
  const f2 = TR.fusionner(
      {
        convs: st.convs,
        projets: projets(),
        assistants: assistantsPerso(),
        routines: routines(),
        memoires: nx.memoires || [],
        instructions: String(S.g("instructions", "") || ""),
        saved: st.saved || [],
      },
      d,
    ),
    r = f2.resultat;
  st.convs = r.convs;
  S.s("projets", r.projets);
  S.s("assistants", r.assistants);
  S.s("routines", r.routines);
  nx.memoires = r.memoires;
  S.s("memoires", r.memoires);
  if (r.instructions) S.s("instructions", r.instructions);
  st.saved = r.saved;
  S.s("saved", r.saved);
  save();
  for (const c of st.convs)
    try {
      await rehydrater(c);
    } catch {}
  const a = f2.ajouts,
    n = [
      [a.conversations, "conversation"],
      [a.projets, "projet"],
      [a.assistants, "assistant"],
      [a.routines, "routine"],
      [a.souvenirs, "souvenir"],
    ]
      .filter((x) => x[0])
      .map((x) => x[0] + " " + x[1] + (x[0] > 1 ? "s" : ""));
  JN.log("transfert", { sens: "reception", ok: true, ...a, images: imgs });
  FR._recuFichier = null;
  FR.innerHTML =
    '<div class="frb"><h2>Transfert terminé</h2><p class="note">' +
    (n.length
      ? "Ajouté : " + esc(n.join(", ")) + "."
      : "Tout était déjà sur cet appareil : rien à ajouter.") +
    (st.convs.length >= 50 ? " Onnaïa garde au plus 50 conversations (les épinglées en priorité)." : "") +
    '</p><div class="frrow"><button class="b2 pri" data-a="frclose">Parfait</button></div></div>';
  rhist();
  render();
  majModes();
}

export function lireLienTransfert() {
  const m = location.hash.match(/[#&]transfert=([A-Za-z0-9-]{12,20})/);
  if (!m) return;
  try {
    history.replaceState(null, "", location.pathname + location.search);
  } catch {}
  if (!S.g("fr_ok", false)) {
    st.transfertRecu = m[1];
    return;
  }
  transfertRecevoir(TR.normaliserCode(m[1]) || "");
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherTransfertUi() {
  addEventListener("hashchange", lireLienTransfert);
}
