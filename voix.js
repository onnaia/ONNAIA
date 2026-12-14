// voix.js — Lecture à voix haute : choix de la meilleure voix, lecture par phrases, voix des clés
// personnelles.
import * as JN from "./journal.js";
import { modelesParFonction, voixPerso } from "./onnaia-corps.mjs";
import { S, esc, st, toast } from "./etat.js";
import { plat } from "./installation.js";
import { pauseSpe } from "./pauses-ia.js";
import { rset } from "./reglages.js";
import { cur0 } from "./sauvegarde-conversations.js";

// ---- Voix : celle de l'appareil (gratuite), lue par phrases pour garder une intonation naturelle
export let ttsI = null,
  voixNom = S.g("voix", "");

// Voix françaises DE FRANCE seulement (fr-FR) : jamais le Canada (Amélie), la Belgique ou la Suisse, sauf si l'appareil n'a rien d'autre.
const voixFR = () => {
  try {
    const t = (speechSynthesis.getVoices() || []).filter((v) => /^fr/i.test(v.lang)),
      f = t.filter((v) => /^fr[-_]fr$/i.test(v.lang));
    return f.length ? f : t;
  } catch {
    return [];
  }
};

// La liste des voix arrive en retard sur iPhone : on la demande dès le démarrage, pour que la 1re phrase ait déjà la bonne voix.
// Dès que la liste arrive : on remplit le choix de voix des Réglages s'il est affiché, et on note au journal les voix trouvées (diagnostic).
let voixNotees = false;

export function majListeVoix() {
  try {
    const vs = voixTriees(),
      sel = document.getElementById("voxsel");
    if (
      sel &&
      vs.length &&
      !sel.querySelector('option[value^="com."],option:not([value=""]):not([value^="perso:"])')
    ) {
      sel.innerHTML =
        '<option value="">Voix de l\'appareil : automatique (' +
        esc(nomVoix(vs[0])) +
        ")</option>" +
        vs
          .map(
            (v) =>
              '<option value="' +
              esc(idVoix(v)) +
              '"' +
              (idVoix(v) === voixNom || v.name === voixNom ? " selected" : "") +
              ">" +
              esc(nomVoix(v)) +
              "</option>",
          )
          .join("") +
        optionsVoixPerso();
    }
    if (!voixNotees && vs.length) {
      voixNotees = true;
      const tout = speechSynthesis.getVoices() || [];
      JN.log("voix_dispo", {
        total: tout.length,
        fr_france: vs.length,
        choisie: meilleureVoix() && nomVoix(meilleureVoix()),
        liste: vs.slice(0, 8).map(nomVoix),
      });
    }
  } catch {}
}

// Dictée et conversation : la langue de l'appareil (français par défaut) et le fil de la conversation comme indice pour Whisper.
export function langueParole() {
  const l = String(navigator.language || "fr")
    .slice(0, 2)
    .toLowerCase();
  return /^[a-z]{2}$/.test(l) ? l : "fr";
}

export function indiceParole() {
  let d = "";
  try {
    const c = cur0();
    d = c
      ? c.m
          .slice(-2)
          .map((x) =>
            String(x.c || "")
              .replace(/[`*#>_]/g, " ")
              .slice(0, 150),
          )
          .join(" ")
      : "";
  } catch {}
  return ("Conversation en français avec Onnaïa, une assistante. " + d).replace(/\s+/g, " ").slice(0, 400);
}

// Qualité d'une voix d'après son nom ET son identifiant (sur iPhone : com.apple.voice.premium.fr-FR.Audrey, ...enhanced..., ...compact...).
// Premium (la plus naturelle) > de qualité (enhanced) > voix en ligne naturelles (Edge, Chrome) > voix de base ; jamais les voix robotiques.
// Les voix Siri ne sont pas proposées aux applis web par Apple.
// Qualité d'une voix sur TOUS les appareils, d'après son nom et son identifiant :
//  3 = premium / neuronale (iPhone-Mac « premium », Edge-Windows « Online (Natural) », voix « Neural »)
//  2 = très bonne (iPhone « de qualité / enhanced », Android-Chrome voix réseau Google « …-network », Chrome ordinateur « Google français »)
//  1 = correcte (voix installées sur Android, Samsung, Xiaomi : « …-local », « SMT… », moteur du téléphone)
//  0 = voix de base (iPhone « compact », anciennes voix Windows Hortense/Julie/Paul)   -1 = robotique (Eloquence, eSpeak, voix gadgets)
// Comment obtenir une voix plus naturelle, selon l'appareil
export function conseilVoix() {
  const p = plat(),
    u = navigator.userAgent || "";
  if (p === "ios")
    return "Sur iPhone et iPad, Apple ne donne aux applis web que les voix de base (les voix « premium » ou Siri téléchargées restent réservées à l'iPhone) : Onnaïa utilise la meilleure disponible.";
  if (p === "android")
    return /SamsungBrowser/.test(u)
      ? "Pour une voix plus naturelle : Paramètres → Gestion globale → Synthèse vocale → choisis <b>Services Google</b> comme moteur, puis installe les données vocales <b>Français (France)</b>. Une voix plus naturelle est souvent disponible dans <b>Chrome</b>."
      : "Pour une voix plus naturelle : Paramètres → Accessibilité (ou Gestion globale / Langue et saisie) → Synthèse vocale → moteur <b>Services Google</b> → installe les données vocales <b>Français (France)</b>, version haute qualité.";
  if (/Edg\//.test(u))
    return "Sur Edge, les voix « Online (Natural) » sont les plus naturelles : Onnaïa les choisit seule.";
  if (/Mac/.test(u))
    return "Sur Mac : Réglages Système → Accessibilité → Contenu énoncé → Voix du système → Gérer les voix → Français (France) → télécharge <b>Audrey (premium)</b>.";
  return "Sur ordinateur, <b>Edge</b> et <b>Chrome</b> proposent des voix françaises plus naturelles que les autres navigateurs.";
}

function qualiteVoix(v) {
  const t = (v.name + " " + (v.voiceURI || "")).toLowerCase();
  if (
    /eloquence|espeak|grandma|grandpa|grand-m|grand-p|jacques|eddy|flo\b|reed|rocko|sandy|shelley|bahh|bells|boing|bubbles|cellos|wobble|zarvox|trinoids|whisper|organ|bad news|good news|jester|superstar|albert|fred|junior|ralph|kathy/.test(
      t,
    )
  )
    return -1;
  if (/premium|neural|natural|wavenet|studio|journey/.test(t)) return 3;
  if (/enhanced|qualit|amélior|ameliore|network|réseau|reseau|online|google/.test(t)) return 2;
  if (/compact|hortense|julie|paul|microsoft (hortense|julie|paul)/.test(t)) return 0;
  return 1;
}

function noteVoix(v) {
  const t = (v.name + " " + (v.voiceURI || "")).toLowerCase();
  // Onnaïa a une voix féminine : on choisit d'abord une voix française féminine ; les voix masculines restent sélectionnables à la main dans les Réglages.
  const feminine = /audrey|aur[ée]lie|am[ée]lie|marie|virginie|julie|c[ée]line|chantal|l[ée]a|sophie|charlotte|val[ée]rie|denise|vivienne|eloise/.test(t);
  const masculine = /thomas|paul|nicolas|mathieu|mathias|henri|r[ée]mi|r[ée]my|daniel|guillaume|yannick/.test(t);
  return (
    qualiteVoix(v) * 20 +
    (feminine ? 30 : masculine ? -30 : 0) +
    (/audrey/.test(t) ? 3 : 0) +
    (/fr[-_]fr/i.test(v.lang) ? 2 : -40) +
    (v.localService === false ? 1 : 0)
  );
}

export const nomVoix = (v) =>
  v.name.replace(/\s*\((premium|enhanced|de qualité|améliorée?)\)\s*/i, "") +
  ({ 3: " (premium ★)", 2: " (de qualité)", 0: " (voix de base)", "-1": " (robotique)" }[qualiteVoix(v)] ||
    "");

export const idVoix = (v) => v.voiceURI || v.name;

export function voixTriees() {
  return [...voixFR()].sort((x, y) => noteVoix(y) - noteVoix(x));
}

export function meilleureVoix() {
  const vs = voixTriees();
  if (!vs.length) return null;
  if (voixNom) {
    const p = vs.find((v) => idVoix(v) === voixNom) || vs.find((v) => v.name === voixNom);
    if (p) return p;
  }
  return vs[0];
}

export function pourLire(t) {
  return String(t || "")
    .replace(/```[\s\S]*?```/g, " (voir le code à l'écran) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[\d{1,2}\]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, "")
    .replace(/^\s*\|(.*)\|\s*$/gm, "$1")
    .replace(/\s*\|\s*/g, ", ")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s*/gm, "")
    .replace(/^\s*[-*+•]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/(\*\*|__|\*|_|~~)(.+?)\1/g, "$2")
    .replace(/\p{Extended_Pictographic}|️/gu, "")
    .replace(/\s*\n{2,}/g, ".\n")
    .replace(/([^.!?…:;,])\n/g, "$1,\n")
    .replace(/\n{2,}/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ +([,.])/g, "$1")
    .replace(/([.,])\s*[.,]/g, "$1")
    .trim();
}

export function phrases(t) {
  const ph = t.match(/[^.!?;:]+[.!?;:]*/g) || [t],
    out = [];
  let cur = "";
  for (const p of ph) {
    if ((cur + p).length > 230 && cur) {
      out.push(cur.trim());
      cur = p;
    } else cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// Voix d'une clé perso (au choix dans Réglages → Voix, jamais imposée : elle coûte un peu sur le compte de la clé).
let audioPerso = null;

function arretVoix() {
  try {
    speechSynthesis.cancel();
  } catch {}
  try {
    if (audioPerso) {
      audioPerso.pause();
      audioPerso = null;
    }
  } catch {}
}

export function voixPersoChoisie() {
  if (!/^perso:/.test(voixNom || "")) return null;
  const [nom, m] = voixNom.slice(6).split("|");
  const p = (st.perso || []).find((x) => x && x.nom === nom && x.actif !== false && x.apiKey);
  return p && m ? { p, m, k: p.nom + "|voix|" + m } : null;
}

export function optionsVoixPerso() {
  const l = [];
  for (const p of st.perso || []) {
    if (!p || p.actif === false || !p.apiKey) continue;
    for (const m of (modelesParFonction(p.ids || []).voix || []).slice(0, 3))
      l.push(
        '<option value="' +
          esc("perso:" + p.nom + "|" + m) +
          '"' +
          (voixNom === "perso:" + p.nom + "|" + m ? " selected" : "") +
          ">Voix de ta clé " +
          esc(p.nom) +
          " (" +
          esc(m) +
          ")</option>",
      );
  }
  return l.join("");
}

// Lit une suite de phrases avec la voix de la clé : chaque phrase est demandée pendant que la précédente est lue. -> {demarre}
export async function parlerPerso(ph, { signal } = {}) {
  const v = voixPersoChoisie();
  if (!v) return null;
  let demarre = false;
  try {
    let suivant = voixPerso({
      url: v.p.url,
      apiKey: v.p.apiKey,
      model: v.m,
      texte: ph[0],
      fetchFn: (...x) => fetch(...x),
    });
    for (let i = 0; i < ph.length; i++) {
      if (signal && signal.aborted) break;
      const blob = await suivant;
      if (i + 1 < ph.length)
        suivant = voixPerso({
          url: v.p.url,
          apiKey: v.p.apiKey,
          model: v.m,
          texte: ph[i + 1],
          fetchFn: (...x) => fetch(...x),
        });
      await new Promise((ok) => {
        const au = new Audio(URL.createObjectURL(blob));
        audioPerso = au;
        au.onended = ok;
        au.onerror = ok;
        if (signal)
          signal.addEventListener(
            "abort",
            () => {
              try {
                au.pause();
              } catch {}
              ok();
            },
            { once: true },
          );
        au.play()
          .then(() => {
            demarre = true;
          })
          .catch(ok);
      });
    }
    return { demarre };
  } catch (e) {
    pauseSpe(v.k, e);
    JN.log("tts", { etat: "erreur_perso", msg: String((e && e.message) || e).slice(0, 100) });
    return demarre ? { demarre } : null;
  }
}

function lireAppareil(txt) {
  if (!("speechSynthesis" in window)) {
    toast("Lecture vocale indisponible");
    return;
  }
  const v = meilleureVoix(),
    ph = phrases(pourLire(txt).slice(0, 5000));
  ph.forEach((ch, i) => {
    const u = new SpeechSynthesisUtterance(ch);
    u.lang = (v && v.lang) || "fr-FR";
    if (v) u.voice = v;
    u.rate = 1;
    u.pitch = 1;
    u.volume = 1;
    if (i === ph.length - 1)
      u.onend = () => {
        if (ttsI === txt) ttsI = null;
      };
    window.speechSynthesis.speak(u);
  });
  JN.log("tts", { etat: "start", moteur: "appareil", voix: v && v.name });
}

export function lire(txt) {
  const meme = ttsI === txt;
  arretVoix();
  if (meme) {
    ttsI = null;
    JN.log("tts", { etat: "stop" });
    return;
  }
  ttsI = txt;
  if (voixPersoChoisie()) {
    JN.log("tts", { etat: "start", moteur: "perso" });
    parlerPerso(phrases(pourLire(txt).slice(0, 5000))).then((r) => {
      if (!r && ttsI === txt) lireAppareil(txt);
      else if (ttsI === txt) ttsI = null;
    });
    return;
  }
  lireAppareil(txt);
}

export function definirVoixNom(valeur) {
  return (voixNom = valeur);
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherVoix() {
  try {
    speechSynthesis.getVoices();
    speechSynthesis.addEventListener("voiceschanged", majListeVoix);
    setTimeout(majListeVoix, 1500);
    setTimeout(majListeVoix, 5000);
  } catch {}

  if ("speechSynthesis" in window)
    speechSynthesis.onvoiceschanged = () => {
      if (document.querySelector("#v-set.on")) rset();
    };
}
