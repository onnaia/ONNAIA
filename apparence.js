// apparence.js — Apparence : thème (Onnaïa / Acier / Neutre) et mode clair / sombre / automatique.
import { S, expert } from "./etat.js";

// ---- Apparence : thème (Onnaïa / Acier / Neutre) et mode (clair / sombre / automatique) ----
const THEMES = [
  ["onnaia", "Onnaïa", "linear-gradient(135deg,#8b5cff,#c86bff)"],
  ["acier", "Acier", "linear-gradient(135deg,#2f6fb0,#2a9d8f)"],
  ["neutre", "Neutre", "linear-gradient(135deg,#2b2b2b,#9a9a9a)"],
];

export function appliquerApparence() {
  const th = THEMES.some((x) => x[0] === S.g("theme", "onnaia")) ? S.g("theme", "onnaia") : "onnaia",
    mode = ["light", "dark", "auto"].includes(S.g("mode", "auto")) ? S.g("mode", "auto") : "auto";
  let dark = mode === "dark";
  try {
    if (mode === "auto") dark = matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {}
  const r = document.documentElement;
  r.setAttribute("data-theme", th);
  {
    const t = +S.g("taille", 1);
    r.style.setProperty("--ech", [0.9, 1, 1.12, 1.25].includes(t) ? t : 1);
  }
  r.setAttribute("data-dark", dark ? "1" : "0");
  r.classList.toggle("expert", expert()); // 3.9.0 : simple par défaut, le mode expert fait apparaître les réglages avancés
  const mt = document.querySelector('meta[name="theme-color"]');
  if (mt) {
    const c = getComputedStyle(r).getPropertyValue("--meta").trim();
    if (c) mt.setAttribute("content", c);
  }
}

export function apparenceHtml() {
  const th = S.g("theme", "onnaia"),
    mode = S.g("mode", "auto");
  return (
    '<div class="set-sub" style="margin-top:12px">Thème</div><div class="seg">' +
    THEMES.map(
      ([k, n, g]) =>
        '<button class="b2' +
        (th === k ? " pri" : "") +
        '" data-a="theme" data-k="' +
        k +
        '"><span class="dot" style="background:' +
        g +
        '"></span>' +
        n +
        "</button>",
    ).join("") +
    '</div><div class="set-sub">Mode</div><div class="seg">' +
    [
      ["light", "Clair"],
      ["dark", "Sombre"],
      ["auto", "Automatique"],
    ]
      .map(
        ([k, n]) =>
          '<button class="b2' +
          (mode === k ? " pri" : "") +
          '" data-a="modeset" data-k="' +
          k +
          '">' +
          n +
          "</button>",
      )
      .join("") +
    '</div><div class="set-note">« Auto » suit le réglage de ton téléphone.</div><div class="set-sub">Mode expert</div><div class="seg">' +
    [
      [false, "Non"],
      [true, "Oui"],
    ]
      .map(
        ([k, n]) =>
          '<button class="b2' +
          (expert() === k ? " pri" : "") +
          '" data-a="expertset" data-k="' +
          (k ? 1 : 0) +
          '">' +
          n +
          "</button>",
      )
      .join("") +
    '</div><div class="set-note">Par défaut, Onnaïa reste simple et choisit toute seule. Le mode expert fait apparaître les modes (Approfondi, Studio, Document, Vocal, Comparer), les réglages du Studio, le choix de l\'assistant sur l\'accueil et, sous chaque réponse, quelle IA a répondu et pourquoi.</div><div class="set-sub">Taille du texte</div><div class="seg">' +
    [
      [0.9, "Petit"],
      [1, "Normal"],
      [1.12, "Grand"],
      [1.25, "Très grand"],
    ]
      .map(
        ([k, n]) =>
          '<button class="b2' +
          (+S.g("taille", 1) === k ? " pri" : "") +
          '" data-a="taille" data-k="' +
          k +
          '" style="font-size:' +
          Math.round(14 * k) +
          'px">' +
          n +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherApparence() {
  try {
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (S.g("mode", "auto") === "auto") appliquerApparence();
    });
  } catch {}

  appliquerApparence();
}
