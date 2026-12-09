// menus.js — Ouverture et fermeture des menus déroulants.
import { $ } from "./etat.js";

export function basculerMenu(b) {
  const mm = b.parentElement.querySelector(".mmenu"),
    ouvrir = mm.hidden;
  fermerMenus();
  if (!ouvrir) return;
  {
    const sc = b.closest("#msgs,#v-hist");
    basculerMenu.pos = sc ? { el: sc, top: sc.scrollTop } : null;
  }
  mm.hidden = false;
  b.setAttribute("aria-expanded", "true");
  const r = b.getBoundingClientRect(),
    w = mm.offsetWidth,
    h = mm.offsetHeight;
  mm.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px";
  mm.style.top =
    Math.max(8, Math.min(r.top > innerHeight / 2 ? r.top - h - 6 : r.bottom + 6, innerHeight - h - 8)) + "px";
  const p = mm.querySelector("button");
  if (p) p.focus();
}

export function fermerMenus() {
  for (const x of document.querySelectorAll(".mmenu:not([hidden])")) {
    x.hidden = true;
    const bt = x.parentElement.querySelector('[data-a="plus"]');
    if (bt) bt.setAttribute("aria-expanded", "false");
  }
}

const fermerSiDefile = (e) => {
  const el = e.currentTarget,
    o = basculerMenu.pos;
  if (!o || o.el !== el || Math.abs(el.scrollTop - o.top) > 40) fermerMenus();
};

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherMenus() {
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".mplus")) fermerMenus();
  }); // Un vrai défilement ferme le menu ; un petit mouvement du doigt, non.

  $("#msgs").addEventListener("scroll", fermerSiDefile, { passive: true });

  $("#v-hist").addEventListener("scroll", fermerSiDefile, { passive: true });

  addEventListener("resize", fermerMenus);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") fermerMenus();
  });
}
