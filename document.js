// ONNAÏA — mode document : un éditeur plein écran pour rédiger un texte long et le retoucher avec l'IA,
// sur tout le texte ou seulement sur la partie sélectionnée. Les documents restent sur l'appareil (localStorage).
import { ic } from "./icones.js";
const CLE = "onnaia_docs", MAX_DOCS = 30;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lireDocs = () => { try { const l = JSON.parse(localStorage.getItem(CLE) || "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
const ecrireDocs = (l) => { try { localStorage.setItem(CLE, JSON.stringify(l.slice(0, MAX_DOCS))); return true; } catch { return false; } };
export const ACTIONS = [
  { k: "ameliorer", t: "Améliorer", c: "Améliore ce texte : plus clair, plus fluide et mieux structuré, sans changer le sens." },
  { k: "corriger", t: "Corriger", c: "Corrige l'orthographe, la grammaire, la ponctuation et la typographie, sans rien changer d'autre." },
  { k: "raccourcir", t: "Raccourcir", c: "Raccourcis ce texte d'environ moitié en gardant l'essentiel." },
  { k: "developper", t: "Développer", c: "Développe ce texte avec plus de détails, d'exemples et d'explications." },
  { k: "formel", t: "Plus formel", c: "Réécris ce texte dans un registre plus formel et professionnel." },
  { k: "simple", t: "Plus simple", c: "Réécris ce texte avec des mots simples et des phrases courtes, compréhensible par tous." },
  { k: "plan", t: "Structurer", c: "Réorganise ce texte avec des titres Markdown, des paragraphes courts et des listes à puces si utile." },
  { k: "anglais", t: "En anglais", c: "Traduis ce texte en anglais, naturellement." },
];
export const titreDe = (t) => { const l = String(t || "").split("\n").map((x) => x.replace(/^#+\s*|[*_`>]/g, "").trim()).find(Boolean); return (l || "Document sans titre").slice(0, 60); };
export const compterMots = (t) => (String(t).match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || []).length;

/**
 * Ouvre l'éditeur.
 * o = { texte, transformer(texte, consigne, { onToken, contexte }) -> Promise<string>, exporter(fmt, texte, titre), md(texte) -> html,
 *       toast(msg), copier(texte) -> Promise<bool>, envoyerAuChat(texte), journal(type, data) }
 */
export function ouvrirDocument(o = {}) {
  document.getElementById("doc")?.remove();
  const docs = lireDocs();
  let doc = o.texte ? { id: "d" + Date.now().toString(36), texte: String(o.texte), d: Date.now() } : (docs[0] || { id: "d" + Date.now().toString(36), texte: "", d: Date.now() });
  const avant = [], apres = []; let occupe = false, apercu = false, minuteur = 0;
  const el = document.createElement("div");
  el.id = "doc"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Mode document");
  el.innerHTML = `<div class="doc-h"><button type="button" data-d="fermer" aria-label="Fermer le document" title="Fermer">${ic("fermer",20)}</button><b class="doc-t"></b><span class="doc-n" aria-live="polite"></span>
<button type="button" data-d="annuler" aria-label="Annuler la dernière modification" title="Annuler">${ic("annuler",19)}</button><button type="button" data-d="retablir" aria-label="Rétablir" title="Rétablir">${ic("retablir",19)}</button>
<button type="button" data-d="apercu" aria-pressed="false" title="Aperçu" aria-label="Aperçu">${ic("oeil",19)}</button><button type="button" data-d="menu" aria-haspopup="true" aria-label="Plus d'actions" title="Plus d'actions">${ic("plus",20)}</button></div>
<div class="doc-menu" hidden><button type="button" data-d="nouveau">${ic("document",17)}<span>Nouveau document</span></button><button type="button" data-d="liste">${ic("liste",17)}<span>Mes documents</span></button><button type="button" data-d="copier">${ic("copier",17)}<span>Copier tout</span></button><button type="button" data-d="chat">${ic("partager",17)}<span>Envoyer dans le chat</span></button>
<button type="button" data-d="exp" data-f="docx">${ic("telecharger",17)}<span>Exporter en Word</span></button><button type="button" data-d="exp" data-f="pdf">${ic("telecharger",17)}<span>Exporter en PDF</span></button><button type="button" data-d="exp" data-f="md">${ic("telecharger",17)}<span>Exporter en Markdown</span></button><button type="button" data-d="exp" data-f="txt">${ic("telecharger",17)}<span>Exporter en texte</span></button><button type="button" data-d="suppr" class="danger">${ic("corbeille",17)}<span>Supprimer ce document</span></button></div>
<div class="doc-corps"><textarea class="doc-zone" spellcheck="true" aria-label="Texte du document" placeholder="Écris ici, colle un texte… ou décris en bas ce qu’Onnaïa doit rédiger."></textarea><div class="doc-apercu" hidden></div></div>
<div class="doc-b"><div class="doc-actions" role="toolbar" aria-label="Retouches rapides">${ACTIONS.map((a) => `<button type="button" data-act="${a.k}">${a.t}</button>`).join("")}</div>
<div class="doc-cible" aria-live="polite"></div><form class="doc-f"><input class="doc-i" type="text" autocomplete="off" aria-label="Demande à Onnaïa" placeholder="Que doit faire Onnaïa ? (ex. : rends-le plus court)"><button type="submit" class="doc-go" aria-label="Appliquer"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"></path><path d="M22 2 15 22l-4-9-9-4 20-7z"></path></svg></button></form></div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s), zone = $(".doc-zone"), ap = $(".doc-apercu");
  zone.value = doc.texte;
  const majInfos = () => {
    $(".doc-t").textContent = titreDe(zone.value);
    $(".doc-n").textContent = compterMots(zone.value) + " mots";
    $('[data-d="annuler"]').disabled = !avant.length || occupe; $('[data-d="retablir"]').disabled = !apres.length || occupe;
    const s = zone.selectionEnd - zone.selectionStart;
    $(".doc-cible").textContent = occupe ? "" : s > 0 ? "La retouche s'appliquera à la sélection (" + compterMots(zone.value.slice(zone.selectionStart, zone.selectionEnd)) + " mots)" : (zone.value.trim() ? "La retouche s'appliquera à tout le texte (sélectionne un passage pour cibler)" : "");
  };
  const enregistrer = () => { doc.texte = zone.value; doc.d = Date.now(); const l = lireDocs().filter((x) => x.id !== doc.id); if (doc.texte.trim()) l.unshift(doc); ecrireDocs(l); };
  const programmer = () => { clearTimeout(minuteur); minuteur = setTimeout(enregistrer, 600); };
  const changer = (v) => { avant.push(zone.value); if (avant.length > 50) avant.shift(); apres.length = 0; zone.value = v; enregistrer(); majInfos(); if (apercu) peindreApercu(); };
  const peindreApercu = () => { ap.innerHTML = o.md ? o.md(zone.value) : esc(zone.value).replace(/\n/g, "<br>"); };
  const bloquer = (b) => { occupe = b; el.classList.toggle("occupe", b); for (const x of el.querySelectorAll(".doc-b button, .doc-i")) x.disabled = b; zone.readOnly = b; majInfos(); };
  async function appliquer(consigne) {
    if (occupe || !o.transformer) return;
    const tout = zone.value, s0 = zone.selectionStart, s1 = zone.selectionEnd, sel = s1 > s0;
    const vide = !tout.trim();
    const cible = sel ? tout.slice(s0, s1) : tout;
    bloquer(true); $(".doc-cible").textContent = "Onnaïa " + (vide ? "rédige" : "retouche") + "…";
    let recu = "";
    try {
      const res = await o.transformer(vide ? "(document vide : rédige-le entièrement)" : cible, vide ? "Rédige : " + consigne : consigne, {
        contexte: sel ? tout : "",
        onToken: (t) => { recu += t; $(".doc-cible").textContent = "Onnaïa écrit… " + compterMots(recu) + " mots"; },
      });
      const out = String(res || "").trim();
      if (!out) throw new Error("réponse vide");
      bloquer(false);
      changer(sel ? tout.slice(0, s0) + out + tout.slice(s1) : out);
      if (sel) { zone.focus(); zone.setSelectionRange(s0, s0 + out.length); }
      majInfos();
      o.toast && o.toast(sel ? "Passage modifié — ↶ pour annuler" : "Document mis à jour — ↶ pour annuler");
      o.journal && o.journal("document_retouche", { sel, n: compterMots(out) });
    } catch (e) {
      bloquer(false);
      o.toast && o.toast("Retouche impossible : " + String(e && e.message || e).slice(0, 80));
    }
  }
  function fermer() { clearTimeout(minuteur); enregistrer(); el.remove(); document.removeEventListener("keydown", clavier, true); o.onFermer && o.onFermer(); }
  function liste() {
    const l = lireDocs();
    const m = $(".doc-menu"); m.hidden = false;
    m.innerHTML = "<b class=\"doc-lt\">Mes documents</b>" + (l.length ? l.map((x) => `<button type="button" data-d="ouvrir" data-id="${esc(x.id)}">${esc(titreDe(x.texte))}<small>${new Date(x.d).toLocaleDateString("fr-FR")} · ${compterMots(x.texte)} mots</small></button>`).join("") : "<p>Aucun document enregistré.</p>") + '<button type="button" data-d="menuferme">Fermer</button>';
  }
  function clavier(e) {
    if (e.key === "Escape") { if (!$(".doc-menu").hidden) { $(".doc-menu").hidden = true; } else fermer(); e.stopPropagation(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && document.activeElement !== zone) { e.preventDefault(); $('[data-d="annuler"]').click(); }
  }
  document.addEventListener("keydown", clavier, true);
  zone.addEventListener("input", () => { apres.length = 0; majInfos(); programmer(); });
  for (const ev of ["select", "keyup", "mouseup", "touchend"]) zone.addEventListener(ev, majInfos);
  document.addEventListener("selectionchange", () => { if (document.activeElement === zone) majInfos(); });
  $(".doc-f").addEventListener("submit", (e) => { e.preventDefault(); const i = $(".doc-i"), v = i.value.trim(); if (!v) return; i.value = ""; appliquer(v); });
  el.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-act]");
    if (a) { const x = ACTIONS.find((y) => y.k === a.dataset.act); if (x && zone.value.trim()) appliquer(x.c); else o.toast && o.toast("Écris ou colle d'abord un texte"); return; }
    const b = e.target.closest("[data-d]"); if (!b) return;
    const k = b.dataset.d, menu = $(".doc-menu");
    if (k !== "menu" && k !== "liste") menu.hidden = true;
    if (k === "fermer") fermer();
    else if (k === "menu") { if (menu.hidden) { menu.innerHTML = el._menu; menu.hidden = false; } else menu.hidden = true; }
    else if (k === "menuferme") menu.hidden = true;
    else if (k === "annuler" && avant.length) { apres.push(zone.value); zone.value = avant.pop(); enregistrer(); majInfos(); if (apercu) peindreApercu(); }
    else if (k === "retablir" && apres.length) { avant.push(zone.value); zone.value = apres.pop(); enregistrer(); majInfos(); if (apercu) peindreApercu(); }
    else if (k === "apercu") { apercu = !apercu; b.setAttribute("aria-pressed", String(apercu)); ap.hidden = !apercu; zone.hidden = apercu; if (apercu) peindreApercu(); }
    else if (k === "nouveau") { enregistrer(); doc = { id: "d" + Date.now().toString(36), texte: "", d: Date.now() }; avant.length = apres.length = 0; zone.value = ""; majInfos(); zone.focus(); }
    else if (k === "liste") liste();
    else if (k === "ouvrir") { enregistrer(); const x = lireDocs().find((y) => y.id === b.dataset.id); if (x) { doc = x; avant.length = apres.length = 0; zone.value = x.texte; majInfos(); if (apercu) peindreApercu(); } }
    else if (k === "copier") { const ok = o.copier ? await o.copier(zone.value) : false; o.toast && o.toast(ok ? "Document copié" : "Copie impossible"); }
    else if (k === "chat") { const t = zone.value.trim(); if (!t) return; fermer(); o.envoyerAuChat && o.envoyerAuChat(t); }
    else if (k === "exp") { if (!zone.value.trim()) { o.toast && o.toast("Le document est vide"); return; } o.exporter && o.exporter(b.dataset.f, zone.value, titreDe(zone.value)); }
    else if (k === "suppr") { if (!confirm("Supprimer définitivement ce document ?")) return; ecrireDocs(lireDocs().filter((x) => x.id !== doc.id)); doc = { id: "d" + Date.now().toString(36), texte: "", d: Date.now() }; avant.length = apres.length = 0; zone.value = ""; majInfos(); o.toast && o.toast("Document supprimé"); }
  });
  el._menu = $(".doc-menu").innerHTML;
  majInfos();
  setTimeout(() => (zone.value ? zone : $(".doc-i")).focus(), 30);
  return { fermer, element: el };
}
