// applis.js — Mini-applis dans la conversation : création, affichage, thème, plein écran, messages
// reçus, mise à jour sans recharger.
import * as MA from "./miniapps.js";
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import { render, say } from "./affichage-messages.js";
import { preremplir } from "./barre-ecriture.js";
import { needTools } from "./chargeur-outils.js";
import { FR } from "./consentement.js";
import { send } from "./envoi.js";
import { L, esc, st, toast } from "./etat.js";
import { fermerMenus } from "./menus.js";
import { LASTVIA, definirLASTVIA, nx } from "./moteur-ia.js";
import { notifier } from "./notifications.js";
import { artefactAppli } from "./panneau-creations.js";
import { cur0, paires, save } from "./sauvegarde-conversations.js";
import { vivant, wait } from "./taches.js";

// ---------- MINI-APPLIS ----------
const AP_H = new Map(),
  AP_LANCEES = new Set();

export function themeAppli() {
  const cs = getComputedStyle(document.documentElement);
  return MA.couleursTheme((n) => cs.getPropertyValue(n));
}

export function trouverAppli(id) {
  for (const c of st.convs) for (const m of c.m || []) if (m.appli && m.appli.id === id) return m;
  return null;
}

export function appliVivante(m, c) {
  if (!m.appli) return false;
  if (AP_LANCEES.has(m.appli.id)) return true;
  const l = [...(c || cur0() || { m: [] }).m].reverse().find((x) => x.appli);
  return l === m;
}

export async function faireAppli(c, demande, tok, base = null, problemesConnus = null) {
  const dire = (o) => {
    if (vivant(tok)) say(c, o);
  };
  JN.log("appli", { a: base ? "modification" : "creation" });
  if (!navigator.onLine) {
    dire({
      p: "local",
      err: 1,
      reseau: 1,
      c: "Il me faut une connexion Internet pour " + (base ? "modifier" : "créer") + " une mini-appli.",
    });
    return;
  }
  const etape = (t) => {
    if (vivant(tok)) wait(t);
  };
  definirLASTVIA(null);
  const th = themeAppli(),
    ctx = base
      ? ""
      : paires(c)
          .slice(-3)
          .map((p) => p.q + " → " + String(p.a).slice(0, 700))
          .join("\n");
  let ia = null,
    dernier = 0;
  // Réparer ou modifier : l'IA renvoie d'abord des retouches ciblées ; si elles ne s'appliquent pas proprement, elle réécrit tout.
  const appel = async (html0, probs, titreEtape, peaufiner = false) => {
    etape(titreEtape);
    const go = async (ret) => {
      const r = await nx.genererAppli(demande, {
        base: html0 || "",
        problemes: probs,
        contexte: ctx,
        peaufiner,
        retouches: ret,
        onToken: (t) => {
          const now = Date.now();
          if (now - dernier < 250) return;
          dernier = now;
          const pc = Math.min(97, Math.max(3, Math.round(String(t).length / (ret ? 40 : 140))));
          etape(titreEtape.replace(/…$/, "") + " · " + pc + " %");
        },
      });
      ia = r.transportId || LASTVIA || ia;
      return r.texte;
    };
    if (html0 && !peaufiner) {
      let t = null;
      try {
        t = await go(true);
      } catch (e) {
        L("appli_retouche", { msg: String((e && e.message) || e).slice(0, 120) });
      }
      if (t) {
        if (MA.contientRetouches(t)) {
          const a = MA.appliquerRetouches(html0, t);
          JN.log("appli_retouche", { ok: !!a, n: a ? a.n : 0 });
          if (a && MA.extraireHtml("```html\n" + a.html + "\n```")) return a.html;
        } else {
          const h = MA.extraireHtml(t);
          if (h) return h;
        }
      }
      if (!vivant(tok)) return null;
      etape(titreEtape.replace(/…$/, "") + " (version complète)…");
    }
    return MA.extraireHtml(await go(false));
  };
  let html = null;
  try {
    html = await appel(
      base ? base.appli.html : "",
      problemesConnus,
      base
        ? problemesConnus
          ? "Onnaïa répare ton appli…"
          : "Onnaïa modifie ton appli…"
        : "Onnaïa écrit ton appli…",
    );
  } catch (e) {
    L("appli_erreur", { msg: String((e && e.message) || e).slice(0, 120) });
  }
  if (!vivant(tok)) return;
  if (!html) {
    try {
      html = await appel(
        base ? base.appli.html : "",
        problemesConnus,
        "Onnaïa recommence avec une autre approche…",
      );
    } catch (e) {
      L("appli_erreur", { msg: String((e && e.message) || e).slice(0, 120) });
    }
  }
  if (!vivant(tok)) return;
  if (!html) {
    dire({
      p: "local",
      err: 1,
      c:
        "Je n'ai pas réussi à " +
        (base ? "modifier" : "créer") +
        " cette mini-appli pour le moment (les IA sont très demandées). Réessaie dans un instant.",
    });
    return;
  }
  // Test automatique avant de montrer l'appli : chargement, page vide, erreurs, clic sur chaque bouton, débordement.
  // 3.7.2 : jusqu'à 3 corrections ; on garde toujours la meilleure version testée (une correction qui empire est écartée).
  let restants = [],
    meilleure = null;
  const ESSAIS = 4;
  for (let k = 0; k < ESSAIS; k++) {
    etape(k ? "Onnaïa vérifie la correction (" + k + "/" + (ESSAIS - 1) + ")…" : "Onnaïa teste ton appli (affichage, boutons, erreurs)…");
    const stat = MA.problemesStatiques(html).filter((p) => !/alert\/confirm\/prompt/.test(p)),
      rap = await MA.testerAppli(html, { theme: th });
    if (!vivant(tok)) return;
    restants = [...stat, ...rap.problemes];
    JN.log("appli_test", {
      essai: k + 1,
      problemes: restants.length,
      detail: restants.join(" | ").slice(0, 400),
    });
    if (!meilleure || restants.length < meilleure.n) meilleure = { html, n: restants.length, restants };
    if (!restants.length || k === ESSAIS - 1) break;
    let h2 = null;
    try {
      h2 = await appel(
        meilleure.html,
        meilleure.restants,
        "Onnaïa corrige " +
          (meilleure.n > 1 ? meilleure.n + " petits problèmes trouvés" : "un petit problème trouvé") +
          " pendant le test…",
      );
    } catch {}
    if (!vivant(tok)) return;
    if (!h2) break;
    html = h2;
  }
  if (meilleure && meilleure.n < restants.length) {
    html = meilleure.html;
    restants = meilleure.restants;
  }
  // PEAUFINAGE (création seulement) : une 2e passe améliore la 1re version ; gardée seulement si elle passe le test sans défaut
  if (!base && !restants.length && vivant(tok) && nx.ecrivainRapideDispo()) {
    let h3 = null; // peaufinage seulement si une IA rapide est libre (sinon la 1re version, testée, est montrée tout de suite)
    try {
      h3 = await appel(html, null, "Onnaïa peaufine ton appli (finitions, contenu, design)…", true);
    } catch (e) {
      L("appli_peaufinage", { msg: String((e && e.message) || e).slice(0, 120) });
    }
    if (!vivant(tok)) return;
    if (h3 && h3.length >= html.length * 0.8) {
      etape("Onnaïa vérifie la version peaufinée…");
      const p3 = [
        ...MA.problemesStatiques(h3).filter((p) => !/alert\/confirm\/prompt/.test(p)),
        ...(await MA.testerAppli(h3, { theme: th })).problemes,
      ];
      if (!vivant(tok)) return;
      JN.log("appli_peaufinage", { gardee: !p3.length, problemes: p3.length });
      if (!p3.length) html = h3;
    }
  }
  const titre = MA.titreAppli(html, demande),
    id = "ap" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const etat = base && base.appli && base.appli.etat ? base.appli.etat : null;
  nx.noterEchange(
    demande,
    "Mini-appli « " + titre + " » " + (base ? "mise à jour" : "créée") + " et affichée dans la conversation.",
  );
  dire({
    p: "onnaia",
    c: base
      ? "**" + titre.replace(/[*_`]/g, "") + "** est à jour."
      : "Voici **" +
        titre.replace(/[*_`]/g, "") +
        "**, prête à utiliser ici même. Pour la changer, écris simplement ce que tu veux (par exemple « ajoute un chronomètre » ou « plus difficile »).",
    appli: {
      id,
      titre,
      html,
      etat,
      v: ((base && base.appli && base.appli.v) || 0) + 1,
      verifiee: !restants.length,
      alerte: restants.slice(0, 4),
      d: Date.now(),
    },
    ia: ia || undefined,
  });
  if (vivant(tok)) notifier("Ta mini-appli est prête", titre);
  if (vivant(tok))
    try {
      artefactAppli(c, titre, html, !!base);
    } catch (e) {
      L("artefact_erreur", { msg: String((e && e.message) || e).slice(0, 160) });
    }
}

export function carteAppli(m, i, c) {
  const a = m.appli,
    viv = appliVivante(m, c),
    B = (k, ico, t, lab) =>
      '<button type="button" class="b2 act' +
      (k === "applein" ? " pri" : "") +
      '" data-a="' +
      k +
      '" data-app="' +
      esc(a.id) +
      '" title="' +
      t +
      '" aria-label="' +
      t +
      '">' +
      ic(ico, 16) +
      (lab ? " " + lab : "") +
      "</button>";
  return (
    '<div class="appli" data-cle="' +
    esc(a.id) +
    (viv ? ":v" : ":p") +
    '" data-app="' +
    esc(a.id) +
    '"><div class="appli-tete"><span class="appli-ic" aria-hidden="true">' +
    ic("appli", 16) +
    '</span><b class="appli-titre">' +
    esc(a.titre) +
    "</b>" +
    (a.verifiee
      ? '<span class="appli-ok" title="Affichage, boutons et absence d\'erreur vérifiés automatiquement">' +
        ic("ok", 13) +
        " Testée</span>"
      : "") +
    '<button type="button" class="appli-sortir" data-a="apsortir" data-app="' +
    esc(a.id) +
    '" title="Quitter le plein écran" aria-label="Quitter le plein écran">' +
    ic("reduire", 18) +
    "</button></div>" +
    '<div class="appli-cadre">' +
    (viv
      ? '<iframe class="appli-if" sandbox="allow-scripts allow-forms" data-app="' +
        esc(a.id) +
        '" title="Mini-appli : ' +
        esc(a.titre) +
        '" style="height:' +
        Math.max(180, Math.min(AP_H.get(a.id) || 420, maxAppli())) +
        'px"></iframe>'
      : '<button type="button" class="appli-lancer" data-a="aplancer" data-app="' +
        esc(a.id) +
        '">' +
        ic("lecture", 18) +
        " Ouvrir cette version</button>") +
    "</div>" +
    (a.alerte && a.alerte.length
      ? '<div class="appli-alerte" role="status">' +
        ic("aide", 15) +
        '<span>Onnaïa a remarqué un petit défaut pendant le test.</span><button type="button" class="b2 act" data-a="aprepare" data-app="' +
        esc(a.id) +
        '">' +
        ic("outil", 15) +
        " Réparer</button></div>"
      : "") +
    '<div class="appli-bar">' +
    B("applein", "agrandir", "Plein écran", "Plein écran") +
    B("apmodif", "crayon", "Modifier", "Modifier") +
    '<span class="mplus"><button type="button" class="b2 act appli-plus" data-a="plus" title="Plus d\'actions" aria-label="Plus d\'actions sur l\'appli" aria-haspopup="true" aria-expanded="false">' +
    ic("plus", 17) +
    '</button><span class="mmenu" role="menu" hidden>' +
    [
      ["aprelancer", "regenerer", "Relancer l'appli"],
      ["apdl", "telecharger", "Télécharger (fichier .html)"],
      ["apcode", "code", "Voir le code"],
    ]
      .map(
        ([k, ico, t]) =>
          '<button type="button" role="menuitem" data-a="' +
          k +
          '" data-app="' +
          esc(a.id) +
          '">' +
          ic(ico, 16) +
          "<span>" +
          t +
          "</span></button>",
      )
      .join("") +
    "</span></span></div></div>"
  );
}

export function brancherApplis() {
  const c = cur0();
  if (!c) return;
  for (const f of document.querySelectorAll("#msgs iframe.appli-if:not([data-ok])")) {
    const m = c.m.find((x) => x.appli && x.appli.id === f.dataset.app);
    if (!m) continue;
    f.dataset.ok = "1";
    f.srcdoc = MA.preparerDocument(m.appli.html, { id: m.appli.id, theme: themeAppli(), etat: m.appli.etat });
  }
}

function hauteurAppli(f) {
  const carte = f.closest(".appli");
  if (carte && carte.classList.contains("plein")) {
    f.style.height = "";
    return;
  }
  const h = AP_H.get(f.dataset.app) || 420;
  f.style.height = Math.max(180, Math.min(h, maxAppli())) + "px";
}

function maxAppli() {
  return Math.max(560, Math.round(innerHeight * 1.5));
}

export function pleinEcranAppli(carte, on) {
  if (!carte) return;
  carte.classList.toggle("plein", on);
  document.documentElement.classList.toggle("appli-plein", on && !!document.querySelector(".appli.plein"));
  const f = carte.querySelector("iframe");
  if (f) hauteurAppli(f);
  const b = carte.querySelector(on ? ".appli-sortir" : '[data-a="applein"]');
  if (b) b.focus();
  if (on) JN.log("appli_plein_ecran", {});
}

export async function gererAppli(a, id, b) {
  fermerMenus();
  const m = trouverAppli(id);
  if (!m) return;
  const carte = b.closest(".appli");
  if (a === "applein") pleinEcranAppli(carte, true);
  else if (a === "apsortir") pleinEcranAppli(carte, false);
  else if (a === "aplancer") {
    AP_LANCEES.add(id);
    render();
  } else if (a === "aprelancer") {
    const f = carte && carte.querySelector("iframe");
    if (f) {
      f.removeAttribute("data-ok");
      brancherApplis();
    }
  } else if (a === "apmodif") {
    if (st.busy) return;
    st.apBase = id;
    preremplir("Modifie l'appli : ");
  } else if (a === "aprepare") {
    if (st.busy) return;
    const pb = (carte && carte.dataset.err) || (m.appli.alerte || []).join(" ; ") || "un défaut";
    st.apBase = id;
    send("Corrige ce problème de l'appli : " + pb);
  } else if (a === "apdl") {
    try {
      const T = await needTools(),
        nom =
          (m.appli.titre || "mini-appli")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^\w-]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 50) || "mini-appli";
      const res = await T.saveBlob(
        new Blob([MA.documentAutonome(m.appli.html, themeAppli())], { type: "text/html;charset=utf-8" }),
        nom + ".html",
      );
      if (res !== "cancel")
        toast("Fichier prêt : " + nom + ".html (il s'ouvre dans n'importe quel navigateur)");
    } catch {
      toast("Téléchargement impossible");
    }
  } else if (a === "apcode") {
    FR.hidden = false;
    FR.innerHTML =
      '<div class="frb"><h2>Code de « ' +
      esc(m.appli.titre) +
      ' »</h2><p class="note">Un seul fichier HTML, CSS et JavaScript, ' +
      Math.round(m.appli.html.length / 1000) +
      " Ko. Tu peux le copier, ou télécharger l'appli pour l'ouvrir dans un navigateur.</p><pre class=\"appli-code\"><code>" +
      esc(m.appli.html) +
      '</code></pre><div class="frrow"><button class="b2 pri" data-a="apcopier" data-app="' +
      esc(id) +
      '">' +
      ic("copier", 16) +
      ' Copier le code</button><button class="b2" data-a="frclose">Fermer</button></div></div>';
  }
}

// Mise à jour de la conversation SANS recharger les mini-applis déjà ouvertes (une partie en cours n'est jamais perdue).
export function morph(parent, html) {
  const anciens = new Map();
  for (const x of parent.children) if (x.dataset && x.dataset.cle) anciens.set(x.dataset.cle, x);
  if (!anciens.size) {
    parent.innerHTML = html;
    return;
  }
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const nouveaux = [...tpl.content.childNodes];
  const gardes = new Set(
    nouveaux
      .filter((n) => n.nodeType === 1 && n.dataset && n.dataset.cle && anciens.has(n.dataset.cle))
      .map((n) => n.dataset.cle),
  );
  for (const x of [...parent.childNodes])
    if (!(x.nodeType === 1 && x.dataset && x.dataset.cle && gardes.has(x.dataset.cle))) x.remove();
  let pos = null;
  for (const n of nouveaux) {
    if (n.nodeType === 1 && n.dataset && n.dataset.cle && gardes.has(n.dataset.cle)) {
      const v = anciens.get(n.dataset.cle);
      if (v.tagName === n.tagName && !v.classList.contains("appli")) {
        v.className = n.className;
        morph(v, n.innerHTML);
      }
      pos = v;
      continue;
    }
    if (pos) pos.after(n);
    else parent.prepend(n);
    pos = n;
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherApplisAuDemarrage() {
  addEventListener("message", (e) => {
    const d = e.data;
    if (!d || typeof d !== "object" || typeof d.onnaiaAppli !== "string" || /^test-/.test(d.onnaiaAppli))
      return;
    const f = [...document.querySelectorAll("#msgs iframe.appli-if")].find(
      (x) => x.contentWindow === e.source,
    );
    if (!f || f.dataset.app !== d.onnaiaAppli) return;
    const id = d.onnaiaAppli;
    if (d.type === "hauteur") {
      const h = +d.h;
      if (h > 0 && h < 20000) {
        AP_H.set(id, h);
        hauteurAppli(f);
      }
    } else if (d.type === "etat" && d.etat && typeof d.etat === "object") {
      const m = trouverAppli(id);
      if (!m) return;
      const e2 = {};
      let n = 0,
        t = 0;
      for (const [k, v] of Object.entries(d.etat)) {
        if (typeof v !== "string" || n >= 300) continue;
        t += k.length + v.length;
        if (t > 150000) break;
        e2[String(k).slice(0, 200)] = v;
        n++;
      }
      m.appli.etat = e2;
      save();
    } else if (d.type === "erreur") {
      const carte = f.closest(".appli");
      if (!carte || carte.querySelector(".appli-alerte")) return;
      carte.dataset.err = String(d.message || "").slice(0, 300);
      JN.log("appli_erreur_utilisation", { msg: carte.dataset.err });
      const z = document.createElement("div");
      z.className = "appli-alerte";
      z.setAttribute("role", "status");
      z.innerHTML =
        ic("aide", 15) +
        '<span>Un petit souci est apparu dans l\'appli.</span><button type="button" class="b2 act" data-a="aprepare" data-app="' +
        esc(id) +
        '">' +
        ic("outil", 15) +
        " Réparer</button>";
      carte.querySelector(".appli-bar").before(z);
    }
  });

  // Changement de thème (clair / sombre / couleurs) : les applis ouvertes suivent tout de suite, sans redémarrer.
  {
    let dernier = "";
    const suivre = () => {
      const th = themeAppli(),
        k = JSON.stringify(th);
      if (k === dernier) return;
      dernier = k;
      const v = MA.variablesTheme(th);
      for (const f of document.querySelectorAll("#msgs iframe.appli-if"))
        try {
          f.contentWindow.postMessage({ onnaiaTheme: v, sombre: th.sombre }, "*");
        } catch {}
    };
    new MutationObserver(() => setTimeout(suivre, 30)).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-dark"],
    });
    try {
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => setTimeout(suivre, 30));
    } catch {}
  }
}
