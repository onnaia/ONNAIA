// mise-en-page.js — Mise en page : mesure de l'en-tête et de la barre de saisie, clavier du
// téléphone, diagnostic de la fenêtre visible.
import * as JN from "./journal.js";
import { $ } from "./etat.js";
import { isStandalone } from "./installation.js";

// ---------- Mise en page : on mesure l'en-tête et la barre de saisie réels (toutes tailles d'écran, clavier, pièce jointe) ----------
export const racine = document.documentElement;

export function mesures() {
  const bar = document.getElementById("bar"),
    hd = document.querySelector("header");
  if (bar && bar.offsetHeight)
    racine.style.setProperty(
      "--barh",
      Math.ceil(
        document.getElementById("app").getBoundingClientRect().bottom - bar.getBoundingClientRect().top,
      ) + "px",
    );
  if (hd) racine.style.setProperty("--headh", Math.ceil(hd.getBoundingClientRect().bottom) + "px");
}

// Clavier de l'iPhone : la fenêtre visible rétrécit sans que la page le fasse ; on remonte l'app au-dessus du clavier.
function clavier() {
  const vv = window.visualViewport;
  if (!vv) return;
  const ae = document.activeElement,
    saisie = !!ae && (/^(input|textarea|select)$/i.test(ae.tagName) || ae.isContentEditable); // Journal v3.1 : quand le curseur est placé par Onnaïa (outil choisi), l'iPhone fait glisser la page vers le haut (en-tête caché,
  // barre décalée). On ramène la page en place, puis l'appli suit EXACTEMENT la partie visible de l'écran (haut et hauteur).
  if (saisie && (window.scrollY || document.documentElement.scrollTop))
    try {
      window.scrollTo(0, 0);
    } catch {}
  // Journal 3.5.1 : au retour du choix d'un fichier (vidéo), l'iPhone réduit aussi innerHeight → clavier non détecté, barre cachée dessous.
  // On garde la plus grande hauteur d'écran vue sans clavier (remise à zéro si l'écran tourne).
  if (!saisie || vv.height >= innerHeight - 40) hautPlein = Math.max(hautPlein, innerHeight);
  const kb = saisie
      ? Math.max(0, Math.round(Math.max(innerHeight, hautPlein) - vv.height - vv.offsetTop))
      : 0,
    ouvert = kb > 120;
  racine.classList.toggle("kb", ouvert);
  racine.style.setProperty("--kb", (ouvert ? kb : 0) + "px");
  racine.style.setProperty("--vvt", (ouvert ? Math.max(0, Math.round(vv.offsetTop)) : 0) + "px");
  racine.style.setProperty("--vvh", (ouvert ? Math.round(vv.height) : innerHeight) + "px");
  mesures();
  // 3.9.2 : l'iPhone dessine parfois le curseur à son ancienne place quand la barre bouge (il apparaît dans une bulle) :
  // on remet la même sélection après le déplacement, ce qui le redessine au bon endroit. Rien ne change dans le texte.
  const pos = ouvert ? kb : 0;
  if (pos !== dernierKb && ae && ae.tagName === "TEXTAREA") requestAnimationFrame(() => redessinerCurseur(ae));
  dernierKb = pos;
}

// Remet le curseur à sa place (même position, texte inchangé). Une sélection identique étant ignorée par WebKit,
// on passe par une autre position dans la même image : rien ne se voit.
export function redessinerCurseur(el) {
  if (!el || document.activeElement !== el || typeof el.setSelectionRange !== "function") return;
  try {
    const d = el.selectionStart,
      f = el.selectionEnd;
    if (!el.value) {
      el.value = " ";
      el.setSelectionRange(1, 1);
      el.value = "";
      return;
    }
    const x = d === f && d > 0 ? d - 1 : Math.min(el.value.length, f + 1);
    el.setSelectionRange(x, x);
    el.setSelectionRange(d, f);
  } catch {}
}

var hautPlein = 0,
  dernierKb = 0;

// après un choix de fichier ou un retour dans l'appli, l'iPhone n'annonce pas toujours le clavier : on remesure plusieurs fois
export function reclavier() {
  for (const d of [80, 350, 900, 1600]) setTimeout(clavier, d);
}

export function viewportDiag(tag) {
  try {
    const sa = document.getElementById("sa"),
      r = (x) => Math.round(x),
      ap = document.querySelector("#app").getBoundingClientRect(),
      bar = document.querySelector("#bar").getBoundingClientRect(),
      vv = window.visualViewport;
    JN.log("ecran", {
      tag,
      innerH: innerHeight,
      vvH: vv && r(vv.height),
      appH: r(ap.height),
      safeBottom: sa ? r(sa.getBoundingClientRect().height) : null,
      standalone: isStandalone(),
      navStandalone: navigator.standalone,
    });
  } catch {}
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherMiseEnPage() {
  // #app ne doit jamais défiler (le décor dépasse un peu) : certains navigateurs le font défiler en donnant le focus à un élément
  {
    const ap = $("#app");
    if (ap)
      ap.addEventListener(
        "scroll",
        () => {
          if (ap.scrollLeft || ap.scrollTop) {
            ap.scrollLeft = 0;
            ap.scrollTop = 0;
          }
        },
        { passive: true },
      );
  }

  addEventListener("orientationchange", () => {
    hautPlein = 0;
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) reclavier();
  });

  try {
    visualViewport.addEventListener("resize", clavier);
    visualViewport.addEventListener("scroll", clavier);
  } catch {}

  // Clavier fermé (champ quitté) : l'espace réservé disparaît même si le navigateur ne signale rien
  document.addEventListener("focusout", () => setTimeout(clavier, 60));

  document.addEventListener("focusin", () => setTimeout(clavier, 350));

  try {
    const ro = new ResizeObserver(mesures);
    ro.observe(document.getElementById("bar"));
    ro.observe(document.querySelector("header"));
  } catch {}

  mesures();

  addEventListener("resize", mesures);

  addEventListener("orientationchange", () => setTimeout(mesures, 250));

  addEventListener("pageshow", mesures);
}
