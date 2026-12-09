// blocs-code.js — Blocs de code exécutables dans les réponses : lancement, résultat affiché sous le
// bloc, fichiers de données joints pour le code.
import { ic } from "./icones.js";
import * as EXE from "./execution.js";
import * as JN from "./journal.js";
import * as IMG from "./stockage.js";
import { render } from "./affichage-messages.js";
import { esc } from "./etat.js";
import { cur0, save } from "./sauvegarde-conversations.js";

// Résultat d'un code exécuté (texte, erreur, graphiques), affiché sous le bloc
export function sortieHtml(r, i, b) {
  if (r.enCours)
    return (
      '<div class="sortie"><div class="sortie-h"><span class="tourne" aria-hidden="true"></span> ' +
      esc(r.enCours) +
      "</div></div>"
    );
  const im = (r.imgs || [])
    .map(
      (u) =>
        '<img class="gimg" data-lb="' +
        esc(u) +
        '" src="' +
        esc(u) +
        '" alt="Graphique produit par le code">',
    )
    .join("");
  const vide = !r.sortie && !r.erreur && !im;
  return (
    '<div class="sortie' +
    (r.ok ? "" : " err") +
    '" role="status"><div class="sortie-h">' +
    (r.ok ? ic("ok", 13) + " Résultat" : ic("aide", 13) + " Erreur") +
    "</div>" +
    (r.sortie ? "<pre>" + esc(r.sortie) + "</pre>" : "") +
    (r.erreur ? '<pre class="e">' + esc(r.erreur) + "</pre>" : "") +
    (vide ? "<pre>(le code s'est exécuté sans rien afficher)</pre>" : "") +
    im +
    '<div class="sortie-a"><button type="button" data-a="interp" data-i="' +
    i +
    '" data-b="' +
    b +
    '">' +
    (r.ok ? ic("etincelles", 14) + " Interpréter les résultats" : ic("crayon", 14) + " Corriger le code") +
    "</button></div></div>"
  );
}

export const blocsCode = (t) =>
  [...String(t || "").matchAll(/```([\w#+.-]*)[^\n]*\n?([\s\S]*?)```/g)].map((x) => ({
    lg: x[1],
    code: x[2],
  }));

// Fichiers de données joints (CSV, Excel, JSON…) : gardés en mémoire pour le code Python de la conversation (jamais envoyés)
export const DONNEES = new Map(),
  DATAEXT = /\.(csv|tsv|json|xlsx)$/i;

export const donnees = (c) => {
  if (!DONNEES.has(c.id)) DONNEES.set(c.id, new Map());
  return DONNEES.get(c.id);
};

export const nomData = (n) => String(n).replace(/[^\w.\-]/g, "_");

export async function executerBloc(c, i, b) {
  const m = c && c.m[i];
  if (!m || m.r !== "ai") return;
  const bl = blocsCode(m.c)[b];
  if (!bl) return;
  const lang = EXE.langageExecutable(bl.lg);
  if (!lang) return;
  const code = bl.code.replace(/\n$/, "");
  m.exe = {
    ...(m.exe || {}),
    [b]: { enCours: lang === "python" ? "Exécution du code Python sur ton appareil…" : "Exécution du code…" },
  };
  render();
  JN.log("code_execute", { lang });
  const fichiers = [...donnees(c)].map(([nom, data]) => ({ nom, data }));
  const r =
    lang === "python"
      ? await EXE.executerPython(code, {
          fichiers,
          onProgress: (t) => {
            if (m.exe[b] && m.exe[b].enCours) {
              m.exe[b].enCours = t;
              render();
            }
          },
        })
      : await EXE.executerJS(code);
  const ids = [];
  for (const u of r.images) {
    const id = await IMG.garder(u);
    if (id) ids.push(id);
  }
  m.exe = {
    ...(m.exe || {}),
    [b]: { ok: r.ok, sortie: r.sortie.slice(0, 8000), erreur: r.erreur, ids, imgs: r.images },
  };
  save();
  if (cur0() === c) render();
  return r;
}
