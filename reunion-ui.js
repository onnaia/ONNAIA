// reunion-ui.js — Mode réunion (3.8.0) : l'écran plein écran et le déroulé.
// 1) Enregistrer en direct (texte affiché pendant la réunion) ou importer un fichier audio/vidéo.
// 2) Terminer : la transcription complète est montrée ; « Retranscrire tout » refait tout à partir des morceaux gardés.
// 3) Compte rendu : résumé, points abordés, décisions, tâches (qui / quoi / quand), questions en suspens.
//    Il arrive dans une nouvelle conversation (mode Réunion) et dans « Mes créations », avec la transcription.
import { ic } from "./icones.js";
import * as JN from "./journal.js";
import * as R from "./reunion.js";
import * as A from "./reunion-audio.js";
import * as CR from "./creations.js";
import { $, esc, st, toast } from "./etat.js";
import { nx, syncRate } from "./moteur-ia.js";
import { transcrireAuto } from "./transcription.js";
import { newChat } from "./historique.js";
import { cur, save } from "./sauvegarde-conversations.js";
import { render, say } from "./affichage-messages.js";
import { needTools } from "./chargeur-outils.js";

const ESSAIS = [5000, 15000, 30000, 60000]; // nouvel essai d'un morceau après une erreur (réseau, IA occupée)

export function ouvrirReunion() {
  if ($("#reunion")) return;
  const id = "r" + Date.now().toString(36);
  const etat = {
    phase: "pret", // pret → enreg → fin → compte
    rec: null,
    textes: new Map(), // n° de morceau → texte
    file: [], // morceaux à transcrire { n, blob, essai }
    enCours: false,
    echecs: 0,
    complet: null, // enregistrement complet (Blob)
    duree: 0,
    debut: null,
    minuteur: 0,
    importe: false,
  };
  const el = document.createElement("div");
  el.id = "reunion";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", "Mode réunion");
  el.innerHTML =
    '<div class="doc-h"><button type="button" data-r="fermer" aria-label="Fermer le mode réunion" title="Fermer">' +
    ic("fermer", 20) +
    '</button><b class="doc-t">Réunion</b><span class="reu-chrono" aria-live="off">00:00</span></div>' +
    '<div class="reu-corps"><div class="reu-info">' +
    ic("aide", 16) +
    "<p><b>Préviens les participants</b> que la réunion est enregistrée. Garde Onnaïa ouverte pendant la réunion (l'écran reste allumé). Les intervenants ne sont pas reconnus automatiquement.</p></div>" +
    '<div class="reu-etat" aria-live="polite"></div>' +
    '<div class="reu-texte" tabindex="0" aria-label="Transcription"><p class="reu-vide">Le texte de la réunion apparaîtra ici pendant l\'enregistrement.</p></div></div>' +
    '<div class="doc-b reu-b"><div class="reu-niveau" aria-hidden="true"><i></i></div><div class="reu-actions"></div>' +
    '<input type="file" class="reu-fichier" accept="audio/*,video/*" hidden></div>';
  document.body.appendChild(el);
  const q = (s) => el.querySelector(s);

  const texteComplet = () => {
    let t = "";
    for (const n of [...etat.textes.keys()].sort((a, b) => a - b)) t = R.recoller(t, etat.textes.get(n));
    return t;
  };
  const peindreTexte = () => {
    const t = texteComplet(),
      z = q(".reu-texte"),
      enBas = z.scrollHeight - z.scrollTop - z.clientHeight < 60;
    z.innerHTML = t ? "<p>" + esc(t) + "</p>" : '<p class="reu-vide">Le texte de la réunion apparaîtra ici pendant l\'enregistrement.</p>';
    if (enBas) z.scrollTop = z.scrollHeight;
  };
  const dire = (m) => (q(".reu-etat").textContent = m || "");
  const B = (k, icone, t, prim) =>
    '<button type="button" class="' + (prim ? "reu-prim" : "") + '" data-r="' + k + '">' + ic(icone, 17) + "<span>" + esc(t) + "</span></button>";
  const peindreActions = () => {
    const a = q(".reu-actions");
    if (etat.phase === "pret")
      a.innerHTML = B("enreg", "micro", "Enregistrer", true) + B("importer", "trombone", "Importer un fichier");
    else if (etat.phase === "enreg")
      a.innerHTML =
        (etat.rec && etat.rec.enPause() ? B("reprendre", "lecture", "Reprendre") : B("pause", "pause", "Pause")) +
        B("terminer", "ok", "Terminer", true);
    else if (etat.phase === "fin")
      a.innerHTML =
        B("compte", "document", "Faire le compte rendu", true) +
        (etat.importe ? "" : B("tout", "regenerer", "Retranscrire tout")) +
        (etat.complet ? B("audio", "telecharger", "Enregistrement") : "");
    else a.innerHTML = "";
    q(".reu-niveau").hidden = etat.phase !== "enreg";
  };
  const tic = () => {
    const s = etat.rec ? etat.rec.duree() : etat.duree;
    q(".reu-chrono").textContent = R.chrono(s);
  };

  // ---------- Transcription des morceaux, un par un, avec nouveaux essais ----------
  const indice = () => texteComplet().split(/\s+/).slice(-25).join(" ");
  async function traiter() {
    if (etat.enCours) return;
    etat.enCours = true;
    while (etat.file.length) {
      if (!navigator.onLine) {
        dire("Pas de connexion : les morceaux attendent sur l'appareil et partiront au retour du réseau.");
        await new Promise((ok) => addEventListener("online", ok, { once: true }));
      }
      const m = etat.file[0];
      try {
        const r = await transcrireAuto(m.blob, { langue: "fr", indice: indice() });
        etat.textes.set(m.n, String((r && r.texte) || "").trim());
        etat.file.shift();
        peindreTexte();
        majEtat();
      } catch (e) {
        etat.echecs++;
        const att = ESSAIS[Math.min(m.essai, ESSAIS.length - 1)];
        m.essai++;
        JN.log("reunion_morceau_echec", { n: m.n, essai: m.essai, msg: String((e && e.message) || e).slice(0, 160) });
        dire("Transcription en attente (nouvel essai dans " + Math.round(att / 1000) + " s)…");
        await new Promise((ok) => setTimeout(ok, att));
      }
    }
    etat.enCours = false;
    majEtat();
  }
  const majEtat = () => {
    if (etat.phase === "enreg")
      dire(
        etat.rec && etat.rec.enPause()
          ? "En pause."
          : "Enregistrement en cours" + (etat.file.length > 1 ? " · " + etat.file.length + " morceaux à transcrire" : "") + ".",
      );
    else if (etat.phase === "fin")
      dire(
        etat.file.length
          ? "Transcription des derniers morceaux… (" + etat.file.length + ")"
          : texteComplet()
            ? "Transcription terminée · " + R.dureeLisible(etat.duree) + " · " + texteComplet().split(/\s+/).length + " mots."
            : "Rien n'a été entendu. Vérifie le micro et recommence.",
      );
  };
  const nouveauMorceau = ({ n, blob }) => {
    A.garderMorceau(id, n, blob);
    etat.file.push({ n, blob, essai: 0 });
    majEtat();
    traiter();
  };

  // ---------- Actions ----------
  async function enregistrer() {
    try {
      await A.effacerAutres(null); // une seule réunion gardée sur l'appareil à la fois
      etat.rec = await A.demarrer({
        onMorceau: nouveauMorceau,
        onNiveau: (v) => {
          const i = q(".reu-niveau i");
          if (i) i.style.transform = "scaleX(" + Math.max(0.04, v).toFixed(2) + ")";
        },
      });
    } catch (e) {
      JN.log("reunion_micro_refuse", { msg: String((e && e.message) || e).slice(0, 160) });
      dire("Micro inaccessible : autorise le micro pour Onnaïa dans les réglages du téléphone, ou importe un fichier.");
      return;
    }
    etat.phase = "enreg";
    etat.debut = new Date();
    etat.minuteur = setInterval(tic, 500);
    JN.log("reunion", { debut: true });
    peindreActions();
    majEtat();
  }
  async function terminer() {
    if (!etat.rec) return;
    dire("Fin de l'enregistrement…");
    etat.duree = etat.rec.duree();
    etat.complet = await etat.rec.arreter();
    etat.rec = null;
    clearInterval(etat.minuteur);
    tic();
    etat.phase = "fin";
    JN.log("reunion", { fin: true, duree: Math.round(etat.duree), morceaux: etat.textes.size + etat.file.length });
    peindreActions();
    majEtat();
  }
  async function importer(f) {
    if (!f) return;
    etat.phase = "import";
    etat.importe = true;
    etat.debut = new Date(f.lastModified || Date.now());
    peindreActions();
    dire("Lecture du fichier…");
    try {
      const r = await transcrireAuto(f, { langue: "fr", onProgress: (t) => dire(t) });
      etat.textes.set(1, String((r && r.texte) || "").trim());
      etat.duree = (r && r.duree) || 0;
      if (r && r.tronque) toast("Fichier très long : seules les 30 premières minutes ont été transcrites");
      JN.log("reunion", { importe: true, duree: Math.round(etat.duree) });
    } catch (e) {
      JN.log("reunion_import_echec", { msg: String((e && e.message) || e).slice(0, 160) });
      etat.phase = "pret";
      peindreActions();
      dire("Transcription impossible : " + ((e && e.message) || "erreur") + ".");
      return;
    }
    etat.phase = "fin";
    tic();
    peindreTexte();
    peindreActions();
    majEtat();
  }
  async function retranscrireTout() {
    const l = await A.morceaux(id);
    if (!l.length) return toast("Aucun morceau gardé sur l'appareil");
    etat.textes.clear();
    peindreTexte();
    etat.file.push(...l.map((x) => ({ n: x.n, blob: x.blob, essai: 0 })));
    JN.log("reunion_retranscrire", { morceaux: l.length });
    majEtat();
    traiter();
  }
  async function compteRendu() {
    if (etat.file.length) return toast("Attends la fin de la transcription");
    const texte = texteComplet();
    if (!texte) return toast("Il n'y a rien à résumer");
    etat.phase = "compte";
    peindreActions();
    const date = (etat.debut || new Date()).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }),
      duree = etat.duree ? R.dureeLisible(etat.duree) : "";
    // 3.9.3 : tout le compte rendu (même en plusieurs parties) est UNE demande pour le relais, au coût réglé dans /admin
    const avant = st.tacheRelais,
      num = "reunion-" + Date.now().toString(36);
    st.tacheRelais = num;
    st.genres[num] = "reunion";
    try {
      const parties = R.decouper(texte);
      let matiere = texte,
        notes = false;
      if (parties.length > 1) {
        const l = [];
        for (let i = 0; i < parties.length; i++) {
          dire("Lecture de la réunion · partie " + (i + 1) + "/" + parties.length + "…");
          const r = await nx.recevoirAutonome({ texte: R.consigneNotes(parties[i], i + 1, parties.length), enLigne: true, sansCache: true });
          if (!r || r.bloque || r.panne || !r.texte) throw new Error("IA indisponible");
          l.push("### Partie " + (i + 1) + "\n" + r.texte);
        }
        matiere = l.join("\n\n");
        notes = true;
      }
      dire("Rédaction du compte rendu…");
      const r = await nx.recevoirAutonome({ texte: R.consigneCompteRendu(matiere, { date, duree, notes }), enLigne: true, sansCache: true });
      syncRate();
      if (!r || r.bloque || r.panne || !r.texte) throw new Error("IA indisponible");
      livrer(r.texte, texte, date, duree);
    } catch (e) {
      JN.log("reunion_compte_rendu_echec", { msg: String((e && e.message) || e).slice(0, 160) });
      etat.phase = "fin";
      peindreActions();
      dire("Le compte rendu n'a pas pu être rédigé (IA indisponible pour le moment). Ta transcription est gardée : réessaie dans un instant.");
    } finally {
      delete st.genres[num];
      if (st.tacheRelais === num) st.tacheRelais = avant;
    }
  }
  // Nouvelle conversation (mode Réunion) + « Mes créations » : le compte rendu et la transcription complète
  function livrer(md, transcription, date, duree) {
    const titre = R.titreCompteRendu(md);
    fermer(true);
    newChat();
    const c = cur();
    c.mode = "reunion";
    c.t = "Réunion — " + titre;
    c.m.push({ r: "user", c: "Compte rendu de la réunion du " + date + (duree ? " (" + duree + ")" : "") });
    say(c, { p: "onnaia", c: md, reunion: { duree: Math.round(etat.duree), mots: transcription.split(/\s+/).length } });
    const i = c.m.length - 1,
      meta = { conv: c.id, msg: i, skill: "Compte rendu de réunion" };
    const tr = CR.ajouter({ type: "document", contenu: "# Transcription — " + titre + "\n\n" + transcription, titre: "Transcription — " + titre, ...meta });
    const x = CR.ajouter({ type: "document", contenu: md, titre: "Compte rendu — " + titre, ...meta });
    if (x) c.m[i].creation = x.id;
    if (tr) c.m[i].transcription = tr.id;
    save();
    render(); // 3.9.0 : la carte du compte rendu apparaît dans la réponse (plus de panneau ouvert tout seul)
    JN.log("reunion", { compte_rendu: true, mots: c.m[i].reunion.mots });
  }

  function fermer(sansQuestion) {
    if (!sansQuestion && (etat.phase === "enreg" || etat.phase === "compte") && !confirm("Arrêter la réunion en cours ?")) return false;
    if (!sansQuestion && etat.phase === "fin" && texteComplet() && !confirm("Fermer sans faire le compte rendu ? La transcription sera perdue.")) return false;
    try {
      etat.rec && etat.rec.annuler();
    } catch {}
    clearInterval(etat.minuteur);
    etat.file.length = 0;
    el.remove();
    return true;
  }

  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-r]");
    if (!b) return;
    const k = b.dataset.r;
    if (k === "fermer") fermer(false);
    else if (k === "enreg") enregistrer();
    else if (k === "importer") q(".reu-fichier").click();
    else if (k === "pause" || k === "reprendre") {
      k === "pause" ? etat.rec.pause() : etat.rec.reprendre();
      peindreActions();
      majEtat();
    } else if (k === "terminer") terminer();
    else if (k === "tout") retranscrireTout();
    else if (k === "compte") compteRendu();
    else if (k === "audio" && etat.complet) {
      try {
        const T = await needTools(),
          ext = /mp4/.test(etat.complet.type) ? ".m4a" : ".webm";
        const res = await T.saveBlob(etat.complet, "reunion-" + new Date().toISOString().slice(0, 10) + ext);
        if (res !== "cancel") toast("Enregistrement prêt");
      } catch {
        toast("Téléchargement impossible");
      }
    }
  });
  q(".reu-fichier").addEventListener("change", (e) => importer(e.target.files && e.target.files[0]));
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fermer(false);
  });
  peindreActions();
  q('[data-r="enreg"]').focus();
}
