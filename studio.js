// ONNAÏA — Studio de création (3.6) : un atelier, pas un formulaire.
// Au centre, la « page vierge » montre toujours ce qui compte : l'image ou la vidéo de départ, la création en cours, le résultat.
// Autour : les onglets Image · Vidéo · Musique en haut, les actions sur le résultat, les créations en vignettes, et la barre de
// commande en bas (joindre, décrire, créer). Les réglages s'ouvrent dans un panneau (colonne fixe sur grand écran).
// Rien n'est imposé : « Auto » = choix du fournisseur. Les créations tournent en arrière-plan et restent sur l'appareil.
import { ic } from "./icones.js";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TYPES = { image: "Image", video: "Vidéo", musique: "Musique" };
const ICONE = { image: "image", video: "video", musique: "journalAudio" };
const NOTES = { video: "Création vidéo : opération gourmande en quotas et crédits de ta clé.", musique: "Création musicale : opération gourmande en quotas et crédits de ta clé." };
const SEND = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2 11 13"></path><path d="M22 2 15 22l-4-9-9-4 20-7z"></path></svg>';
let X = null;               // contexte donné par l'appli
const travaux = new Map();  // créations en cours (survivent à la fermeture du studio)
const SRC = new Map();      // adresses des fichiers déjà lus (évite de les relire)
let etat = { type: "image", prompt: "", R: {}, ia: "auto", ref: null, refUrl: null, refMime: "", vue: null, panneau: false };

/** Réglages du panneau -> objet de réglages (seulement ceux qui sont choisis). Exporté pour les tests. */
export function lireReglages(v) {
  const R = {}, n = (x) => (x === "" || x == null || isNaN(+x) ? null : +x);
  if (n(v.duree) != null) R.duree = n(v.duree);
  if (v.format) R.format = v.format;
  if (v.niveau === "rapide" || v.niveau === "qualite") R.niveau = v.niveau; // 3.8.0 : créations d’Onnaïa (musique)
  if (v.son === "non") R.son = false; // 3.9.1 : vidéo d’Onnaïa sans bande son (activée par défaut)
  if (n(v.qualite) != null) R.qualite = n(v.qualite);
  if (n(v.fps) != null) R.fps = n(v.fps);
  if (n(v.fidelite) != null) R.fidelite = n(v.fidelite);
  if (n(v.etapes) != null) R.etapes = n(v.etapes);
  if (v.eviter && String(v.eviter).trim()) R.eviter = String(v.eviter).trim().slice(0, 500);
  if (n(v.graine) != null) R.graine = Math.round(n(v.graine));
  return R;
}
const hist = () => { try { return X.S.g("studio", []) || []; } catch { return []; } };
const garderHist = (l) => { try { X.S.s("studio", l); } catch {} }; // 3.9.0 : plus de limite silencieuse ; espace plein → l'utilisateur est prévenu
const ratio = (f) => ({ "16:9": "16 / 9", "9:16": "9 / 16", "1:1": "1 / 1", "4:3": "4 / 3", "3:4": "3 / 4" }[f] || null);
const formatDefaut = (t) => (t === "video" ? "16:9" : "1:1");

function css() {
  if (document.getElementById("studio-css")) return;
  const s = document.createElement("style"); s.id = "studio-css";
  s.textContent = `html.kb #studio{top:var(--vvt,0px);bottom:auto;height:var(--vvh,100%)}html.kb #studio .st-cmd{padding-bottom:8px}html.kb #studio .st-film{display:none}
#studio{position:fixed;inset:0;z-index:1050;background:var(--fond);color:var(--tx);display:flex;flex-direction:column;padding:calc(var(--sat,0px) + 10px) calc(12px + var(--sar,0px)) 0 calc(12px + var(--sal,0px));box-sizing:border-box}
#studio *{box-sizing:border-box}
#studio .st-top{display:flex;align-items:center;gap:10px;max-width:1180px;width:100%;margin:0 auto 10px}
#studio .st-ic{width:44px;height:44px;flex-shrink:0;border-radius:50%;background:linear-gradient(135deg,rgba(var(--bc),.16),rgba(200,107,255,.16));border:1px solid rgba(var(--bc),.18);color:var(--brand);box-shadow:0 8px 24px rgba(60,30,140,.14);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;touch-action:manipulation}
#studio .st-ic[aria-pressed="true"]{background:linear-gradient(135deg,rgba(var(--bc),.32),rgba(200,107,255,.32))}
#studio .st-ic.petit{width:38px;height:38px;box-shadow:none}
#studio .st-tabs{flex:1;display:flex;justify-content:center;gap:4px;padding:4px;border-radius:999px;background:var(--card);border:1px solid var(--line);max-width:420px;margin:0 auto}
#studio .st-tabs button{flex:1;padding:9px 8px;border:0;border-radius:999px;background:none;color:var(--ink2);font:inherit;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}
#studio .st-tabs button[aria-selected="true"]{background:rgba(var(--bc),.14);color:var(--tx);font-weight:600}#studio .st-tabs button[aria-selected="true"] svg{color:var(--brand)}
#studio .st-main{flex:1;min-height:0;display:flex;gap:16px;max-width:1180px;width:100%;margin:0 auto}
#studio .st-zone{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px;min-height:0}
#studio .st-scene{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;border-radius:22px;background:var(--glass1);border:1px solid var(--line);padding:14px;position:relative;overflow:hidden}
#studio .st-cadre{position:relative;max-width:100%;max-height:100%;width:100%;display:flex;align-items:center;justify-content:center;border-radius:16px}
#studio .st-cadre.vide{border:2px dashed rgba(var(--bc),.28);background:rgba(var(--bc),.04);height:auto;max-height:100%}
#studio .st-cadre img,#studio .st-cadre video{max-width:100%;max-height:100%;border-radius:14px;display:block;object-fit:contain;background:#0001}
#studio .st-invite{display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;color:var(--dm);font-size:14px;padding:18px;max-width:320px}
#studio .st-invite .mi{width:52px;height:52px;border-radius:16px;display:flex;align-items:center;justify-content:center;color:var(--brand);background:rgba(var(--bc),.10)}
#studio .st-voile{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:rgba(20,14,50,.38);color:#fff;border-radius:14px;font-size:14px;text-align:center;padding:12px}
#studio .st-voile .tourne{width:26px;height:26px;border-width:3px;border-color:rgba(255,255,255,.35);border-top-color:#fff}
#studio .st-son{width:min(100%,460px);display:flex;flex-direction:column;align-items:center;gap:14px;padding:22px;border-radius:18px;background:var(--card);border:1px solid var(--line)}
#studio .st-onde{display:flex;align-items:center;gap:3px;height:56px}
#studio .st-onde i{display:block;width:4px;border-radius:2px;background:linear-gradient(180deg,var(--brand),var(--brand2));opacity:.8}
#studio .st-son audio{width:100%}
#studio .st-details{max-width:560px;margin:0 auto;padding:10px 14px;border:1px solid var(--line);border-radius:14px;background:var(--card);font-size:13px}#studio .st-details dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0}#studio .st-details dt{color:var(--dm)}#studio .st-details dd{margin:0;overflow-wrap:anywhere}#studio .st-actions button[aria-pressed="true"]{border-color:var(--brand2);color:var(--brand2)}
#studio .st-info{font-size:13px;color:var(--dm);text-align:center;min-height:18px;padding:0 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#studio .st-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
#studio .st-actions button,#studio .st-actions a{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--tx);font:inherit;font-size:13px;text-decoration:none;cursor:pointer}
#studio .st-film{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scroll-snap-type:x proximity;-webkit-overflow-scrolling:touch;min-height:64px}
#studio .st-film:empty{display:none}
#studio .st-vig{flex:0 0 auto;width:60px;height:60px;border-radius:14px;border:2px solid transparent;background:var(--card);overflow:hidden;position:relative;padding:0;cursor:pointer;scroll-snap-align:start;display:flex;align-items:center;justify-content:center;color:var(--brand)}
#studio .st-vig[aria-current="true"]{border-color:var(--brand)}
#studio .st-vig img,#studio .st-vig video{width:100%;height:100%;object-fit:cover;display:block}
#studio .st-vig .tourne{width:20px;height:20px}
#studio .st-vig.err{color:var(--er)}
#studio .st-panel{width:330px;flex-shrink:0;overflow-y:auto;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:14px 16px 16px}
#studio .st-panel h2{margin:2px 0 8px;font-size:15px}
#studio .st-pan-h{display:flex;align-items:center;justify-content:space-between;gap:10px}
#studio .st-pan-h h2{margin:2px 0 8px}
#studio label{display:block;font-size:12px;color:var(--ink2);margin:10px 0 4px}
#studio select,#studio input[type=number],#studio input[type=text]{width:100%;padding:9px 11px;border-radius:12px;border:1px solid var(--line);background:var(--soft);color:var(--tx)!important;-webkit-text-fill-color:var(--tx);opacity:1;font:inherit;font-size:16px}#studio select option{color:var(--tx);background:var(--card)}
#studio .st-g{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}
#studio details{margin-top:12px;border-top:1px solid var(--line);padding-top:4px}
#studio summary{cursor:pointer;padding:8px 0;font-weight:600;font-size:14px;color:var(--ink2)}
#studio .st-aide{font-size:12px;color:var(--dm);margin:10px 0 0;line-height:1.45}
#studio .st-cmd{max-width:820px;width:100%;margin:10px auto 0;padding-bottom:calc(10px + var(--sab,0px))}
#studio .st-ref{display:flex;align-items:center;gap:8px;margin:0 0 6px 4px;font-size:12px;color:var(--ink2)}
#studio .st-ref img,#studio .st-ref video{width:38px;height:38px;border-radius:10px;object-fit:cover}
#studio .st-ref button{border:0;background:var(--soft);color:var(--ink2);width:26px;height:26px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}
#studio .st-row{display:flex;align-items:flex-end;gap:8px;padding:6px;border-radius:26px;background:var(--card);border:1px solid var(--line);box-shadow:0 10px 30px rgba(20,10,60,.10)}
#studio .st-row textarea{flex:1;min-width:0;border:0;background:none;color:var(--tx);font:inherit;font-size:16px;resize:none;max-height:140px;padding:10px 4px;line-height:1.35;outline:none}
#studio .st-row .st-ic{width:40px;height:40px;box-shadow:none}
#studio .st-row .st-ic:disabled{opacity:.45;cursor:default}
#studio .st-note{font-size:12px;color:var(--dm);text-align:center;margin:6px 0 0}
@media (max-width:899px){#studio .st-panel{position:absolute;left:12px;right:12px;bottom:calc(84px + var(--sab,0px));max-height:62vh;z-index:5;box-shadow:0 18px 50px rgba(20,10,60,.28);display:none}
#studio .st-panel.ouvert{display:block;animation:stUp .16s ease-out}#studio .st-scene{padding:10px}}
@media (min-width:900px){#studio .st-bt-reg{display:none}}
@keyframes stUp{from{transform:translateY(8px)}to{transform:none}}`;
  document.head.appendChild(s);
}

// ---- Panneau des réglages (identique pour mobile et grand écran) ----
function panneauHtml() {
  const t = etat.type, R = etat.R || {}, sel = (nom, opts, v) => '<select id="st-' + nom + '">' + opts.map(([val, lib]) => '<option value="' + esc(val) + '"' + (String(v ?? "") === String(val) ? " selected" : "") + ">" + esc(lib) + "</option>").join("") + "</select>";
  const nb = (nom, v, min, max, pas, ph) => '<input id="st-' + nom + '" type="number" inputmode="decimal" min="' + min + '" max="' + max + '" step="' + pas + '" placeholder="' + esc(ph) + '" value="' + esc(v ?? "") + '">';
  const l = X.candidats(t, true), formats = [["", "Auto"], ["16:9", "Horizontal 16:9"], ["9:16", "Vertical 9:16"], ["1:1", "Carré 1:1"], ["4:3", "4:3"], ["3:4", "3:4"]];
  const ia = '<option value="auto">Automatique</option>' + l.map((x, i) => '<option value="' + i + '"' + (String(etat.ia) === String(i) ? " selected" : "") + ">" + esc(x.p.nom + " · " + x.m) + "</option>").join("");
  const pro = !X || !X.expert || X.expert(); // 3.9.0 : mode simple = choix automatiques, réglages techniques cachés
  return `<div class="st-pan-h"><h2>Réglages</h2><button type="button" class="st-ic petit" data-st="pan-x" aria-label="Fermer les réglages" title="Fermer">${ic("fermer", 16)}</button></div>${pro ? `<label for="st-ia">IA</label><select id="st-ia">${ia}</select>${t === "image" ? '<p class="st-aide">Automatique : la meilleure de tes IA, puis l\'IA gratuite d’Onnaïa en secours.</p>' : ""}` : ""}
<div class="st-g">${t !== "image" ? `<div><label for="st-duree">Durée</label>${sel("duree", [["", "Auto"], ...(t === "video" ? [5, 10, 15, 20, 30, 45, 60] : [10, 15, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600]).map((s) => [s, s >= 60 ? Math.floor(s / 60) + " min" + (s % 60 ? " " + (s % 60) + " s" : "") : s + " s"])], R.duree)}</div>` : ""}
${t === "musique" && pro ? `<div><label for="st-niveau">Niveau (Onnaïa)</label>${sel("niveau", [["", "Automatique"], ["rapide", "Rapide"], ["qualite", "Qualité"]], R.niveau)}</div>` : ""}
${t !== "musique" ? `<div><label for="st-format">Format</label>${sel("format", formats, R.format)}</div>` : ""}
${t === "video" && pro ? `<div><label for="st-qualite">Qualité</label>${sel("qualite", [["", "Auto"], [480, "480p"], [720, "720p"], [1080, "1080p"]], R.qualite)}</div>` : ""}</div>
${pro ? `<details${R.fps || R.fidelite || R.etapes || R.eviter || R.graine != null || R.son === false ? " open" : ""}><summary>Réglages avancés</summary><div class="st-g">
${t === "video" ? `<div><label for="st-son">Son (Onnaïa)</label>${sel("son", [["", "Activé"], ["non", "Désactivé"]], R.son === false ? "non" : "")}</div><div><label for="st-fps">Images par seconde</label>${nb("fps", R.fps, 1, 60, 1, "Auto")}</div>` : ""}
${t !== "musique" ? `<div><label for="st-fidelite">Fidélité au texte</label>${nb("fidelite", R.fidelite, 1, 20, 0.5, "Auto")}</div><div><label for="st-etapes">Étapes de calcul</label>${nb("etapes", R.etapes, 1, 100, 1, "Auto")}</div>` : ""}
<div><label for="st-graine">Graine</label>${nb("graine", R.graine, 0, 4294967295, 1, "Au hasard")}</div></div>
<label for="st-eviter">À éviter</label><input id="st-eviter" type="text" maxlength="500" placeholder="Ex. : texte, flou, mains déformées" value="${esc(R.eviter || "")}">
<p class="st-aide">Chaque IA n'accepte pas tous les réglages : ceux qu'elle ne connaît pas sont ignorés. La graine permet de refaire une création à l'identique.</p></details>` : '<p class="st-aide">Onnaïa choisit toute seule l\'IA et les meilleurs réglages. Le mode expert (Paramètres → Apparence) donne accès à tous les réglages.</p>'}`;
}
function lirePanneau(el) {
  const v = (id) => { const x = el.querySelector("#st-" + id); return x ? x.value : ""; };
  if (el.querySelector(".st-g")) { etat.ia = v("ia") || "auto"; etat.R = lireReglages({ duree: v("duree"), format: v("format"), niveau: v("niveau"), son: v("son"), qualite: v("qualite"), fps: v("fps"), fidelite: v("fidelite"), etapes: v("etapes"), eviter: v("eviter"), graine: v("graine") }); }
  const p = el.querySelector("#st-prompt"); if (p) etat.prompt = p.value.trim();
}

// ---- La page vierge ----
async function srcDe(h) { if (!h) return null; if (SRC.has(h.id)) return SRC.get(h.id); const u = h.mediaId ? await X.IMG.lire(h.mediaId) : null; if (u) SRC.set(h.id, u); return u; }
function mediaHtml(src, mime, alt) {
  if (/^audio/.test(mime || "")) return '<div class="st-son"><div class="st-onde" aria-hidden="true">' + Array.from({ length: 32 }, (_, i) => '<i style="height:' + (14 + Math.round(Math.abs(Math.sin(i * 1.7) * 30 + Math.cos(i * .7) * 12))) + 'px"></i>').join("") + '</div><audio controls preload="metadata" src="' + esc(src) + '"></audio></div>';
  if (/^video/.test(mime || "")) return '<video controls playsinline preload="metadata" src="' + esc(src) + '"></video>';
  return '<img alt="' + esc(alt || "Création") + '" src="' + esc(src) + '">';
}
// « Pollinations · black-forest-labs/flux.1-kontext-pro » -> « Pollinations · FLUX.1 Kontext Pro » (court) ; complet dans « Détails »
const viaComplet = (v) => String(v || "").replace(/\s*\(ta clé\)/, "");
const viaCourt = (v) => viaComplet(v).split(" · ").map((x, i) => i ? x.split("/").pop().replace(/^@cf\//, "").replace(/[-_]/g, " ").replace(/\bflux\b/i, "FLUX").replace(/\b([a-z])([a-z]+)\b/g, (m, a, b) => (/^(de|of|v\d)$/.test(m) ? m : a.toUpperCase() + b)) : x).join(" · ").slice(0, 60);
async function rendreScene(el) {
  const sc = el.querySelector(".st-scene"), info = el.querySelector(".st-info"), act = el.querySelector(".st-actions"); if (!sc) return;
  const h = etat.vue && hist().find((x) => x.id === etat.vue), tr = h && travaux.get(h.id);
  const fmt = (h && h.R && h.R.format) || etat.R.format || formatDefaut(etat.type);
  act.innerHTML = ""; info.textContent = ""; { const d = el.querySelector(".st-details"); if (d) { d.hidden = true; d.innerHTML = ""; } }
  // création en cours
  if (tr) {
    const fond = etat.refUrl && h && h.avecRef ? mediaHtml(etat.refUrl, etat.refMime) : "";
    sc.innerHTML = '<div class="st-cadre' + (fond ? "" : " vide") + '"' + (!fond && ratio(fmt) && h.type !== "musique" ? ' style="aspect-ratio:' + ratio(fmt) + ';max-width:min(100%,' + (fmt === "9:16" || fmt === "3:4" ? "360px" : "640px") + ')"' : "") + ">" + fond + '<div class="st-voile" role="status"><span class="tourne" aria-hidden="true"></span><span>' + esc(tr.etat || "Création en cours…") + "</span></div></div>";
    info.textContent = h.prompt; return;
  }
  // résultat (ou échec)
  if (h) {
    const src = await srcDe(h);
    if (h.err) sc.innerHTML = '<div class="st-cadre vide" style="aspect-ratio:' + (ratio(fmt) || "1 / 1") + ';max-width:min(100%,420px)"><div class="st-invite"><span class="mi" aria-hidden="true">' + ic("aide", 24) + "</span><span>" + esc(h.err) + "</span></div></div>";
    else if (!src) sc.innerHTML = '<div class="st-cadre vide" style="max-width:420px;aspect-ratio:1 / 1"><div class="st-invite">Ce fichier n\'est plus disponible sur cet appareil.</div></div>';
    else sc.innerHTML = '<div class="st-cadre">' + mediaHtml(src, h.mime, h.prompt) + "</div>";
    // 3.6.2 : on voit d'abord QUI a fait la création (la description complète est dans « Détails »)
    const quoi = h.avecRef ? (h.type === "video" ? "Animée" : "Retouchée") : "Créée";
    info.textContent = h.err ? h.prompt : quoi + (h.via ? " avec " + viaCourt(h.via) : "") + (h.ms ? " · " + Math.max(1, Math.round(h.ms / 1000)) + " s" : "");
    const nomF = "onnaia-" + h.type + (h.type === "video" ? ".mp4" : h.type === "musique" ? ".mp3" : ".png");
    act.innerHTML = (src && !h.err ? '<a download="' + nomF + '" href="' + esc(src) + '">' + ic("telecharger", 15) + "Télécharger</a>" : "")
      + (!h.importe ? '<button type="button" data-st="refaire">' + ic("regenerer", 15) + "Refaire</button>" : "")
      + (src && !h.err ? '<button type="button" data-st="envoyer">' + ic("partager", 15) + "Envoyer dans le chat</button>" : "")
      + (src && !h.err && h.type === "image" ? '<button type="button" data-st="animer">' + ic("video", 15) + "Animer</button><button type=\"button\" data-st=\"retoucher\">" + ic("crayon", 15) + "Retoucher</button>" : "")
      + (src && !h.err && h.type === "video" ? '<button type="button" data-st="continuer">' + ic("video", 15) + "Continuer cette vidéo</button>" : "")
      + (src && !h.err ? '<button type="button" data-st="avis-bon" aria-label="Bonne création" aria-pressed="' + (h.avis === 1) + '" title="Bonne création">' + ic("jaime", 15) + '</button><button type="button" data-st="avis-mauvais" aria-label="Création ratée" aria-pressed="' + (h.avis === -1) + '" title="Création ratée">' + ic("jaimepas", 15) + "</button>" : "")
      + '<button type="button" data-st="details" aria-expanded="' + !!etat.details + '" title="Détails de la création">' + ic("liste", 15) + "Détails</button>"
      + '<button type="button" data-st="suppr" aria-label="Supprimer cette création">' + ic("corbeille", 15) + "</button>";
    const det = el.querySelector(".st-details");
    if (det) { det.hidden = !etat.details; det.innerHTML = etat.details ? '<dl><dt>Demande</dt><dd>' + esc(h.prompt || "—") + "</dd><dt>" + (h.avecRef ? (h.type === "video" ? "Animation" : "Retouche") : "Création") + "</dt><dd>" + esc(h.via ? viaComplet(h.via) : "—") + "</dd>" + (h.reg ? "<dt>Réglages</dt><dd>" + esc(h.reg) + "</dd>" : "") + (h.ms ? "<dt>Durée</dt><dd>" + Math.max(1, Math.round(h.ms / 1000)) + " s</dd>" : "") + "<dt>Date</dt><dd>" + esc(new Date(h.t).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })) + "</dd></dl>" : ""; }
    return;
  }
  // page vierge : image / vidéo de départ, ou invitation dans le format choisi
  if (etat.refUrl) { sc.innerHTML = '<div class="st-cadre">' + mediaHtml(etat.refUrl, etat.refMime) + "</div>"; info.textContent = etat.type === "video" ? "Image de départ : elle sera animée." : "Image de départ : décris la retouche voulue."; return; }
  const r = etat.type !== "musique" && ratio(fmt);
  sc.innerHTML = '<div class="st-cadre vide"' + (r ? ' style="aspect-ratio:' + r + ';max-width:min(100%,' + (fmt === "9:16" || fmt === "3:4" ? "360px" : "640px") + ')"' : ' style="max-width:420px;min-height:220px"') + '><div class="st-invite"><span class="mi" aria-hidden="true">' + ic(ICONE[etat.type], 26) + "</span><span>" + (etat.type === "image" ? "Décris l'image à créer, ou joins une photo à retoucher." : etat.type === "video" ? "Décris la vidéo à créer, joins une photo à animer, ou importe une vidéo à continuer." : "Décris la musique à créer : style, ambiance, instruments.") + "</span></div></div>";
}
async function rendreFilm(el) {
  const z = el.querySelector(".st-film"); if (!z) return;
  const l = hist();
  const vig = await Promise.all(l.map(async (h) => {
    const tr = travaux.get(h.id), src = !tr && !h.err ? await srcDe(h) : null, cur = h.id === etat.vue ? ' aria-current="true"' : "";
    const inner = tr ? '<span class="tourne" aria-hidden="true"></span>' : h.err ? ic("aide", 20) : src && /^image/.test(h.mime || "image") ? '<img alt="" src="' + esc(src) + '">' : src && /^video/.test(h.mime || "") ? '<video muted playsinline preload="metadata" src="' + esc(src) + '#t=0.1"></video>' : ic(ICONE[h.type] || "image", 20);
    return '<button type="button" class="st-vig' + (h.err ? " err" : "") + '" data-vig="' + esc(h.id) + '"' + cur + ' aria-label="' + esc(TYPES[h.type] + " : " + h.prompt) + '">' + inner + "</button>";
  }));
  z.innerHTML = vig.join("");
}
function rendreTout(el) {
  el.querySelectorAll(".st-tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.t === etat.type)));
  el.querySelector(".st-panel").innerHTML = panneauHtml();
  el.querySelector(".st-panel").classList.toggle("ouvert", !!etat.panneau);
  { const b = el.querySelector(".st-bt-reg"); if (b) b.setAttribute("aria-pressed", String(!!etat.panneau)); }
  const p = el.querySelector("#st-prompt"); if (p && p.value !== etat.prompt) { p.value = etat.prompt; ajuster(p); }
  p.placeholder = etat.type === "image" ? "Décris l'image à créer…" : etat.type === "video" ? "Décris la vidéo à créer…" : "Décris la musique à créer…";
  const ref = el.querySelector(".st-ref");
  ref.hidden = !etat.refUrl; ref.innerHTML = etat.refUrl ? (/^video/.test(etat.refMime) ? '<video muted playsinline src="' + esc(etat.refUrl) + '"></video>' : '<img alt="" src="' + esc(etat.refUrl) + '">') + "<span>" + (etat.type === "video" ? "Photo à animer" : "Image de départ") + '</span><button type="button" data-st="ref-x" aria-label="Retirer l\'image de départ">' + ic("fermer", 14) + "</button>" : "";
  el.querySelector(".st-joindre").hidden = etat.type === "musique";
  const n = el.querySelector(".st-note"), ri = !X.candidats(etat.type, true).length && etat.type !== "image" ? ((X.raison && X.raison(etat.type)) || ("Aucune de tes clés ne sait créer de " + (etat.type === "video" ? "vidéo" : "musique") + " : ajoute-en une dans Réglages, Connexions IA.")) : "";
  n.textContent = ri ? String(ri).replace(/\*\*/g, "") : NOTES[etat.type] || ""; n.hidden = !n.textContent;
  el.querySelector(".st-go").disabled = !!ri;
  rendreScene(el); rendreFilm(el);
}
const ajuster = (t) => { t.style.height = "auto"; t.style.height = Math.min(140, t.scrollHeight) + "px"; };

// ---- Création ----
async function creer(el) {
  lirePanneau(el);
  if (!etat.prompt) { X.toast("Décris d'abord ce que tu veux créer"); el.querySelector("#st-prompt")?.focus(); return; }
  const type = etat.type, R = { ...etat.R }, prompt = etat.prompt, ref = type !== "musique" ? etat.ref : null;
  // 3.7.2 : description complète de l'image de départ (« Retoucher ») ou de l'image affichée quand la demande est une courte
  // modification (« plus réaliste », « ajoute un chapeau ») : elle est fusionnée avec la demande, le sujet n'est jamais perdu.
  const descDe = (h0) => (h0 ? ((h0.base ? h0.base + " ; " : "") + (h0.prompt || "")).slice(-700) : "");
  const hRef = ref && etat.refDe ? hist().find((y) => y.id === etat.refDe) : null,
    hVue = !ref && type === "image" && etat.vue ? hist().find((y) => y.id === etat.vue && y.type === "image" && !y.err) : null,
    base = type === "image" ? (hRef ? descDe(hRef) : hVue && X.estModifImage && X.estModifImage(prompt) ? descDe(hVue) : "") : "";
  let cands = X.candidats(type, true);
  if (etat.ia !== "auto") { const c = cands[+etat.ia]; cands = c ? [c] : []; }
  if (!cands.length && type !== "image") { X.toast("Aucune IA disponible pour ça"); return; }
  const id = "st" + Date.now().toString(36), h = { id, type, prompt, R, reg: X.texteReglages(R), t: Date.now(), avecRef: !!ref, ...(base ? { base } : {}) };
  // 3.6.2 : la barre d'écriture se vide après l'envoi (la description reste dans la création : « Refaire », « Détails »)
  etat.prompt = ""; { const p = el.querySelector("#st-prompt"); if (p) { p.value = ""; ajuster(p); } }
  garderHist([h, ...hist()]); travaux.set(id, { etat: "Création en cours…" }); etat.vue = id; etat.panneau = false; rendreTout(el);
  X.journal("studio", { etape: "debut", sorte: type, ia: etat.ia === "auto" ? "auto" : cands[0] && cands[0].m, reglages: h.reg || undefined, depart: !!ref });
  const t0 = Date.now(), maj = (pc) => { const tr = travaux.get(id); if (!tr) return; tr.etat = "Création en cours…" + (pc != null ? " " + Math.round(pc) + " %" : "") + " · " + Math.round((Date.now() - t0) / 1000) + " s"; const v = document.querySelector("#studio .st-voile span:last-child"); if (v && etat.vue === id) v.textContent = tr.etat; };
  const minuteur = setInterval(() => maj(null), 1000);
  try {
    let blob = null, via = "";
    if (type === "image" && ref) { const r = await X.retoucher({ prompt, image: ref, base }); blob = r.blob; via = r.via; }
    else {
      try { const r = await X.creerMedia({ type, prompt: base ? base + " ; " + prompt : prompt, cands, R, image: type === "video" ? ref : null, surProgres: maj }); blob = r.blob; via = r.via + " · " + r.modele; }
      catch (e) { if (type !== "image" || etat.ia !== "auto") throw e; }
      if (!blob && type === "image") { const g = await X.imageGratuite(prompt, R, { base }); blob = g.blob; via = g.via; }
    }
    if (!blob) throw new Error("aucune IA disponible");
    const mediaId = await X.IMG.garder(blob), mime = blob.type || (type === "video" ? "video/mp4" : type === "musique" ? "audio/mpeg" : "image/png");
    SRC.set(id, URL.createObjectURL(blob));
    const l = hist(), x = l.find((y) => y.id === id); if (x) Object.assign(x, { mediaId, via, mime, ms: Date.now() - t0 }); garderHist(l);
    X.journal("studio", { etape: "ok", sorte: type, via, ms: Date.now() - t0 });
    if (!document.getElementById("studio")) { try { X.notifier("Onnaïa a terminé", "Ta création du studio est prête"); } catch {} X.toast("Création du studio prête"); }
  } catch (e) {
    const msg = String(e && e.message || e).slice(0, 220), l = hist(), x = l.find((y) => y.id === id); if (x) x.err = "La création a échoué : " + msg; garderHist(l);
    X.journal("studio", { etape: "echec", sorte: type, msg });
  } finally {
    clearInterval(minuteur); travaux.delete(id); const s = document.getElementById("studio"); if (s) { rendreScene(s); rendreFilm(s); }
  }
}
function poserRef(el, blob, mime) { etat.refDe = null; etat.ref = blob; etat.refMime = mime || blob.type || "image/png"; etat.refUrl = URL.createObjectURL(blob); etat.vue = null; rendreTout(el); }

// 3.9.5 (#122) : faire entrer un média existant dans le studio (vidéo/musique créée dans le chat, ou fichier importé) — il
// s'affiche comme une création, consultable, renvoyable dans le chat, et (pour une vidéo) prolongeable avec « Continuer ».
async function registrerMedia(el, { blob = null, src = null, mime = "", mediaId = null, prompt = "" }) {
  const type = /^audio/.test(mime) ? "musique" : /^video/.test(mime) ? "video" : "image";
  let mid = mediaId;
  if (!mid) { try { const b = blob || (src ? await (await fetch(src)).blob() : null); if (b) mid = await X.IMG.garder(b); } catch {} }
  const id = "st" + Date.now().toString(36) + Math.floor(Math.random() * 1000);
  const h = { id, type, prompt: prompt || (type === "video" ? "Vidéo importée" : type === "musique" ? "Musique importée" : "Image importée"), importe: true, mediaId: mid, mime: mime || "", t: Date.now() };
  const u = src || (blob ? URL.createObjectURL(blob) : null); if (u) SRC.set(id, u);
  garderHist([h, ...hist()]);
  etat.type = type; etat.vue = id; etat.ref = null; etat.refUrl = null; etat.refMime = ""; etat.prompt = "";
  rendreTout(el);
  return h;
}
// 3.9.5 (#124) : dernière image d'une vidéo (lue sur l'appareil) -> PNG, pour « Continuer cette vidéo » (on anime cette image).
function derniereImage(src) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.crossOrigin = "anonymous"; v.src = src;
    const dessiner = () => { try { const c = document.createElement("canvas"); c.width = v.videoWidth || 512; c.height = v.videoHeight || 512; c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); c.toBlob((b) => (b ? resolve(b) : reject(new Error("image vide"))), "image/png"); } catch (e) { reject(e); } };
    v.addEventListener("error", () => reject(new Error("vidéo illisible")), { once: true });
    v.addEventListener("loadeddata", () => {
      const t = Math.max(0, (v.duration && isFinite(v.duration) ? v.duration : 0) - 0.1);
      v.addEventListener("seeked", dessiner, { once: true });
      try { v.currentTime = t; } catch { dessiner(); }
    }, { once: true });
  });
}

/** Ouvre le studio. o = { type, prompt, R, media:{src,mime}, galerie } */
export function ouvrirStudio(ctx, o = {}) {
  X = ctx; css();
  if (o.type) etat = { ...etat, type: TYPES[o.type] ? o.type : "image", prompt: o.media ? "" : (o.prompt || ""), R: o.R || {}, ia: "auto", ref: null, refUrl: null, refMime: "", vue: null };
  if (o.galerie) { const h = hist()[0]; if (h) { etat.type = h.type; etat.vue = h.id; } }
  if (o.vue) { const h = hist().find((x) => x.id === o.vue); if (h) { etat.type = h.type; etat.vue = h.id; } } // 3.7 : rouvrir une création précise (depuis « Mes créations »)
  document.getElementById("studio")?.remove();
  const el = document.createElement("div"); el.id = "studio"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Studio de création");
  el.innerHTML = `<div class="st-top"><button type="button" class="st-ic" data-st="fermer" aria-label="Fermer le studio" title="Fermer">${ic("fermer", 19)}</button>
<div class="st-tabs" role="tablist" aria-label="Type de création">${Object.entries(TYPES).map(([k, v]) => '<button type="button" role="tab" data-t="' + k + '" aria-selected="false">' + ic(ICONE[k], 16) + "<span>" + v + "</span></button>").join("")}</div>
<button type="button" class="st-ic st-bt-reg" data-st="reglages" aria-label="Réglages" aria-pressed="false" title="Réglages">${ic("reglages", 19)}</button></div>
<div class="st-main"><div class="st-zone"><div class="st-scene" aria-live="polite"></div><div class="st-info"></div><div class="st-actions"></div><div class="st-details" hidden></div><div class="st-film" aria-label="Tes créations"></div></div>
<aside class="st-panel" aria-label="Réglages de la création"></aside></div>
<div class="st-cmd"><div class="st-ref" hidden></div><div class="st-row"><button type="button" class="st-ic petit st-joindre" data-st="joindre" aria-label="Joindre une image ou une vidéo" title="Joindre (image à animer/retoucher, ou vidéo à continuer)">${ic("trombone", 19)}</button>
<textarea id="st-prompt" rows="1" maxlength="4000" aria-label="Description de la création"></textarea><button type="button" class="st-ic st-go" data-st="creer" aria-label="Créer" title="Créer">${SEND}</button></div><p class="st-note"></p></div>
<input type="file" id="st-file" accept="image/*,video/*" hidden>`;
  document.body.appendChild(el);
  el.addEventListener("click", async (e) => {
    // 3.9.4 : panneau Réglages ouvert + clic à l'extérieur (hors de son bouton) -> on le referme
    if (etat.panneau && !e.target.closest(".st-panel") && !e.target.closest(".st-bt-reg")) {
      etat.panneau = false;
      if (!e.target.closest("[data-st],[data-t],[data-vig]")) { rendreTout(el); return; }
    }
    const tb = e.target.closest("[data-t]"); if (tb) { lirePanneau(el); if (etat.type !== tb.dataset.t) { etat.type = tb.dataset.t; etat.ia = "auto"; etat.vue = null; if (etat.type === "musique") { etat.ref = null; etat.refUrl = null; } } rendreTout(el); return; }
    const vg = e.target.closest("[data-vig]"); if (vg) { lirePanneau(el); const h = hist().find((x) => x.id === vg.dataset.vig); if (h) { etat.vue = h.id; etat.type = h.type; } rendreTout(el); return; }
    const b = e.target.closest("[data-st]"); if (!b) return; const k = b.dataset.st, h = etat.vue && hist().find((x) => x.id === etat.vue);
    if (k === "fermer") { lirePanneau(el); el.remove(); return; }
    if (k === "reglages") { lirePanneau(el); etat.panneau = !etat.panneau; rendreTout(el); return; }
    if (k === "pan-x") { lirePanneau(el); etat.panneau = false; rendreTout(el); return; }
    if (k === "creer") { creer(el).catch((x) => { X.toast("Création impossible : " + String(x && x.message || x).slice(0, 80)); X.journal("studio", { etape: "erreur", msg: String(x && x.message || x).slice(0, 120) }); }); return; }
    if (k === "joindre") { el.querySelector("#st-file").click(); return; }
    if (k === "ref-x") { etat.ref = null; etat.refUrl = null; etat.refMime = ""; rendreTout(el); return; }
    if (!h) return;
    if (k === "refaire") { lirePanneau(el); etat = { ...etat, type: h.type, prompt: h.prompt, R: h.R || {}, ia: "auto", vue: null }; rendreTout(el); el.querySelector("#st-prompt").focus(); return; }
    if (k === "details") { etat.details = !etat.details; rendreScene(el); return; }
    if (k === "avis-bon" || k === "avis-mauvais") { const v = k === "avis-bon" ? 1 : -1, l = hist(), x = l.find((y) => y.id === h.id); if (!x) return; const avant = x.avis || 0; x.avis = avant === v ? 0 : v; garderHist(l); try { X.avis && X.avis(x, x.avis, avant); } catch {} X.journal("studio", { etape: "avis", sorte: x.type, via: x.via, avis: x.avis }); rendreScene(el); return; }
    if (k === "suppr") { garderHist(hist().filter((x) => x.id !== h.id)); if (h.mediaId) X.IMG.supprimer([h.mediaId]); SRC.delete(h.id); etat.vue = hist()[0] ? hist()[0].id : null; rendreTout(el); return; }
    const src = await srcDe(h); if (!src) return;
    if (k === "envoyer") { X.envoyer({ ...h, src }); el.remove(); X.toast("Création envoyée dans la conversation"); return; }
    if (k === "animer" || k === "retoucher") { const bl = await (await fetch(src)).blob(); etat.type = k === "animer" ? "video" : "image"; etat.prompt = ""; poserRef(el, bl, h.mime || bl.type); etat.refDe = h.id; el.querySelector("#st-prompt").focus(); return; }
    if (k === "continuer") { X.toast("Préparation de la suite…"); try { const frame = await derniereImage(src); etat.type = "video"; etat.prompt = ""; poserRef(el, frame, "image/png"); etat.refDe = h.id; el.querySelector("#st-prompt")?.focus(); X.toast("Décris la suite de la vidéo"); } catch { X.toast("Impossible de lire cette vidéo"); } return; }
  });
  el.addEventListener("change", (e) => { if (e.target.id !== "st-file") return; const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return; lirePanneau(el); if (/^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name)) registrerMedia(el, { blob: f, mime: f.type || "video/mp4", prompt: "Vidéo importée" }); else poserRef(el, f, f.type); });
  el.addEventListener("input", (e) => { if (e.target.id === "st-prompt") { ajuster(e.target); etat.prompt = e.target.value; } else if (/^st-(format)$/.test(e.target.id)) { lirePanneau(el); rendreScene(el); } });
  el.addEventListener("keydown", (e) => { if (e.key === "Escape") { lirePanneau(el); el.remove(); } else if (e.key === "Enter" && e.target.id === "st-prompt" && !e.shiftKey && innerWidth >= 900) { e.preventDefault(); el.querySelector("[data-st=creer]").click(); } });
  if (o.media && o.media.src) {
    const l = hist(), dejaLa = l.find((x) => x.mediaId && o.media.mediaId && x.mediaId === o.media.mediaId);
    if (dejaLa) { etat.vue = dejaLa.id; etat.type = dejaLa.type; } // 3.9.5 (#122) : déjà dans le studio -> on le réaffiche
    else {
      const mime = o.media.mime || "";
      // Vidéo ou musique venue du chat : elle entre dans le studio comme une création ; une image reste « image de départ » (retouche).
      if (/^(video|audio)/.test(mime)) registrerMedia(el, { src: o.media.src, mime, mediaId: o.media.mediaId, prompt: o.prompt || "" });
      else fetch(o.media.src).then((r) => r.blob()).then((bl) => poserRef(el, bl, mime || bl.type)).catch(() => {});
    }
  }
  rendreTout(el);
  if (!o.galerie) setTimeout(() => el.querySelector("#st-prompt")?.focus(), 60);
}
