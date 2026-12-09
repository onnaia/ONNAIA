// actions-message.js — Boutons sous une réponse : avis 👍/👎, agenda, cases à cocher, réessayer,
// redemander à une autre IA.
import * as JN from "./journal.js";
import * as ACT from "./actions.js";
import { ic } from "./icones.js";
import { fluxRecevoir, render, say } from "./affichage-messages.js";
import { affinerDocs, preparerAssistant } from "./assistants-ui.js";
import { needTools } from "./chargeur-outils.js";
import { send } from "./envoi.js";
import { L, S, esc, st, toast } from "./etat.js";
import { plat } from "./installation.js";
import { LASTVIA, actifs, definirLASTVIA, entrees, nx, syncRate } from "./moteur-ia.js";
import { projetDe } from "./projets.js";
import { cur0, paires, save } from "./sauvegarde-conversations.js";
import { demarrerTache, finirTache, vivant } from "./taches.js";

// Vote 👍/👎 sur une réponse : appris par le routeur pour l'IA qui l'a écrite et le type de demande (annule l'ancien vote).
export function avisIA(m, bon, mauvais) {
  const id = m && (m.ia || m.via);
  if (!id || id === "cache" || m.p === "local") return;
  const f = m.fn || "general",
    A = nx.annuaire;
  if (m.good) A.noterAvis(id, f, -1, 0);
  if (m.bad) A.noterAvis(id, f, 0, -1);
  if (bon) A.noterAvis(id, f, 1, 0);
  if (mauvais) A.noterAvis(id, f, 0, 1);
  JN.log("avis_ia", { id, f, bon, mauvais });
}

export function boutonsAction(m, i) {
  const a = m.action;
  if (!a) return "";
  const L = (href, t, ico, pri, nouv) =>
      '<a class="b2 act' +
      (pri ? " pri" : "") +
      '" href="' +
      esc(href) +
      '"' +
      (nouv ? ' target="_blank" rel="noopener"' : "") +
      ">" +
      ic(ico, 16) +
      " " +
      t +
      "</a>",
    B = (k, t, ico, pri) =>
      '<button type="button" class="b2 act' +
      (pri ? " pri" : "") +
      '" data-a="' +
      k +
      '" data-i="' +
      i +
      '">' +
      ic(ico, 16) +
      " " +
      t +
      "</button>";
  if (a.type === "mail")
    return (
      '<div class="actions-nx">' +
      L(ACT.lienMail(a), "Ouvrir dans ma messagerie", "partager", 1) +
      B("cp", "Copier", "copier") +
      "</div><div class=\"act-note\">Rien n'est envoyé sans toi : le mail s'ouvre dans ta messagerie, tu le relis et tu l'envoies.</div>"
    );
  if (a.type === "sms")
    return (
      '<div class="actions-nx">' +
      L(
        ACT.lienSms({ numero: a.numero, texte: a.texte, ios: plat() === "ios" }),
        "Ouvrir dans mes SMS",
        "partager",
        1,
      ) +
      B("cp", "Copier", "copier") +
      '</div><div class="act-note">Rien n\'est envoyé sans toi : choisis le contact dans tes SMS, puis envoie.</div>'
    );
  if (a.type === "appel")
    return '<div class="actions-nx">' + L(ACT.lienAppel(a.numero), "Appeler", "ecouter", 1) + "</div>";
  if (a.type === "itineraire") {
    const l = ACT.liensItineraire(a.destination, a.mode);
    return (
      '<div class="actions-nx">' +
      (plat() === "ios"
        ? L(l.plans, "Plans", "carte", 1, 1) + L(l.google, "Google Maps", "carte", 0, 1)
        : L(l.google, "Google Maps", "carte", 1, 1) + L(l.plans, "Plans", "carte", 0, 1)) +
      L(l.waze, "Waze", "carte", 0, 1) +
      "</div>"
    );
  }
  if (a.type === "agenda") {
    const ev = ACT.normaliserEvenement(a);
    if (!ev) return "";
    return (
      '<div class="actions-nx">' +
      B("ics", "Ajouter à mon agenda", "calendrier", 1) +
      L(ACT.lienGoogleAgenda(ev), "Google Agenda", "calendrier", 0, 1) +
      '</div><div class="act-note">L\'événement est créé sur ton appareil : ton agenda te demande de confirmer.</div>'
    );
  }
  return "";
}

export async function ajouterAgenda(m) {
  const ev = ACT.normaliserEvenement(m.action);
  if (!ev) {
    toast("Événement illisible");
    return;
  }
  const blob = new Blob([ACT.creerIcs(ev)], { type: "text/calendar;charset=utf-8" });
  try {
    const T = await needTools();
    const res = await T.saveBlob(
      blob,
      (ev.titre
        .replace(/[^\w\u00C0-\u017F -]/g, "")
        .trim()
        .slice(0, 40) || "evenement") + ".ics",
    );
    toast(res === "cancel" ? "Annulé" : "Ouvre le fichier pour l'ajouter à ton agenda");
  } catch {
    const u = URL.createObjectURL(blob);
    location.href = u;
  }
  JN.log("action", { type: "agenda_ajout" });
}

// ---------- Cases à cocher des listes (« - [ ] … ») : cochées d'un geste, gardées dans la conversation ----------
export function basculerCoche(txt, n) {
  const parts = String(txt).split(/(```[\s\S]*?```)/);
  let k = 0,
    fait = false;
  for (let j = 0; j < parts.length && !fait; j += 2)
    parts[j] = parts[j].replace(/^([ \t]*[-*+][ \t]+\[)( |x|X)(\])/gm, (x, a, v, b) => {
      if (fait || k++ !== n) return x;
      fait = true;
      return a + (v === " " ? "x" : " ") + b;
    });
  return parts.join("");
}

// « Redemander à une autre IA » : on écarte l'IA qui vient de répondre, puis on repose la question.
export async function reask(i) {
  if (st.busy) return;
  const c = cur0(),
    m = c && c.m[i];
  if (!m || !m.via) return;
  let q = i - 1;
  while (q >= 0 && c.m[q].r !== "user") q--;
  if (q < 0) return;
  nx.instructionsPerso = String(S.g("instructions", "") || "");
  {
    const p = projetDe(cur0());
    nx.projet = p ? { nom: p.nom, notes: p.notes || "" } : null;
  }
  const prev = m.via,
    question = preparerAssistant(c.m[q].c);
  await affinerDocs(question);
  const tok = demarrerTache(c, "Onnaïa cherche une autre réponse…");
  render();
  JN.log("redemander", { ecarte: prev, question });
  const off = entrees().filter((e) => e.id === prev);
  off.forEach((e) => nx.desactiverTransport(e.id));
  try {
    try {
      nx.cache && nx.cache.clear && nx.cache.clear();
    } catch {}
    if (!actifs().length) {
      (vivant(tok) ? say : () => {})(c, {
        p: "local",
        err: 1,
        c: "Aucune autre IA n'est disponible pour le moment.",
      });
      return;
    }
    definirLASTVIA(null);
    st.flux = "";
    const r = await nx.recevoirAutonome({
      texte: question,
      fichier: null,
      enLigne: navigator.onLine,
      onToken: fluxRecevoir(tok),
      sansCache: true,
    });
    st.flux = "";
    syncRate();
    JN.log("resultat_corps", { chemin: r.chemin, redemande: true, texte: r.texte });
    const err = !!r.bloque || /panne|quota|hors-ligne|refuse|invalide|nez-|fermee|vide/.test(r.chemin || "");
    (vivant(tok) ? say : () => {})(c, {
      p: "onnaia",
      c: r.texte,
      err: err ? 1 : 0,
      ...(!err && LASTVIA && LASTVIA !== prev ? { via: LASTVIA } : {}),
    });
  } catch (e) {
    L("reask_error", { msg: String((e && e.message) || e).slice(0, 200) });
    (vivant(tok) ? say : () => {})(c, {
      p: "local",
      err: 1,
      c: "Un problème inattendu m'a empêché de répondre. Réessaie dans un instant.",
    });
  } finally {
    off.forEach((e) => nx.activerTransport(e.id));
    finirTache(tok);
    render();
  }
}

// ---------- Réessayer une question qui a échoué (bouton, ou tout seul quand la connexion revient) ----------
export function reessayer(c, i) {
  const u = c && c.m[i - 1];
  if (!u || u.r !== "user" || u.file) return;
  c.m.splice(i - 1);
  nx.chargerConversation(paires(c));
  save();
  render();
  send(u.c);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherActionsMessage() {
  addEventListener("online", () => {
    setTimeout(() => {
      const c = cur0(),
        i = c ? c.m.length - 1 : -1,
        m = i > 0 ? c.m[i] : null;
      if (m && m.r === "ai" && m.err && m.reseau && !st.busy && navigator.onLine) {
        toast("Connexion revenue : je réessaie ta question");
        JN.log("reessai_auto", {});
        reessayer(c, i);
      }
    }, 1200);
  });
}
