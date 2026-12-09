// equipe-ia.js — Mode Expert : composer son équipe de métiers et d'outils qu’Onnaïa peut choisir
// tout seul.
import * as MET from "./metiers.js";
import { ASSISTANTS } from "./assistants.js";
import { ic } from "./icones.js";
import * as JN from "./journal.js";
import { S, esc, toast } from "./etat.js";
import { rset } from "./reglages.js";

/* Mode expert : composer son équipe (métiers et outils qu’Onnaïa peut choisir toute seule) */
function reglagesEquipe() {
  const r = S.g("equipe", {}) || {};
  return { metiers: r.metiers || {}, skills: r.skills || {} };
}

export function blocEquipe() {
  const r = reglagesEquipe(),
    ids = [...new Set([...MET.METIERS_EQUIPE, ...MET.SKILLS.flatMap((s) => s.metiers)])],
    nomDe = (id) => (ASSISTANTS.find((a) => a.id === id) || {}).nom || id;
  return (
    '<div class="set-note">Par défaut, Onnaïa choisit toute seule le bon <b>métier</b> et le bon <b>outil</b> pour chaque demande. Ici, tu composes ton équipe : ce qui est décoché n\'est jamais choisi automatiquement. Un assistant que tu choisis toi-même reste toujours prioritaire.</div>' +
    '<div class="set-sub">Métiers</div>' +
    ids
      .map((id) => {
        const a = ASSISTANTS.find((x) => x.id === id);
        return a
          ? '<div class="set-line eq-line"><label class="sw"><input type="checkbox" data-eq-m="' +
              esc(id) +
              '" aria-label="Métier ' +
              esc(a.nom) +
              '"' +
              (MET.metierActif(id, r) ? " checked" : "") +
              '></label><span class="eq-i" aria-hidden="true">' +
              ic(a.ic || "equipe", 16) +
              "</span><b>" +
              esc(a.nom) +
              '</b><small class="h">' +
              esc(a.d || "") +
              "</small></div>"
          : "";
      })
      .join("") +
    '<div class="set-sub">Outils</div>' +
    MET.SKILLS.map(
      (s) =>
        '<div class="set-line eq-line"><label class="sw"><input type="checkbox" data-eq-s="' +
        esc(s.id) +
        '" aria-label="Outil ' +
        esc(s.nom) +
        '"' +
        (MET.skillActif(s.id, r) ? " checked" : "") +
        "></label><b>" +
        esc(s.nom) +
        '</b><small class="h">' +
        esc(s.metiers.map(nomDe).join(", ")) +
        "</small></div>",
    ).join("") +
    '<button class="b2" data-a="eqtout">Tout réactiver</button>'
  );
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherEquipeIa() {
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (!t || !t.dataset || (!t.dataset.eqM && !t.dataset.eqS)) return;
    const r = reglagesEquipe();
    if (t.dataset.eqM) r.metiers[t.dataset.eqM] = t.checked ? undefined : false;
    else r.skills[t.dataset.eqS] = t.checked ? undefined : false;
    for (const g of ["metiers", "skills"])
      for (const k of Object.keys(r[g])) if (r[g][k] !== false) delete r[g][k];
    S.s("equipe", r);
    JN.log("equipe_reglage", {
      metiers: Object.keys(r.metiers).length,
      skills: Object.keys(r.skills).length,
    });
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest('[data-a="eqtout"]')) return;
    S.s("equipe", {});
    toast("Toute l'équipe est de nouveau active");
    try {
      rset();
    } catch {}
  });
}
