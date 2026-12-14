// calculs-locaux.js — Outils locaux et gratuits, sans IA : calculs, conversions d'unités, heure
// dans le monde, météo, devises, dates. Utilisés avant tout appel à une IA.
import * as JN from "./journal.js";
import { fx, norm, num } from "./etat.js";
import { dureeTexte, minuteur } from "./minuteurs.js";
import { nx } from "./moteur-ia.js";

const U = {
  km: ["l", 1000],
  m: ["l", 1],
  cm: ["l", 0.01],
  mm: ["l", 0.001],
  mi: ["l", 1609.344],
  miles: ["l", 1609.344],
  ft: ["l", 0.3048],
  pieds: ["l", 0.3048],
  kg: ["m", 1],
  g: ["m", 0.001],
  lb: ["m", 0.45359237],
  livres: ["m", 0.45359237],
  l: ["v", 1],
  ml: ["v", 0.001],
  gal: ["v", 3.785411784],
  c: ["t"],
  celsius: ["t"],
  f: ["t"],
  fahrenheit: ["t"],
  kmh: ["s", 1],
  mph: ["s", 1.609344],
};

const CITY = {
  paris: "Europe/Paris",
  londres: "Europe/London",
  berlin: "Europe/Berlin",
  madrid: "Europe/Madrid",
  rome: "Europe/Rome",
  moscou: "Europe/Moscow",
  istanbul: "Europe/Istanbul",
  casablanca: "Africa/Casablanca",
  alger: "Africa/Algiers",
  tunis: "Africa/Tunis",
  dakar: "Africa/Dakar",
  abidjan: "Africa/Abidjan",
  lagos: "Africa/Lagos",
  "le caire": "Africa/Cairo",
  dubai: "Asia/Dubai",
  tokyo: "Asia/Tokyo",
  pekin: "Asia/Shanghai",
  shanghai: "Asia/Shanghai",
  seoul: "Asia/Seoul",
  bangkok: "Asia/Bangkok",
  delhi: "Asia/Kolkata",
  sydney: "Australia/Sydney",
  "new york": "America/New_York",
  montreal: "America/Toronto",
  chicago: "America/Chicago",
  "los angeles": "America/Los_Angeles",
  "sao paulo": "America/Sao_Paulo",
  mexico: "America/Mexico_City",
};

const wc = (c) =>
  c == null
    ? "conditions inconnues"
    : c === 0
      ? "ciel dégagé"
      : c === 1
        ? "plutôt dégagé"
        : c === 2
          ? "partiellement nuageux"
          : c === 3
            ? "couvert"
            : c < 50
              ? "brouillard"
              : c < 60
                ? "bruine"
                : c < 70
                  ? "pluie"
                  : c < 80
                    ? "neige"
                    : c < 85
                      ? "averses"
                      : c < 95
                        ? "averses de neige"
                        : "orage";

const fd = (d) =>
  d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const J = async (u, ms = 6000) => {
  const a = new AbortController(),
    t = setTimeout(() => a.abort(), ms);
  try {
    const r = await fetch(u, { signal: a.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
};

// Devises (taux de la Banque centrale européenne via Frankfurter, gratuit, sans clé)
const DEV = {
  euro: "EUR",
  euros: "EUR",
  eur: "EUR",
  "€": "EUR",
  dollar: "USD",
  dollars: "USD",
  usd: "USD",
  $: "USD",
  gbp: "GBP",
  "£": "GBP",
  yen: "JPY",
  yens: "JPY",
  jpy: "JPY",
  chf: "CHF",
  cad: "CAD",
  aud: "AUD",
  cny: "CNY",
  yuan: "CNY",
  yuans: "CNY",
  inr: "INR",
  roupie: "INR",
  roupies: "INR",
  brl: "BRL",
  real: "BRL",
  reais: "BRL",
  mxn: "MXN",
  sek: "SEK",
  nok: "NOK",
  dkk: "DKK",
  pln: "PLN",
  zloty: "PLN",
  zlotys: "PLN",
  czk: "CZK",
  huf: "HUF",
  forint: "HUF",
  forints: "HUF",
  ron: "RON",
  try: "TRY",
  krw: "KRW",
  won: "KRW",
  wons: "KRW",
  zar: "ZAR",
  rand: "ZAR",
  sgd: "SGD",
  hkd: "HKD",
  nzd: "NZD",
  ils: "ILS",
  shekel: "ILS",
  shekels: "ILS",
  thb: "THB",
  baht: "THB",
  idr: "IDR",
  php: "PHP",
  myr: "MYR",
  isk: "ISK",
};

const devise = (s) => {
  s = String(s || "")
    .trim()
    .replace(/^(?:l |le |la |les |des |en )/, "");
  if (/^livres? sterling$/.test(s)) return "GBP";
  if (/^francs? suisses?$/.test(s)) return "CHF";
  if (/^dollars? canadiens?$/.test(s)) return "CAD";
  if (/^dollars? australiens?$/.test(s)) return "AUD";
  return DEV[s] || null;
};

const nbFr = (x) => x.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

async function meteo(ville, demain = false) {
  if (!navigator.onLine) return "🌤️ Pas de connexion : je ne peux pas consulter la météo pour le moment.";
  try {
    const g = await J(
      "https://geocoding-api.open-meteo.com/v1/search?count=1&language=fr&format=json&name=" +
        encodeURIComponent(ville),
    );
    const p = g && g.results && g.results[0];
    if (!p) return "🌤️ Je ne trouve pas la ville « " + ville + " ». Vérifie l'orthographe.";
    const d = await J(
      "https://api.open-meteo.com/v1/forecast?latitude=" +
        p.latitude +
        "&longitude=" +
        p.longitude +
        "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m&daily=weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max&forecast_days=2&timezone=auto",
    );
    const c = d && d.current,
      dy = d && d.daily;
    if (!c) throw new Error("vide");
    const lieu =
      p.name +
      (p.admin1 && p.admin1 !== p.name ? ", " + p.admin1 : "") +
      (p.country ? " (" + p.country + ")" : "");
    const jour = (i, nom) =>
      dy && dy.temperature_2m_min && dy.temperature_2m_min[i] != null
        ? nom +
          " : " +
          (i ? wc(dy.weather_code[i]) + ", " : "") +
          "de " +
          Math.round(dy.temperature_2m_min[i]) +
          " à " +
          Math.round(dy.temperature_2m_max[i]) +
          " °C" +
          (dy.precipitation_probability_max && dy.precipitation_probability_max[i] != null
            ? ", risque de pluie " + dy.precipitation_probability_max[i] + " %"
            : "") +
          "."
        : "";
    let t =
      "🌤️ **Météo à " +
      lieu +
      "** : " +
      wc(c.weather_code) +
      ", **" +
      Math.round(c.temperature_2m) +
      " °C** (ressenti " +
      Math.round(c.apparent_temperature) +
      " °C), vent " +
      Math.round(c.wind_speed_10m) +
      " km/h, humidité " +
      Math.round(c.relative_humidity_2m) +
      " %.";
    const a = jour(0, "Aujourd'hui"),
      b = jour(1, "**Demain**");
    if (a) t += "\n" + a;
    if (demain && b) t += "\n" + b;
    return t + "\n\n_Source : Open-Meteo._";
  } catch (e) {
    JN.log("meteo_erreur", { msg: String((e && e.message) || e).slice(0, 80) });
    return "🌤️ Je n'arrive pas à obtenir la météo pour le moment. Réessaie dans quelques instants.";
  }
}

async function change(x, de, vers) {
  if (!navigator.onLine)
    return "💱 Pas de connexion : je ne peux pas consulter les taux de change pour le moment.";
  if (de === vers) return "💱 **" + nbFr(x) + " " + de + " = " + nbFr(x) + " " + vers + "**";
  try {
    const d = await J("https://api.frankfurter.app/latest?from=" + de + "&to=" + vers);
    const r = d && d.rates && d.rates[vers];
    if (typeof r !== "number") throw new Error("taux absent");
    return (
      "💱 **" +
      nbFr(x) +
      " " +
      de +
      " = " +
      nbFr(x * r) +
      " " +
      vers +
      "**\n_Taux de la Banque centrale européenne" +
      (d.date && !isNaN(new Date(d.date + "T12:00:00"))
        ? " du " + new Date(d.date + "T12:00:00").toLocaleDateString("fr-FR")
        : "") +
      " (Frankfurter). Les banques appliquent souvent un taux un peu moins favorable._"
    );
  } catch (e) {
    JN.log("change_erreur", { msg: String((e && e.message) || e).slice(0, 80) });
    return "💱 Je n'arrive pas à obtenir ce taux de change pour le moment (devise non prise en charge ou service indisponible).";
  }
}

function joursAvant(nom, mois, jour) {
  const now = new Date(),
    a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let c = new Date(now.getFullYear(), mois, jour);
  if (c < a) c = new Date(now.getFullYear() + 1, mois, jour);
  const k = Math.round((c - a) / 864e5);
  return k === 0
    ? "🎉 C'est aujourd'hui, " + nom + " !"
    : "⏳ Il reste **" + k + " jour" + (k > 1 ? "s" : "") + "** avant " + nom + " (" + fd(c) + ").";
}

export async function local(raw) {
  const n = norm(raw),
    now = new Date();
  let m;
  {
    const c = n.match(
      /^combien (?:de |d )(\p{L}+) (?:dans|en|font|fait|ca fait|pour|y a t il dans|il y a dans) (\d+(?:[.,]\d+)?) ?(\p{L}+)\s*\??$/u,
    );
    if (c && !/^(jours?|heures?|minutes?|secondes?|semaines?|mois|ans?)$/.test(c[1])) {
      const r = await local(c[2] + " " + c[3] + " en " + c[1]);
      if (r) return r;
    }
  }
  if ((m = n.match(/^(bonjour|salut|hello|coucou|bonsoir|hey|cc)( onnaia)?\s*[!.?]*$/)))
    return (
      (now.getHours() < 18 ? "Bonjour" : "Bonsoir") +
      " ! Je suis ONNAÏA 👋 Pose-moi une question ou écris **aide**."
    );
  if (/^(merci|merci beaucoup|thanks)( onnaia)?\s*[!.]*$/.test(n)) return "Avec plaisir ! 😊";
  if (/^(qui es[- ]tu|tu es qui|presente[- ]toi)\??$/.test(n))
    return "Je suis **ONNAÏA**, une assistante qui choisit pour chaque demande la meilleure IA disponible (qualité d'abord, puis rapidité), et qui sait aussi agir : minuteurs, mails, rendez-vous, mini-applis.";
  if (/^(aide|help|commandes|que (sais|peux)[- ]tu faire)\s*\??$/.test(n))
    return "**Comment marche Onnaïa** : pour chaque demande, Onnaïa choisit elle-même la meilleure IA disponible (qualité d'abord, puis rapidité) et passe à une autre si elle traîne ou tombe en panne.\n**Ce qu'elle sait faire** : questions, explications, rédaction, code, traduction, résumés, analyse de fichiers et de photos (📎), images (`génère une image d'un chat sur une plage`), pages web et vidéos YouTube (colle l'adresse), météo, taux de change, minuteurs, mails, SMS, rendez-vous, mini-applis (jeux, quiz, outils), recherche approfondie.\n**Mode Local** (bouton + → Mode Local, aussi activé automatiquement sans connexion) : calculs, conversions, heure, dates, dés, mot de passe, minuteurs, sans aucune IA.\nÉcris « que sais-tu de moi » pour voir ce que je retiens.";
  if (
    (m = n.match(
      /^(?:(?:quelle est |donne(?:[- ]moi)? |c est quoi )?la meteo|meteo|quel temps (?:fait[- ]il|il fait|va[- ]t[- ]il faire|fera[- ]t[- ]il)|il fait quel temps)((?: (?:a|au|aux|en|pour|sur|de|dans|du|des|d))? .*)?\s*[?!.]*$/,
    ))
  ) {
    const TEMPS =
      /\b(?:aujourd hui|maintenant|actuellement|en ce moment|ce matin|cet apres[- ]midi|ce soir|demain)\b/g;
    const dem = /\bdemain\b/.test(m[1] || "");
    if (
      /^\s*pour (?!aller a|aller au|aller en)/.test(m[1] || "") &&
      !/^\s*pour (?:[a-z-]+ ){0,2}(?:a|au|en|sur) /.test(m[1] || "")
    )
      return null;
    let v = String(m[1] || "")
      .replace(TEMPS, " ")
      .replace(/[?!.]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^(?:a|au|aux|en|pour|sur|de|dans|du|des|d)\s+/, "")
      .trim();
    if (!v) {
      const k = (nx.memoires || []).find((x) => /habite|vis /i.test(x.texte || ""));
      const mv = k && String(k.texte).match(/(?:habite|vis)\s+(?:à|a|au|en|aux|dans)\s+([^.,;!?]+)/i);
      if (mv) v = mv[1].trim();
    }
    if (!v) return "🌤️ Pour quelle ville ? Écris par exemple « météo Lyon ».";
    if (v.split(" ").length <= 4 && !/\b(?:semaine|mois|annee|week[- ]end|pour|cuisson|jours?)\b/.test(v))
      return await meteo(v, dem);
  }
  if (
    (m = n.match(
      /^(?:convertis(?:[- ]moi)?|convertir|combien (?:font|fait|vaut|valent))?\s*(\d+(?:[.,]\d+)?)\s*(euros?|eur|€|dollars?(?: canadiens?| australiens?)?|usd|\$|livres? sterling|gbp|£|yens?|jpy|francs? suisses?|chf|[a-z]{3}|yuans?|roupies?|wons?|forints?|zlotys?|shekels?|baht|rand|reais|real)\s+(?:en|to|vers|=)\s+(?:l |le |la |les |des )?(euros?|eur|€|dollars?(?: canadiens?| australiens?)?|usd|\$|livres? sterling|gbp|£|yens?|jpy|francs? suisses?|chf|[a-z]{3}|yuans?|roupies?|wons?|forints?|zlotys?|shekels?|baht|rand|reais|real)\s*\??$/,
    ))
  ) {
    const de = devise(m[2]),
      vers = devise(m[3]);
    if (de && vers) return await change(num(m[1]), de, vers);
  }
  if ((m = raw.trim().match(/^compte(?:r)? (?:les )?mots\s*:?\s*([\s\S]+)$/i))) {
    const t = m[1].trim(),
      mots = (t.match(/[^\s]+/g) || []).length;
    return (
      "📝 **" +
      mots +
      " mot" +
      (mots > 1 ? "s" : "") +
      "**, " +
      t.length +
      " caractères (" +
      t.replace(/\s/g, "").length +
      " sans les espaces)."
    );
  }
  if (
    /^combien (?:de jours |de temps )?(?:reste[- ]t[- ]il |il reste |jusqu )?(?:avant|a|jusqu a) noel\s*\??$/.test(
      n,
    ) ||
    /^(?:dans )?combien de jours (?:avant |jusqu a )?noel\s*\??$/.test(n)
  )
    return joursAvant("Noël", 11, 25);
  if (
    /^combien (?:de jours |de temps )?(?:reste[- ]t[- ]il |il reste )?(?:avant|jusqu a) (?:le )?(?:nouvel an|jour de l an|1er janvier)\s*\??$/.test(
      n,
    )
  )
    return joursAvant("le Nouvel An", 0, 1);
  if (
    // 3.9.1 : « Et maintenant, quelle heure est-il ? », « dis-moi l'heure stp » sont aussi compris (simulation)
    /^(?:(?:et )?(?:maintenant|alors|du coup|bon|ok|dis(?:[- ]moi)?|stp|s il te plait)[ ,]+)*(quel(?:le)? heure (?:est[- ]il|il est|c est|qu il est)|il est quel(?:le)? heure|t as l heure|tu as l heure|l heure)(?: (?:stp|s il te plait|maintenant))?\??$/.test(
      n.replace(/[\s,]*[?!.]+$/, ""), // « est-il ? » : l'espace avant le point d'interrogation empêchait la réponse
    )
  )
    return (
      "Il est **" +
      now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) +
      "** (" +
      fd(now) +
      ")."
    );
  if ((m = n.match(/^(?:quelle heure est[- ]il|il est quelle heure) (?:a|au|en) (.+?)\??$/))) {
    const z = CITY[m[1].trim()];
    if (z)
      return (
        "À **" +
        m[1].trim().replace(/(^|[\s-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase()) +
        "** il est **" +
        now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: z }) +
        "**."
      );
  }
  if (
    /^(quel jour (sommes|est)[- ]nous|on est quel jour|on est le combien|quelle est la date( d aujourd hui)?|c est quoi la date( d aujourd hui)?|la date( d aujourd hui)?|date d aujourd hui|quelle date sommes[- ]nous|quelle date on est|on est quelle date|quel jour on est|quel jour sommes[- ]nous aujourd hui)\??$/.test(
      n,
    )
  )
    return "Nous sommes le **" + fd(now) + "**.";
  if ((m = n.match(/^dans (\d+) (jours?|semaines?|mois|ans?)\??$/))) {
    const d = new Date(),
      k = +m[1];
    /^jour/.test(m[2])
      ? d.setDate(d.getDate() + k)
      : /^sem/.test(m[2])
        ? d.setDate(d.getDate() + 7 * k)
        : m[2] === "mois"
          ? d.setMonth(d.getMonth() + k)
          : d.setFullYear(d.getFullYear() + k);
    return "📅 Dans " + m[1] + " " + m[2] + ", nous serons le **" + fd(d) + "**.";
  }
  if (
    (m =
      n.match(
        /^(?:(?:lance|mets|demarre|programme|regle|met)(?:[- ]moi)? )?(?:un |une )?(?:minuteur|minuterie|timer|compte a rebours)(?: de| pour| dans)? ?(.*)$/,
      ) || (m = n.match(/^(?:rappelle|previens|alerte|reveille)[- ]moi dans (.+)$/)))
  ) {
    const r = minuteur(m[1] || "", raw);
    if (r) return r;
  }
  // Minuteur demandé avec une faute ou autrement (« mais un minuteur de 10 s », « tu peux me mettre un timer de 5 min stp », « rapelle moi dans 10 min »),
  // mais jamais pour une phrase qui parle d'un minuteur existant (« mon minuteur sonne mal », « j'ai acheté un minuteur de 10 min »)
  {
    const k = n.match(
        /^(.*?)\b(?:minuteurs?|minuterie|minutteur|minuteru|minutur|minuter|minutreur|timer|timeur|compte a rebours?|decompte)\b(.*)$/,
      ),
      r2 =
        !k &&
        n.match(
          /^(?:.*?\b)?(?:rap+el+e?s?|rapel|previens|prevenir|alerte|reveil+e?|sonne)[- ]?moi (?:dans|d ici) (.+)$/,
        );
    const av = k ? k[1] : "",
      arg = k ? k[2] : r2 ? r2[1] : "";
    if (
      (k || r2) &&
      !/\b(mon|ma|ton|ta|son|sa|notre|votre|leur|le|la|ce|cet|cette|du)\s*$/.test(av) &&
      !/\b(achete|acheter|achat|offert|offrir|casse|marche|fonctionne|explique|comment|pourquoi|quel|quelle|c est quoi|qu est ce|j ai|il y a|c etait|avais)\b/.test(
        av,
      ) &&
      !(/\?\s*$/.test(n) && !/\b(peux|pourrais|veux)[- ]?tu\b|\btu (?:peux|pourrais)\b/.test(n))
    ) {
      const a2 = arg
        .replace(/^\s*(?:de|d|pour|dans|sur|a|en)\s+/, "")
        .replace(/\s*(?:stp|svp|s il te plait|s il vous plait|merci|please)\s*[.!]*$/, "");
      if (dureeTexte(a2)) {
        const r = minuteur(a2, raw);
        if (r) return r;
      }
    }
  }
  if (/^(pile ou face|lance une piece)\??$/.test(n))
    return "🪙 **" + (Math.random() < 0.5 ? "Pile" : "Face") + "** !";
  if ((m = n.match(/^(?:lance|jette|roule) (?:un )?des? ?(?:a )?(\d+)? ?(?:faces)?\??$/))) {
    const f = Math.max(2, +m[1] || 6);
    return "🎲 Dé à " + f + " faces : **" + (1 + Math.floor(Math.random() * f)) + "**";
  }
  if (
    (m = n.match(
      /^(?:genere|cree|creer|donne)(?:[- ]moi)? un (?:mot de passe|mdp)(?: de (\d+) caracteres)?\??$/,
    ))
  ) {
    const L2 = Math.min(64, Math.max(8, +m[1] || 16)),
      cs = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*";
    let p = "";
    for (const v of crypto.getRandomValues(new Uint32Array(L2))) p += cs[v % cs.length];
    return "🔐 Mot de passe :\n\n`" + p + "`";
  }
  if ((m = n.match(/^(\d+(?:[.,]\d+)?)\s*%\s*de\s*(\d+(?:[.,]\d+)?)\??$/)))
    return "**" + m[1] + " % de " + m[2] + " = " + fx((num(m[1]) * num(m[2])) / 100) + "**";
  if (
    /^[\d\s+\-*/().,^%x×÷]+$/.test(n) &&
    /\d/.test(n) &&
    /[+\-*/^x×÷]/.test(n) &&
    !/^\d{4}-\d{2}-\d{2}$/.test(n) &&
    !/^\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}$/.test(n.trim()) &&
    !/^0\d[\d\s.-]{6,}$/.test(n.trim())
  ) {
    const e = n
      .replace(/,/g, ".")
      .replace(/[x×]/g, "*")
      .replace(/÷/g, "/")
      .replace(/\^/g, "**")
      .replace(/%/g, "/100");
    if (/^[\d\s+\-*/().]+$/.test(e))
      try {
        const v = Function('"use strict";return(' + e + ")")();
        if (typeof v === "number" && isFinite(v)) return "**" + raw.trim() + " = " + fx(v) + "**";
      } catch {}
  }
  if (
    (m = n
      .replace(/km\/h/g, "kmh")
      .replace(/^(?:convertis(?:[- ]moi)?|convertir|combien (?:font|fait))\s+/, "")
      .replace(/\s*°\s*/g, " ")
      .replace(/\bdegres?\s+/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .match(/^(-?\d+(?:[.,]\d+)?)\s*([a-z]+)\s+(?:en|to|vers)\s+([a-z]+)\s*\??$/))
  ) {
    const A = U[m[2]],
      B = U[m[3]],
      x = num(m[1]);
    if (A && B && A[0] === B[0]) {
      let r;
      if (A[0] === "t") {
        const f = /^f/.test(m[2]),
          g = /^f/.test(m[3]);
        r = f === g ? x : f ? ((x - 32) * 5) / 9 : (x * 9) / 5 + 32;
      } else r = (x * A[1]) / B[1];
      const lu = (u) => (A[0] === "t" ? (/^f/.test(u) ? "°F" : "°C") : u);
      return (
        (A[0] === "t" ? "🌡️ **" : "📏 **") +
        String(x).replace(".", ",") +
        " " +
        lu(m[2]) +
        " = " +
        String(fx(r)).replace(".", ",") +
        " " +
        lu(m[3]) +
        "**"
      );
    }
  }
  return null;
}
