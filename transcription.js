// transcription.js — Transcription de la voix ou d'un fichier audio en texte (clé personnelle
// d'abord, relais en secours).
import { transcrirePerso } from "./onnaia-corps.mjs";
import * as MED from "./medias.js";
import { WORKER_URL } from "./config.js";
import * as JN from "./journal.js";
import { S } from "./etat.js";
import { pauseSpe, persoPour, reussiSpe } from "./pauses-ia.js";

// Transcription : la clé perso d'abord (fichier de moins de 20 Mo), puis le relais (Whisper gratuit) en secours
// Phrases que Whisper invente sur du silence (« Hello everyone, welcome to my channel », « Sous-titres réalisés par… ») : jamais gardées.
const STT_INVENTE =
  /^(?:[\s.,!…-]*(?:hello everyone,? welcome to (?:my|the) channel|welcome to my channel|thanks? (?:you )?(?:so much )?for watching|please subscribe[^.]*|like and subscribe[^.]*|sous-?titr\w*(?: réalisés?)? (?:par|by)[^.]*|merci d'avoir regardé[^.]*|abonnez-vous[^.]*|n'oubliez pas de vous abonner[^.]*|amara\.org[^.]*|transcri\w+ by [^.]*|you|yeah|hmm+|thank you(?: (?:very much|so much))?|thanks)[\s.,!…-]*)+$/i; // 3.9.1 : « Yeah! » sur un bruit de train (simulation)

// DICTÉE (3.5.1) : la voie la plus RAPIDE mesurée d'abord — Whisper de Groq par le relais (quota gratuit d’Onnaïa, séparé de celui
// des réponses) ou une clé de l'utilisateur si elle est plus rapide. Une clé jamais mesurée est essayée une fois pour connaître sa vitesse.
// Corrige aussi la 3.3 : la langue (français) et le vocabulaire de la conversation n'étaient plus transmis.
const LAT_STT = (() => {
  try {
    return S.g("lat_stt", {}) || {};
  } catch {
    return {};
  }
})();

export async function transcrireAuto(fichier, a, b) {
  const opts = a && typeof a === "object" ? a : b && typeof b === "object" ? b : {};
  const voies = [];
  // une seule voie par clé (son meilleur modèle) ; un fichier de plus de 14 Mo n'est pas envoyé entier à une clé (Gemini le refuse au-delà)
  const vuesCle = new Set();
  if (fichier && fichier.size < 14e6)
    for (const { p, m, k } of persoPour("transcription")) {
      if (vuesCle.has(p.nom)) continue;
      vuesCle.add(p.nom);
      voies.push({
        id: k,
        nom: p.nom + " · " + m,
        k,
        f: () =>
          transcrirePerso({
            url: p.url,
            apiKey: p.apiKey,
            model: m,
            fichier,
            langue: opts.langue || "",
            indice: opts.indice || "",
            fetchFn: (...x) => fetch(...x),
          }),
      });
    }
  voies.push({
    id: "relais",
    nom: "Whisper (relais Onnaïa)",
    f: () => MED.transcrire(fichier, WORKER_URL, opts),
  });
  const lat = (v) => LAT_STT[v.id] ?? (v.id === "relais" ? 900 : 1200); // sans mesure : le relais (Whisper, rapide) d'abord
  voies.sort((x, y) => lat(x) - lat(y));
  let derniere = null;
  for (const v of voies) {
    const t0 = Date.now();
    try {
      const r = await v.f(),
        texte = String(typeof r === "string" ? r : (r && r.texte) || "").trim(),
        ms = Date.now() - t0;
      LAT_STT[v.id] = Math.round(LAT_STT[v.id] != null ? LAT_STT[v.id] * 0.6 + ms * 0.4 : ms);
      try {
        S.s("lat_stt", LAT_STT);
      } catch {}
      if (texte && STT_INVENTE.test(texte)) {
        JN.log("transcription_inventee", { voie: v.nom, ms, texte: texte.slice(0, 80) });
        return { texte: "", langue: opts.langue || null, via: v.nom };
      }
      if (texte) {
        if (v.k) reussiSpe(v.k);
        JN.log("transcription_voie", { voie: v.nom, ms });
        return v.id === "relais" && r && typeof r === "object"
          ? r
          : { texte, langue: opts.langue || null, via: v.nom };
      }
      JN.log("transcription_vide", { voie: v.nom, ms });
      if (v.id === "relais") return r && typeof r === "object" ? r : { texte: "", langue: null };
    } catch (e) {
      derniere = e;
      if (v.k) pauseSpe(v.k, e);
      if (v.id !== "relais") LAT_STT[v.id] = Math.max(LAT_STT[v.id] || 0, 3000);
      JN.log("transcription_echec", {
        voie: v.nom,
        ms: Date.now() - t0,
        msg: String((e && e.message) || e).slice(0, 300),
      });
    }
  }
  if (derniere) throw derniere;
  return { texte: "", langue: null };
}
