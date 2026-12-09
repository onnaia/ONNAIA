// canevas.js — Canevas du panneau des créations (3.8.0) : logique pure, testée seule.
// Pour une création de type texte ou code, on repère ce qu'on peut en faire dans le panneau :
// - une page web (HTML, avec son CSS et son JavaScript) → aperçu en direct dans un cadre isolé ;
// - un code exécutable (JavaScript, Python) → bouton Exécuter, résultat affiché sous le code ;
// - un tableau de nombres → graphique (barres ou courbe), téléchargeable en image, et export Excel.
// Le dessin du graphique ne dépend que d'un contexte 2D de canvas (aucune bibliothèque).

const LANG_HTML = /^(html?|xhtml|svg)$/i,
  LANG_CSS = /^css$/i,
  LANG_JS = /^(js|javascript|mjs)$/i;
const RESSEMBLE_HTML = /^\s*(<!doctype html|<html[\s>]|<body[\s>]|<head[\s>])/i;

/** Page web à prévisualiser : le bloc HTML, complété par les blocs CSS et JavaScript voisins. null si aucun. */
export function pageDe(blocs) {
  const h = (blocs || []).find((b) => LANG_HTML.test(b.lg || "") || RESSEMBLE_HTML.test(b.code || ""));
  if (!h || String(h.code || "").trim().length < 20) return null;
  let page = String(h.code);
  const css = blocs.filter((b) => b !== h && LANG_CSS.test(b.lg || "")).map((b) => b.code).join("\n"),
    js = blocs.filter((b) => b !== h && LANG_JS.test(b.lg || "")).map((b) => b.code).join("\n");
  if (!/<html[\s>]/i.test(page)) page = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + page + "</body></html>";
  if (css.trim()) page = /<\/head>/i.test(page) ? page.replace(/<\/head>/i, "<style>" + css + "</style></head>") : "<style>" + css + "</style>" + page;
  if (js.trim()) page = /<\/body>/i.test(page) ? page.replace(/<\/body>(?![\s\S]*<\/body>)/i, "<script>" + js.replace(/<\/script/gi, "<\\/script") + "</script></body>") : page + "<script>" + js + "</script>";
  return page;
}

/** Premier code exécutable ({ lang, code }) ; langage(lg) → "python" | "js" | null (fourni par execution.js). */
export function codeExecutable(blocs, langage) {
  for (const b of blocs || []) {
    const l = langage(b.lg || "");
    if (l && String(b.code || "").trim()) return { lang: l, code: b.code };
  }
  return null;
}

/** « 1 200,50 € » → 1200.5 ; « 12 % » → 12 ; texte → NaN. */
export function nombre(s) {
  const t = String(s == null ? "" : s)
    .replace(/[*_`]/g, "")
    .replace(/[\s  ]/g, "")
    .replace(/(?:€|\$|£|%|eur|euros?|k€)$/i, "")
    .replace(/^(?:€|\$|£)/, "");
  if (!/^[-+]?\d[\d.,]*$/.test(t)) return NaN;
  // virgule décimale française ; points ou virgules de milliers
  let x = t;
  if (/,\d{1,2}$/.test(x)) x = x.replace(/\./g, "").replace(",", ".");
  else if (/\.\d{3}(?:\.\d{3})*$/.test(x) && !/\.\d{1,2}$/.test(x)) x = x.replace(/\./g, "");
  else x = x.replace(/,/g, "");
  const v = parseFloat(x);
  return isFinite(v) ? v : NaN;
}

/** Premier tableau Markdown qui contient des nombres → { titre, etiquettes, series: [{ nom, valeurs }] } ou null. */
export function tableauDe(md) {
  const lignes = String(md || "").split("\n"),
    cellules = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  for (let i = 0; i < lignes.length - 2; i++) {
    if (!/^\s*\|.*\|\s*$/.test(lignes[i]) || !/^\s*\|?\s*:?-{2,}/.test(lignes[i + 1])) continue;
    const tete = cellules(lignes[i]),
      corps = [];
    for (let j = i + 2; j < lignes.length && /^\s*\|.*\|\s*$/.test(lignes[j]); j++) corps.push(cellules(lignes[j]));
    // une ligne « Total » fausserait le graphique : elle est écartée
    const rangs = corps.filter((r) => !/^\**\s*(total|sous-total|somme)\b/i.test(r[0] || ""));
    if (rangs.length < 2) continue;
    const num = tete.map((_, k) => k > 0 && rangs.filter((r) => isFinite(nombre(r[k]))).length >= Math.ceil(rangs.length * 0.6));
    const series = tete
      .map((nom, k) => (num[k] ? { nom: nom.replace(/[*_`]/g, "") || "Valeur", valeurs: rangs.map((r) => (isFinite(nombre(r[k])) ? nombre(r[k]) : 0)) } : null))
      .filter(Boolean)
      .slice(0, 4);
    if (!series.length) continue;
    let titre = "";
    for (let k = i - 1; k >= 0 && k >= i - 4; k--) {
      const m = lignes[k].match(/^#{1,4}\s+(.+)/);
      if (m) {
        titre = m[1].replace(/[*_`]/g, "").trim();
        break;
      }
    }
    return { titre, etiquettes: rangs.map((r) => String(r[0] || "").replace(/[*_`]/g, "").slice(0, 24)), series };
  }
  return null;
}

/** Tout ce que le canevas peut proposer pour ce contenu. */
export function analyser(contenu, blocs, langage) {
  return { page: pageDe(blocs), exec: codeExecutable(blocs, langage), serie: tableauDe(contenu) };
}

const PALETTE = ["#4f7cff", "#f2994a", "#27ae60", "#9b51e0"];

/** Dessine un graphique (type « barres » ou « courbe ») dans un contexte 2D de largeur × hauteur. */
export function dessinerGraphique(ctx, serie, { type = "barres", largeur = 640, hauteur = 400, texte = "#222", grille = "#ddd", fond = "#fff", couleurs = PALETTE } = {}) {
  const { etiquettes, series } = serie,
    n = etiquettes.length;
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, largeur, hauteur);
  const tout = series.flatMap((s) => s.valeurs),
    max = Math.max(0, ...tout),
    min = Math.min(0, ...tout),
    pas = echelle(max - min || 1),
    haut = Math.ceil(max / pas) * pas,
    bas = Math.floor(min / pas) * pas;
  const g = 56,
    d = 16,
    h = serie.titre ? 40 : 18,
    b = 64 + (series.length > 1 ? 22 : 0),
    L = largeur - g - d,
    H = hauteur - h - b,
    y = (v) => h + H - ((v - bas) / (haut - bas || 1)) * H;
  ctx.font = "13px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  if (serie.titre) {
    ctx.fillStyle = texte;
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(serie.titre.slice(0, 60), g, 20);
    ctx.font = "13px system-ui, sans-serif";
  }
  // grille et graduations
  ctx.textAlign = "right";
  for (let v = bas; v <= haut + pas / 2; v += pas) {
    ctx.strokeStyle = grille;
    ctx.beginPath();
    ctx.moveTo(g, y(v));
    ctx.lineTo(g + L, y(v));
    ctx.stroke();
    ctx.fillStyle = texte;
    ctx.fillText(court(v), g - 8, y(v));
  }
  // étiquettes en bas (inclinées si nombreuses)
  const col = L / Math.max(1, n);
  ctx.textAlign = "right";
  etiquettes.forEach((e, i) => {
    const x = g + col * (i + 0.5);
    ctx.save();
    ctx.translate(x, h + H + 12);
    ctx.rotate(n > 6 ? -Math.PI / 5 : 0);
    ctx.textAlign = n > 6 ? "right" : "center";
    ctx.fillStyle = texte;
    ctx.fillText(e.length > 14 ? e.slice(0, 13) + "…" : e, 0, 0);
    ctx.restore();
  });
  // données
  series.forEach((s, k) => {
    ctx.fillStyle = ctx.strokeStyle = couleurs[k % couleurs.length];
    if (type === "courbe") {
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      s.valeurs.forEach((v, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, g + col * (i + 0.5), y(v)));
      ctx.stroke();
      s.valeurs.forEach((v, i) => {
        ctx.beginPath();
        ctx.arc(g + col * (i + 0.5), y(v), 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.lineWidth = 1;
    } else {
      const lb = (col * 0.7) / series.length;
      s.valeurs.forEach((v, i) => {
        const x = g + col * i + col * 0.15 + lb * k,
          y0 = y(Math.max(0, v)),
          y1 = y(Math.min(0, v));
        ctx.fillRect(x, y0, Math.max(1, lb - 2), Math.max(1, y1 - y0));
      });
    }
  });
  // légende (plusieurs séries)
  if (series.length > 1) {
    let x = g;
    ctx.textAlign = "left";
    series.forEach((s, k) => {
      ctx.fillStyle = couleurs[k % couleurs.length];
      ctx.fillRect(x, hauteur - 16, 12, 12);
      ctx.fillStyle = texte;
      const t = s.nom.slice(0, 22);
      ctx.fillText(t, x + 17, hauteur - 10);
      x += 30 + ctx.measureText(t).width;
    });
  }
}

/** Pas de graduation « rond » (1, 2, 5 × 10ⁿ) pour environ 5 lignes. */
export function echelle(etendue) {
  const brut = etendue / 5,
    p = Math.pow(10, Math.floor(Math.log10(brut))),
    r = brut / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p;
}
const court = (v) =>
  Math.abs(v) >= 1e6 ? +(v / 1e6).toFixed(1) + " M" : Math.abs(v) >= 1e4 ? +(v / 1e3).toFixed(1) + " k" : String(+v.toFixed(2)).replace(".", ",");
