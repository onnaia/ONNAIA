// sacoche.js — La sacoche d'outils (OnnaiaSacoche) : outils locaux accrochés au corps (calculs,
// texte, données), rangés dans leur propre compartiment.
import {
  base64Decode,
  base64Encode,
  calculerRegleDeTrois,
  choixAleatoire,
  convertirUnite,
  couleurComplementaire,
  estPalindrome,
  extraireEmailsUrlsNombres,
  factorielle,
  formaterDateFr,
  genererMotDePasse,
  genererUUID,
  hexVersRgb,
  medianeListe,
  moyenneListe,
  nettoyerTexteBrut,
  parseDateFr,
  pgcd,
  pileOuFace,
  ppcm,
  rgbVersHex,
  sansAccents,
  slugifier,
  statsTexte,
  tirerDe,
} from "./outils-locaux.js";
import { normTxt } from "./utilitaires-texte.js";

export class OnnaiaSacoche {
  constructor(corps = null) {
    this.corps = corps;
  }
  // --- 1. Calculateur & conversions ---
  calculsConversions({ texte = "", comprehension = null } = {}) {
    const n = normTxt(texte);
    const mConvTemp = n.match(
      /(?:convertis?|convertir|converti)\s+(\d+(?:[.,]\d+)?)\s*degres?\s*(celsius|fahrenheit|kelvin)\s+en\s*(?:degres?\s*)?(celsius|fahrenheit|kelvin)/,
    );
    if (mConvTemp) {
      const convT = convertirUnite(mConvTemp[1].replace(",", "."), mConvTemp[2], mConvTemp[3]);
      if (convT) {
        const noms = { c: "Celsius", f: "Fahrenheit", k: "Kelvin" };
        return {
          traite: true,
          outil: "calculsConversions",
          texte: `${mConvTemp[1]} °${convT.de.toUpperCase()} = ${convT.resultat} °${convT.vers.toUpperCase()} (${noms[convT.de] || convT.de} → ${noms[convT.vers] || convT.vers}).`,
          details: convT,
        };
      }
    }
    // Conversion : "convertis 5 km en m", "5 km en miles ?", "convertir 2 kg en g"
    const mConv =
      n.match(/(?:convertis?|convertir|converti)\s+(\d+(?:[.,]\d+)?)\s*([a-zà-ÿ]+)\s+en\s+([a-zà-ÿ]+)/) ||
      n.match(/(\d+(?:[.,]\d+)?)\s*([a-zà-ÿ]+)\s+en\s+([a-zà-ÿ]+)\s*\?/);
    if (mConv) {
      const conv = convertirUnite(mConv[1].replace(",", "."), mConv[2], mConv[3]);
      if (conv)
        return {
          traite: true,
          outil: "calculsConversions",
          texte: `${mConv[1]} ${conv.de} = ${conv.resultat} ${conv.vers}.`,
          details: conv,
        };
      return {
        traite: false,
        outil: "calculsConversions",
        raison:
          "Conversion inconnue : " +
          mConv[2] +
          " -> " +
          mConv[3] +
          ". Familles supportées : longueurs, masses, températures, durées, volumes, octets.",
      };
    }
    // Règle de trois : "si 4 pommes coûtent 6, combien pour 10 ?" / "règle de trois : 4 -> 6, 10 -> ?"
    if (/regle de trois|produit en croix/.test(n)) {
      const nums = [...n.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => Number(m[1].replace(",", ".")));
      if (nums.length >= 3) {
        const x = calculerRegleDeTrois(nums[0], nums[1], nums[2]);
        if (x !== null)
          return {
            traite: true,
            outil: "calculsConversions",
            texte: `Règle de trois : ${nums[0]} → ${nums[1]}, ${nums[2]} → ${x}.`,
            details: { a: nums[0], b: nums[1], c: nums[2], x },
          };
      }
      return {
        traite: false,
        outil: "calculsConversions",
        raison:
          "Règle de trois : il me faut 3 nombres (ex : si 4 pommes coûtent 6 €, combien pour 10 pommes ?).",
      };
    }
    return {
      traite: false,
      outil: "calculsConversions",
      raison: "Calcul déjà géré par le local (reponseLocale) ou pas un calcul déterministe local.",
    };
  }
  // --- 2. Atelier texte ---
  atelierTexte({ texte = "", fichier = null } = {}) {
    const n = normTxt(texte);
    if (
      /\b(code|fonction|programme|script)\b/.test(n) &&
      /\b(ecris|ecrire|fais|faire|corrige|aide|programme|fonction|script|code)\b/.test(n)
    )
      return { traite: false, outil: "atelierTexte", raison: "Demande de code, pas d'atelier texte local." };
    // Extraire le payload : après ":" ou "voici" ou entre guillemets. SANS payload, on ne traite pas (sinon on volerait les "résume ce cours" sans texte).
    let payload = "";
    const mDeux = texte.match(/:\s*([\s\S]{3,})/);
    const mVoici = texte.match(/voici\s*:?\s*([\s\S]{3,})/i);
    const mGuil = texte.match(/["«]([\s\S]{3,})["»]/);
    if (mDeux) payload = mDeux[1].trim();
    else if (mVoici) payload = mVoici[1].trim();
    else if (mGuil) payload = mGuil[1].trim();
    else if (fichier && fichier.text && fichier.text.length > 3) payload = String(fichier.text);
    // Nettoyage
    if (/\bnettoie|nettoyer|enleve les espaces|corrige les espaces\b/.test(n) && payload) {
      const propre = nettoyerTexteBrut(payload);
      return {
        traite: true,
        outil: "atelierTexte",
        texte: propre,
        details: { action: "nettoyage", avant: payload.length, apres: propre.length },
      };
    }
    // Stats
    if (
      /\b(combien de mots|compte les mots|statistiques|stats|temps de lecture|combien de phrases)\b/.test(
        n,
      ) &&
      payload
    ) {
      const st = statsTexte(payload);
      return {
        traite: true,
        outil: "atelierTexte",
        texte: `${st.mots} mots, ${st.phrases} phrases, ${st.lignes} lignes, ${st.caracteres} caractères. Temps de lecture estimé : ${st.tempsLectureMin} min.`,
        details: st,
      };
    }
    // Extraction
    if (/\b(extrais|extrait|extraire|trouve les emails|emails|urls?|liens)\b/.test(n) && payload) {
      const ex = extraireEmailsUrlsNombres(payload);
      const parts = [];
      if (ex.emails.length) parts.push("Emails : " + ex.emails.join(", "));
      if (ex.urls.length) parts.push("URLs : " + ex.urls.join(", "));
      if (ex.nombres.length) parts.push("Nombres : " + ex.nombres.join(", "));
      if (!parts.length)
        return {
          traite: true,
          outil: "atelierTexte",
          texte: "Aucun email, URL ou nombre trouvé dans le texte fourni.",
          details: ex,
        };
      return { traite: true, outil: "atelierTexte", texte: parts.join(" | "), details: ex };
    }
    if (/\b(resume|resumer|synthese|en bref|fais court)\b/.test(n) && payload && payload.length > 1000) {
      return {
        traite: false,
        outil: "atelierTexte",
        raison: "Texte trop long pour un résumé extractif local (>1000 car), on passe à l'externe.",
      };
    }
    // Résumé : toujours confié à une IA (un « résumé » local ne ferait que recopier quelques phrases).
    return {
      traite: false,
      outil: "atelierTexte",
      raison:
        "Atelier texte : il faut un texte fourni après « : » / « voici » / entre guillemets, ou un fichier.",
    };
  }
  // --- 3. Générateur utilitaire ---
  generateurUtilitaire({ texte = "" } = {}) {
    const n = normTxt(texte);
    if (
      /\b(mot de passe|password)\b/.test(n) &&
      /\b(genere|generer|cree|creer|donne|invente|propose|fais|fait|nouveau|aleatoire|securise|fort)\b/.test(
        n,
      ) &&
      !/\b(oubli\w*|retrouv\w*|chang\w*|wifi|perdu|recuper\w*|mon mot de passe|ma box|pirat\w*|vol\w*)\b/.test(
        n,
      )
    ) {
      const mLen = n.match(/(\d+)\s*(?:caracteres|lettres)/);
      const len = mLen ? Number(mLen[1]) : 16;
      const mdp = genererMotDePasse({
        longueur: len,
        symboles: !/sans symbole|sans caractere special/.test(n),
      });
      return {
        traite: true,
        outil: "generateurUtilitaire",
        texte: `Mot de passe généré localement (${mdp.length} caractères) : ${mdp}`,
        details: { longueur: mdp.length },
      };
    }
    if (
      /^(?:(?:fais|fait|lance|on fait|joue)(?: un)? )?pile ou face(?: stp| s il te plait| svp)?[ ?!.]*$/.test(
        n,
      )
    ) {
      const r = pileOuFace();
      return { traite: true, outil: "generateurUtilitaire", texte: `${r} !`, details: { tirage: r } };
    }
    if (/\b(lance|tire|jette).*(de|dés)\b/.test(n) || /\blance un de\b/.test(n)) {
      const mFaces = n.match(/de a (\d+)|de (\d+) faces|d(\d+)/);
      const faces = mFaces ? Number(mFaces[1] || mFaces[2] || mFaces[3]) : 6;
      const r = tirerDe(faces);
      return {
        traite: true,
        outil: "generateurUtilitaire",
        texte: `Dé à ${faces} faces : ${r}.`,
        details: { faces, resultat: r },
      };
    }
    if (/\bchoisis (entre|parmi|au hasard)\b/.test(n)) {
      // "choisis entre pizza, sushi, tacos" -> liste après "entre"
      const apres = texte.split(/entre|parmi/i)[1] || "";
      const liste = apres
        .replace(/[?.!]/g, "")
        .split(/[,;]| ou /)
        .map((s) => s.trim())
        .filter(Boolean);
      if (liste.length >= 2) {
        const c = choixAleatoire(liste);
        return {
          traite: true,
          outil: "generateurUtilitaire",
          texte: `Choix au hasard parmi ${liste.join(", ")} : ${c}.`,
          details: { liste, choix: c },
        };
      }
      return {
        traite: false,
        outil: "generateurUtilitaire",
        raison: "Choix aléatoire : donne une liste (ex : choisis entre pizza, sushi, tacos).",
      };
    }
    // (v2.5) Plus de « plan », « checklist » ou « squelette JSON » préremplis : c'étaient de fausses réponses. Une IA s'en charge.
    return { traite: false, outil: "generateurUtilitaire", raison: "Pas une génération utilitaire locale." };
  }
  // --- 4. Recherche locale ---
  rechercheLocale({ texte = "" } = {}) {
    const n = normTxt(texte);
    const estRechercheMemoire =
      /\b(cherche|recherche|retrouve|trouve).*(memoire|memoires|note|notes|fichier|fichiers|historique|souviens|rappele)\b/.test(
        n,
      ) || /\b(que sais-tu|que te souviens-tu|tu te souviens|as-tu note|est-ce que tu as note)\b/.test(n);
    if (!estRechercheMemoire)
      return { traite: false, outil: "rechercheLocale", raison: "Pas une recherche locale explicite." };
    // Mots-clés : tout sauf les mots de la requête elle-même
    const stopRech = new Set([
      "cherche",
      "recherche",
      "retrouve",
      "trouve",
      "dans",
      "mes",
      "ma",
      "mon",
      "les",
      "des",
      "de",
      "du",
      "que",
      "sais",
      "tu",
      "te",
      "souviens",
      "as",
      "tu",
      "note",
      "notes",
      "memoire",
      "memoires",
      "fichier",
      "fichiers",
      "historique",
      "stp",
      "svp",
      "please",
      "euh",
      "bah",
      "genre",
      "alors",
    ]);
    const motsCles = n.split(/\s+/).filter((w) => w.length > 2 && !stopRech.has(w));
    if (!motsCles.length)
      return {
        traite: true,
        outil: "rechercheLocale",
        texte:
          "Dis-moi quel mot chercher dans tes mémoires / fichiers déjà lus (ex : cherche « dentiste » dans mes notes).",
        details: { motsCles: [] },
      };
    const corps = this.corps;
    const memoires = corps?.memoires || [];
    const sac = corps?.sac;
    const historique = corps?.historique || [];
    const resMemo = memoires
      .filter((m) => {
        const t = normTxt(m.texte || m.text || "");
        return motsCles.some((k) => t.includes(k));
      })
      .slice(0, 5);
    const resSac = sac ? sac.rechercher(motsCles.join(" ")).fichiers.slice(0, 5) : [];
    const resHist = historique
      .filter((h) => {
        const t = normTxt(h.text || h.c || "");
        return motsCles.some((k) => t.includes(k));
      })
      .slice(-5);
    if (!resMemo.length && !resSac.length && !resHist.length) {
      return {
        traite: true,
        outil: "rechercheLocale",
        texte: `Rien trouvé en local pour « ${motsCles.join(" ")} » dans tes mémoires, tes fichiers déjà lus et ton historique. Je n'invente rien : si c'est ailleurs, dis-moi où chercher.`,
        details: { motsCles, trouve: 0 },
      };
    }
    const lignes = [];
    if (resMemo.length) lignes.push("Mémoires : " + resMemo.map((m) => m.texte || m.text || "").join(" ; "));
    if (resSac.length) lignes.push("Fichiers déjà lus : " + resSac.map((f) => f.nom).join(", "));
    if (resHist.length) lignes.push("Historique : " + resHist.map((h) => h.text || h.c || "").join(" ; "));
    return {
      traite: true,
      outil: "rechercheLocale",
      texte: `Trouvé en local pour « ${motsCles.join(" ")} » :\n` + lignes.join("\n"),
      details: { motsCles, memoires: resMemo.length, fichiers: resSac.length, historique: resHist.length },
    };
  }
  // --- 5. Boussole de limites locales ---
  limitesLocales({ texte = "" } = {}) {
    const n = normTxt(texte);
    const demandeLimites =
      /\b(sacoche|limites|0 credit|sans credit|sans ia|en local|localement)\b/.test(n) &&
      /\b(que peux-tu|que peux tu|que sais-tu|que sais tu|peux-tu|capable|faire|peut|contient|limite)\b/.test(
        n,
      );
    if (!demandeLimites)
      return { traite: false, outil: "limitesLocales", raison: "Pas une demande de limites locales." };
    const texteOut = [
      "Sacoche locale (0 crédit, sans IA externe) — 15 outils, je peux faire immédiatement :",
      "- 1. Calculs & conversions : opérations, pourcentages, règle de trois, conversions (longueurs, masses, températures, durées, volumes, octets).",
      "- 2. Atelier texte : nettoyer un texte fourni, compter mots/phrases/lignes, extraire emails/URLs/nombres, résumé extractif (phrases du texte fourni, sans invention).",
      "- 3. Générateur utilitaire : mot de passe, pile ou face, dé, choix au hasard, checklist, plan simple, squelette JSON.",
      "- 4. Recherche locale : chercher par mots-clés dans tes mémoires et tes fichiers déjà lus.",
      "- 5. Dates & temps : quel jour sommes-nous, quelle date dans X jours, jours entre 2 dates, âge si né le...",
      "- 6. Nombres avancés : factorielle, puissance, racine carrée, PGCD / PPCM, moyenne / médiane.",
      "- 7. Finances simples : TVA (HT + taux fournis), remise, augmentation en %, intérêts simples, mensualité.",
      "- 8. Texte avancé : inverser, majuscules / minuscules, slug, sans accents, palindrome, voyelles / consonnes, occurrences, initiales, lorem ipsum.",
      "- 9. Listes : trier, mélanger, sans doublons, inverser, plus grand / plus petit, compter.",
      "- 10. Codes & formats : Base64, URL, UUID, validation email (format), binaire / décimal / hex, JSON formaté.",
      "- 11. Géométrie : aire rectangle / cercle, périmètre carré / cercle, volume cube / sphère, Pythagore.",
      "- 12. Couleurs : HEX <-> RGB, complémentaire.",
      "- 13. Cuisine : tasses / cuillères en ml, tasses de farine / sucre en g (approx).",
      "- 14. Jeux & tirages : pierre-feuille-ciseaux, nombre entre A et B, loto.",
      "- 15. Boussole limites : ce message.",
      "Ce qui nécessite une IA externe ou un transport configuré :",
      "- Écrire un vrai texte créatif, traduire avec nuance, résumer sans texte fourni ou un long document (>1000 car), expliquer / conseiller, chercher une info factuelle dehors, analyser un fichier non lu, convertir une devise sans taux fourni.",
      "Si ta demande dépasse le local, je te le dis et je passe par la fonctionnalité externe, je n'invente pas.",
    ].join("\n");
    return {
      traite: true,
      outil: "limitesLocales",
      texte: texteOut,
      details: {
        local: ["calculsConversions", "atelierTexte", "generateurUtilitaire", "rechercheLocale"],
        externe: [
          "creative",
          "translation",
          "long_context sans texte",
          "general explicatif",
          "factuel dehors",
        ],
      },
    };
  }

  // --- 6. Dates & temps (déterministe, basé sur la date du jour, jamais inventé) ---
  datesTemps({ texte = "" } = {}) {
    const n = normTxt(texte);
    const auj = new Date();
    if (
      /\b(quel jour sommes-nous|on est quel jour|quel jour on est|quelle date sommes-nous|c est quel jour|quelle date on est)\b/.test(
        n,
      )
    ) {
      return {
        traite: true,
        outil: "datesTemps",
        texte: `Aujourd'hui, nous sommes le ${formaterDateFr(auj)}.`,
        details: { date: auj.toISOString().slice(0, 10) },
      };
    }
    if (
      /^(?:quelle heure est[- ]il|il est quelle heure|quelle heure il est|t as l heure|tu as l heure)(?: maintenant| actuellement| en ce moment| stp| svp)?[ ?!.]*$/.test(
        n,
      )
    ) {
      const h = auj.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
      return { traite: true, outil: "datesTemps", texte: `Il est ${h}.`, details: { heure: h } };
    }
    // "quelle date dans X jours / dans X semaines"
    const mDans = n.match(/quelle date dans (\d+)\s*(jour|jours|semaine|semaines|mois)/);
    if (mDans) {
      const nb = Number(mDans[1]);
      const unite = mDans[2];
      const d = new Date(auj);
      if (unite.startsWith("semaine")) d.setDate(d.getDate() + nb * 7);
      else if (unite.startsWith("mois")) d.setMonth(d.getMonth() + nb);
      else d.setDate(d.getDate() + nb);
      return {
        traite: true,
        outil: "datesTemps",
        texte: `Dans ${nb} ${unite}${nb > 1 && !/s$/.test(unite) ? "s" : ""}, nous serons le ${formaterDateFr(d)}.`,
        details: { date: d.toISOString().slice(0, 10) },
      };
    }
    // "combien de jours entre le X et le Y" — exige 2 dates explicites, sinon on ne devine pas
    if (/\b(combien de jours entre|jours entre|duree entre|durée entre)\b/.test(n)) {
      const dates = [...texte.matchAll(/(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/g)].map((m) =>
        parseDateFr(m[1]),
      );
      if (dates.length >= 2 && dates[0] && dates[1]) {
        const diff = Math.round(Math.abs(dates[1] - dates[0]) / 86400000);
        return {
          traite: true,
          outil: "datesTemps",
          texte: `Entre le ${formaterDateFr(dates[0])} et le ${formaterDateFr(dates[1])}, il y a ${diff} jours.`,
          details: { jours: diff },
        };
      }
      return {
        traite: false,
        outil: "datesTemps",
        raison:
          "Jours entre 2 dates : donne 2 dates (ex : combien de jours entre le 01/01/2026 et le 01/02/2026 ?).",
      };
    }
    // "quel âge si né le X" — exige une date de naissance explicite
    if (/\b(quel age|quel âge|age si|âge si)\b/.test(n) && /\b(ne|nee|né|née)\b/.test(n)) {
      const mDate = texte.match(/(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/);
      if (mDate) {
        const naiss = parseDateFr(mDate[1]);
        if (naiss) {
          let age = auj.getFullYear() - naiss.getFullYear();
          const anniv = new Date(auj.getFullYear(), naiss.getMonth(), naiss.getDate());
          if (auj < anniv) age--;
          return {
            traite: true,
            outil: "datesTemps",
            texte: `Né(e) le ${formaterDateFr(naiss)}, tu as ${age} ans aujourd'hui (${formaterDateFr(auj)}).`,
            details: { age },
          };
        }
      }
      return {
        traite: false,
        outil: "datesTemps",
        raison: "Âge : donne une date de naissance (ex : quel âge si je suis né le 12/03/1990 ?).",
      };
    }
    return { traite: false, outil: "datesTemps", raison: "Pas une question de date/temps locale." };
  }
  // --- 7. Nombres avancés ---
  nombresAvances({ texte = "" } = {}) {
    const n = normTxt(texte);
    const mFact = n.match(/factorielle (?:de )?(\d+)/);
    if (mFact) {
      const f = factorielle(mFact[1]);
      if (f === null)
        return { traite: false, outil: "nombresAvances", raison: "Factorielle : nombre entre 0 et 170." };
      return {
        traite: true,
        outil: "nombresAvances",
        texte: `${mFact[1]} ! = ${f}.`,
        details: { n: Number(mFact[1]), resultat: f },
      };
    }
    const mPuiss = n.match(/(\d+(?:[.,]\d+)?)\s*(?:puissance|\^)\s*(\d+(?:[.,]\d+)?)/);
    if (/\bpuissance\b/.test(n) && mPuiss) {
      const r = Math.pow(parseFloat(mPuiss[1].replace(",", ".")), parseFloat(mPuiss[2].replace(",", ".")));
      return {
        traite: true,
        outil: "nombresAvances",
        texte: `${mPuiss[1]} puissance ${mPuiss[2]} = ${Math.round(r * 10000) / 10000}.`,
        details: { resultat: Math.round(r * 10000) / 10000 },
      };
    }
    const mRac = n.match(/racine (?:carree|carre) (?:de )?(\d+(?:[.,]\d+)?)/);
    if (mRac) {
      const v = Math.sqrt(parseFloat(mRac[1].replace(",", ".")));
      return {
        traite: true,
        outil: "nombresAvances",
        texte: `Racine carrée de ${mRac[1]} = ${Math.round(v * 10000) / 10000}.`,
        details: { resultat: Math.round(v * 10000) / 10000 },
      };
    }
    const mPgcd = n.match(/pgcd (?:de )?(\d+)\s*(?:et|,|;)\s*(\d+)/);
    if (mPgcd) {
      const g = pgcd(mPgcd[1], mPgcd[2]);
      return {
        traite: true,
        outil: "nombresAvances",
        texte: `PGCD de ${mPgcd[1]} et ${mPgcd[2]} = ${g}.`,
        details: { resultat: g },
      };
    }
    const mPpcm = n.match(/ppcm (?:de )?(\d+)\s*(?:et|,|;)\s*(\d+)/);
    if (mPpcm) {
      const p = ppcm(mPpcm[1], mPpcm[2]);
      return {
        traite: true,
        outil: "nombresAvances",
        texte: `PPCM de ${mPpcm[1]} et ${mPpcm[2]} = ${p}.`,
        details: { resultat: p },
      };
    }
    if (/\b(moyenne|mediane|médiane)\b/.test(n)) {
      const apres = texte.split(/[:]/).slice(1).join(":") || texte.split(/moyenne|mediane|médiane/i)[1] || "";
      const nums = [...apres.matchAll(/-?\d+(?:[.,]\d+)?/g)]
        .map((m) => parseFloat(m[0].replace(",", ".")))
        .filter((v) => isFinite(v));
      if (nums.length >= 2) {
        if (/\bmediane|médiane\b/.test(n)) {
          const med = medianeListe(nums);
          return {
            traite: true,
            outil: "nombresAvances",
            texte: `Médiane de ${nums.join(", ")} = ${Math.round(med * 100) / 100}.`,
            details: { liste: nums, resultat: med },
          };
        }
        const moy = moyenneListe(nums);
        return {
          traite: true,
          outil: "nombresAvances",
          texte: `Moyenne de ${nums.join(", ")} = ${Math.round(moy * 100) / 100}.`,
          details: { liste: nums, resultat: moy },
        };
      }
      return {
        traite: false,
        outil: "nombresAvances",
        raison: "Moyenne / médiane : donne une liste de nombres (ex : moyenne de 10, 20, 30).",
      };
    }
    return { traite: false, outil: "nombresAvances", raison: "Pas un calcul de nombres avancé." };
  }
  // --- 8. Finances simples (formules, jamais de taux inventé) ---
  finances({ texte = "" } = {}) {
    const n = normTxt(texte);
    // TVA : "prix HT 100 € TVA 20 % -> prix TTC ?" — exige HT + taux explicites
    if (/\btva\b/.test(n)) {
      const mHt = n.match(/(\d+(?:[.,]\d+)?)\s*(?:euros?|€)?\s*(?:ht|hors taxe)/);
      const mTaux =
        n.match(/tva\s*(\d+(?:[.,]\d+)?)\s*%/) || n.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:tva|de tva)/);
      // Autre ordre : "TVA 20 % sur 100 € HT"
      const mHt2 = n.match(/(\d+(?:[.,]\d+)?)\s*(?:euros?|€)/);
      if (mHt && mTaux) {
        const ht = parseFloat(mHt[1].replace(",", "."));
        const taux = parseFloat(mTaux[1].replace(",", "."));
        const ttc = Math.round(ht * (1 + taux / 100) * 100) / 100;
        return {
          traite: true,
          outil: "finances",
          texte: `HT ${ht} € + TVA ${taux} % = TTC ${ttc} € (TVA = ${Math.round(((ht * taux) / 100) * 100) / 100} €).`,
          details: { ht, taux, ttc },
        };
      }
      if (mTaux && mHt2) {
        const taux = parseFloat(mTaux[1].replace(",", "."));
        const ht = parseFloat(mHt2[1].replace(",", "."));
        const ttc = Math.round(ht * (1 + taux / 100) * 100) / 100;
        return {
          traite: true,
          outil: "finances",
          texte: `HT ${ht} € + TVA ${taux} % = TTC ${ttc} €.`,
          details: { ht, taux, ttc },
        };
      }
      return {
        traite: false,
        outil: "finances",
        raison: "TVA : donne le prix HT et le taux (ex : prix TTC pour 100 € HT avec TVA 20 % ?).",
      };
    }
    // Remise : "remise de 20 % sur 80 €" — exige remise + prix explicites
    if (/\bremise|reduction|réduction\b/.test(n)) {
      const mRem = n.match(/(\d+(?:[.,]\d+)?)\s*%/);
      const mPrix = n.match(/(\d+(?:[.,]\d+)?)\s*(?:euros?|€)/);
      if (mRem && mPrix) {
        const rem = parseFloat(mRem[1].replace(",", "."));
        const prix = parseFloat(mPrix[1].replace(",", "."));
        const final = Math.round(prix * (1 - rem / 100) * 100) / 100;
        return {
          traite: true,
          outil: "finances",
          texte: `${prix} € avec une remise de ${rem} % = ${final} € (tu économises ${Math.round(((prix * rem) / 100) * 100) / 100} €).`,
          details: { prix, remise: rem, final },
        };
      }
      return {
        traite: false,
        outil: "finances",
        raison: "Remise : donne le % et le prix (ex : remise de 20 % sur 80 €).",
      };
    }
    // Augmentation en % : "augmentation de 50 à 60 en %"
    const mAug = n.match(/augmentation (?:de )?(\d+(?:[.,]\d+)?)\s*(?:a|à|vers)\s*(\d+(?:[.,]\d+)?)/);
    if (mAug) {
      const a = parseFloat(mAug[1].replace(",", "."));
      const b = parseFloat(mAug[2].replace(",", "."));
      if (a === 0)
        return {
          traite: false,
          outil: "finances",
          raison: "Augmentation : la valeur de départ ne peut pas être 0.",
        };
      const pct = Math.round(((b - a) / a) * 100 * 100) / 100;
      return {
        traite: true,
        outil: "finances",
        texte: `De ${a} à ${b} : ${pct >= 0 ? "+" : ""}${pct} %.`,
        details: { de: a, a: b, pct },
      };
    }
    // Intérêts simples : "intérêts simples capital 1000 taux 5 % durée 2 ans"
    if (/\binterets? simples?\b/.test(n)) {
      const nums = [...n.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => parseFloat(m[1].replace(",", ".")));
      if (nums.length >= 3) {
        const cap = nums[0],
          taux = nums[1],
          duree = nums[2];
        const interets = Math.round(((cap * taux) / 100) * duree * 100) / 100;
        return {
          traite: true,
          outil: "finances",
          texte: `Intérêts simples : ${cap} € à ${taux} % pendant ${duree} ans = ${interets} € d'intérêts, total ${Math.round((cap + interets) * 100) / 100} €.`,
          details: { capital: cap, taux, duree, interets },
        };
      }
      return {
        traite: false,
        outil: "finances",
        raison:
          "Intérêts simples : donne capital, taux et durée (ex : intérêts simples capital 1000 taux 5 % durée 2 ans).",
      };
    }
    // Mensualité : "mensualité emprunt 10000 taux 3 % durée 24 mois"
    if (/\bmensualite|mensualité\b/.test(n)) {
      const nums = [...n.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => parseFloat(m[1].replace(",", ".")));
      if (nums.length >= 3) {
        const cap = nums[0],
          tauxAnnuel = nums[1],
          duree = /\b(ans?|annees?)\b/.test(n) && !/\bmois\b/.test(n) ? Math.round(nums[2] * 12) : nums[2];
        /* « sur 5 ans » = 60 mensualités */ const r = tauxAnnuel / 100 / 12;
        let mens;
        if (r === 0) mens = cap / duree;
        else mens = (cap * r) / (1 - Math.pow(1 + r, -duree));
        mens = Math.round(mens * 100) / 100;
        return {
          traite: true,
          outil: "finances",
          texte: `Mensualité : emprunt ${cap} € à ${tauxAnnuel} % sur ${duree} mois = ${mens} € / mois (total ${Math.round(mens * duree * 100) / 100} €).`,
          details: { capital: cap, tauxAnnuel, dureeMois: duree, mensualite: mens },
        };
      }
      return {
        traite: false,
        outil: "finances",
        raison:
          "Mensualité : donne capital, taux annuel et durée en mois (ex : mensualité emprunt 10000 taux 3 % durée 24 mois).",
      };
    }
    return { traite: false, outil: "finances", raison: "Pas un calcul de finances simple." };
  }
  // --- 9. Texte avancé ---
  texteAvance({ texte = "", fichier = null } = {}) {
    const n = normTxt(texte);
    if (
      /\b(code|fonction|programme|script)\b/.test(n) &&
      /\b(ecris|ecrire|fais|faire|corrige|aide|programme|fonction|script|code)\b/.test(n)
    )
      return {
        traite: false,
        outil: "texteAvance",
        raison: "Demande de code, pas d'opération texte locale.",
      };
    let payload = "";
    const mDeux = texte.match(/:\s*([\s\S]{3,})/);
    const mVoici = texte.match(/voici\s*:?\s*([\s\S]{3,})/i);
    const mGuil = texte.match(/["«]([\s\S]{3,})["»]/);
    if (mDeux) payload = mDeux[1].trim();
    else if (mVoici) payload = mVoici[1].trim();
    else if (mGuil) payload = mGuil[1].trim();
    else if (fichier && fichier.text) payload = String(fichier.text);
    if (/\binverse (ce texte|le texte|la phrase)\b/.test(n) && payload) {
      const inv = payload.split("").reverse().join("");
      return { traite: true, outil: "texteAvance", texte: inv, details: { action: "inverser" } };
    }
    if (/\b(mets?|mettre|convertis?|transforme).*(majuscule|majuscules)\b/.test(n) && payload) {
      return {
        traite: true,
        outil: "texteAvance",
        texte: payload.toUpperCase(),
        details: { action: "majuscules" },
      };
    }
    if (/\b(mets?|mettre|convertis?|transforme).*(minuscule|minuscules)\b/.test(n) && payload) {
      return {
        traite: true,
        outil: "texteAvance",
        texte: payload.toLowerCase(),
        details: { action: "minuscules" },
      };
    }
    if (/\b(slug|url propre)\b/.test(n) && payload) {
      const s = slugifier(payload);
      return { traite: true, outil: "texteAvance", texte: s, details: { action: "slug" } };
    }
    if (/\b(sans accents?|enleve les accents?|retire les accents?)\b/.test(n) && payload) {
      return {
        traite: true,
        outil: "texteAvance",
        texte: sansAccents(payload),
        details: { action: "sans-accents" },
      };
    }
    if (/\bpalindrome\b/.test(n)) {
      let cible = "";
      const mAvant =
        texte.match(/est-ce que\s+([A-Za-zà-ÿ\-]+)\s+est un palindrome/i) ||
        texte.match(/([A-Za-zà-ÿ\-]+)\s+est un palindrome/i) ||
        texte.match(/palindrome\s*[:\s]+([A-Za-zà-ÿ\-]+)/i);
      if (mAvant) cible = mAvant[1].trim();
      else if (payload) cible = payload.split(/\s+/)[0] || "";
      else {
        const mots = n
          .split(/\s+/)
          .filter(
            (w) => !["est", "ce", "que", "un", "palindrome", "?", "est-ce"].includes(w) && w.length > 1,
          );
        cible = mots[mots.length - 1] || "";
      }
      if (!cible) return { traite: false, outil: "texteAvance", raison: "Palindrome : donne un mot." };
      const okP = estPalindrome(cible);
      return {
        traite: true,
        outil: "texteAvance",
        texte: `"${cible}" ${okP ? "est" : "n'est pas"} un palindrome.`,
        details: { mot: cible, palindrome: okP },
      };
    }
    if (/\b(compte|combien).*(voyelle|voyelles)\b/.test(n) && payload) {
      const v = (payload.match(/[aeiouyàâéèêëîïôöùûü]/gi) || []).length;
      return {
        traite: true,
        outil: "texteAvance",
        texte: `${v} voyelles dans le texte fourni.`,
        details: { voyelles: v },
      };
    }
    if (/\b(compte|combien).*(consonne|consonnes)\b/.test(n) && payload) {
      const c = (payload.match(/[bcdfghjklmnpqrstvwxz]/gi) || []).length;
      return {
        traite: true,
        outil: "texteAvance",
        texte: `${c} consonnes dans le texte fourni.`,
        details: { consonnes: c },
      };
    }
    if (/\b(compte|combien).*(occurrence|fois).*\b/.test(n) && payload) {
      // "compte les occurrences de chat dans : le chat dort..."
      const mMot = n.match(/occurrences? (?:de|du) ([a-zà-ÿ]+)/);
      if (mMot) {
        const mot = mMot[1];
        const count = payload.toLowerCase().split(mot).length - 1;
        return {
          traite: true,
          outil: "texteAvance",
          texte: `"${mot}" apparaît ${count} fois dans le texte fourni.`,
          details: { mot, occurrences: count },
        };
      }
    }
    if (/\b(initiales|acronyme)\b/.test(n) && payload) {
      const mots = payload.split(/\s+/).filter(Boolean);
      const init = mots.map((w) => w[0]?.toUpperCase() || "").join(mots.length > 2 ? "" : "");
      const initPoints = mots.map((w) => (w[0]?.toUpperCase() || "") + ".").join(" ");
      return {
        traite: true,
        outil: "texteAvance",
        texte: `Initiales : ${init} (${initPoints})`,
        details: { initiales: init },
      };
    }
    if (/\blorem ipsum\b/.test(n)) {
      const mNb = n.match(/(\d+)\s*(mot|mots|phrase|phrases)/);
      const nb = mNb ? Number(mNb[1]) : 20;
      const base =
        "Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";
      const mots = base.split(" ");
      let out = "";
      while (out.split(" ").length < Math.min(nb, 200)) out += " " + mots.join(" ");
      out = out.trim().split(" ").slice(0, Math.min(nb, 200)).join(" ");
      return { traite: true, outil: "texteAvance", texte: out, details: { mots: Math.min(nb, 200) } };
    }
    return { traite: false, outil: "texteAvance", raison: "Pas une opération de texte avancée locale." };
  }
  // --- 10. Listes ---
  listes({ texte = "" } = {}) {
    const n = normTxt(texte);
    if (
      /\b(code|fonction|programme|script)\b/.test(n) &&
      /\b(ecris|ecrire|fais|faire|corrige|aide|programme|fonction|script|code)\b/.test(n)
    )
      return { traite: false, outil: "listes", raison: "Demande de code." };
    if (!/\b(liste|trie|trier|melange|mélange|doublon|doublons|inverse|plus grand|plus petit)\b/.test(n))
      return { traite: false, outil: "listes", raison: "Pas une opération de liste." };
    const mListe = texte.match(/:\s*([\s\S]{3,})/);
    if (!mListe)
      return {
        traite: false,
        outil: "listes",
        raison: "Liste : donne une liste après « : » (ex : trie cette liste : banane, pomme, kiwi).",
      };
    const brut = mListe[1].trim().replace(/[?.!]+$/, "");
    const items = brut
      .split(/[,;\n]| et /)
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length < 2)
      return { traite: false, outil: "listes", raison: "Liste : il faut au moins 2 éléments." };
    const nums = items.map((s) => Number(String(s).replace(",", "."))).filter((v) => isFinite(v));
    const toutNombres = nums.length === items.length;
    if (/\btri/.test(n)) {
      const triee = toutNombres
        ? [...nums].sort((a, b) => a - b).map(String)
        : [...items].sort((a, b) => a.localeCompare(b, "fr"));
      return {
        traite: true,
        outil: "listes",
        texte: `Liste triée : ${triee.join(", ")}.`,
        details: { liste: triee },
      };
    }
    if (/\bmelange|mélange\b/.test(n)) {
      const mel = [...items];
      for (let i = mel.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [mel[i], mel[j]] = [mel[j], mel[i]];
      }
      return {
        traite: true,
        outil: "listes",
        texte: `Liste mélangée : ${mel.join(", ")}.`,
        details: { liste: mel },
      };
    }
    if (/\bdoublon/.test(n)) {
      const dedup = [...new Set(items.map((s) => s.toLowerCase()))];
      const orig = [];
      for (const it of items) {
        if (!orig.some((o) => o.toLowerCase() === it.toLowerCase())) orig.push(it);
      }
      return {
        traite: true,
        outil: "listes",
        texte: `Sans doublons (${orig.length} / ${items.length}) : ${orig.join(", ")}.`,
        details: { avant: items.length, apres: orig.length },
      };
    }
    if (/\binverse/.test(n)) {
      const inv = [...items].reverse();
      return {
        traite: true,
        outil: "listes",
        texte: `Liste inversée : ${inv.join(", ")}.`,
        details: { liste: inv },
      };
    }
    if (/\bplus grand\b/.test(n) && toutNombres) {
      const mx = Math.max(...nums);
      return { traite: true, outil: "listes", texte: `Plus grand : ${mx}.`, details: { max: mx } };
    }
    if (/\bplus petit\b/.test(n) && toutNombres) {
      const mn = Math.min(...nums);
      return { traite: true, outil: "listes", texte: `Plus petit : ${mn}.`, details: { min: mn } };
    }
    if (/\bcompte|combien/.test(n)) {
      return {
        traite: true,
        outil: "listes",
        texte: `${items.length} éléments : ${items.join(", ")}.`,
        details: { count: items.length },
      };
    }
    return {
      traite: false,
      outil: "listes",
      raison:
        "Liste : dis-moi quoi faire (trier, mélanger, sans doublons, inverser, plus grand/petit, compter).",
    };
  }
  // --- 11. Codes & formats ---
  codesFormats({ texte = "" } = {}) {
    const n = normTxt(texte);
    if (/\b(uuid|identifiant unique)\b/.test(n)) {
      const id = genererUUID();
      return {
        traite: true,
        outil: "codesFormats",
        texte: `UUID généré localement : ${id}`,
        details: { uuid: id },
      };
    }
    if (/\b(encode|encoder).*(base64)\b/.test(n)) {
      const payload = (texte.match(/:\s*([\s\S]{1,})/)?.[1] || "").trim();
      if (!payload)
        return { traite: false, outil: "codesFormats", raison: "Base64 : donne un texte après « : »." };
      const enc = base64Encode(payload);
      return { traite: true, outil: "codesFormats", texte: `Base64 : ${enc}`, details: { base64: enc } };
    }
    if (/\b(decode|decoder|décoder).*(base64)\b/.test(n)) {
      const payload = (texte.match(/:\s*([\s\S]{1,})/)?.[1] || "").trim();
      if (!payload)
        return { traite: false, outil: "codesFormats", raison: "Base64 : donne un texte après « : »." };
      const dec = base64Decode(payload);
      if (dec === null)
        return {
          traite: true,
          outil: "codesFormats",
          texte: "Ce texte n'est pas du Base64 valide.",
          details: { valide: false },
        };
      return {
        traite: true,
        outil: "codesFormats",
        texte: `Décodé Base64 : ${dec}`,
        details: { texte: dec },
      };
    }
    if (/\b(encode|encoder).*(url|lien)\b/.test(n)) {
      const payload = (texte.match(/:\s*([\s\S]{1,})/)?.[1] || "").trim();
      if (!payload)
        return { traite: false, outil: "codesFormats", raison: "URL : donne un texte après « : »." };
      return {
        traite: true,
        outil: "codesFormats",
        texte: `URL encodée : ${encodeURIComponent(payload)}`,
        details: { encode: encodeURIComponent(payload) },
      };
    }
    if (/\b(decode|decoder|décoder).*(url|lien)\b/.test(n)) {
      const payload = (texte.match(/:\s*([\s\S]{1,})/)?.[1] || "").trim();
      if (!payload)
        return { traite: false, outil: "codesFormats", raison: "URL : donne un texte après « : »." };
      try {
        return {
          traite: true,
          outil: "codesFormats",
          texte: `URL décodée : ${decodeURIComponent(payload)}`,
          details: { decode: decodeURIComponent(payload) },
        };
      } catch {
        return {
          traite: true,
          outil: "codesFormats",
          texte: "URL non décodable.",
          details: { valide: false },
        };
      }
    }
    if (/\b(valide|verifie|vérifie).*(email|courriel)\b/.test(n)) {
      const mMail = texte.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      if (!mMail)
        return { traite: false, outil: "codesFormats", raison: "Email : donne un email à vérifier." };
      const ok = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(mMail[0]);
      return {
        traite: true,
        outil: "codesFormats",
        texte: `"${mMail[0]}" ${ok ? "ressemble à un email valide (format)." : "ne ressemble pas à un email valide."}`,
        details: { email: mMail[0], valideFormat: ok },
      };
    }
    if (/\b(convertis|convertir).*(binaire|decimal|décimal|hex|hexadecimal|hexadécimal)\b/.test(n)) {
      const mNum = n.match(/(\d+)/);
      const num = mNum ? parseInt(mNum[1], 10) : NaN;
      if (/\bbinaire\b/.test(n) && isFinite(num))
        return {
          traite: true,
          outil: "codesFormats",
          texte: `${num} en binaire = ${num.toString(2)}.`,
          details: { binaire: num.toString(2) },
        };
      if (/\bhex/.test(n) && isFinite(num))
        return {
          traite: true,
          outil: "codesFormats",
          texte: `${num} en hexadécimal = ${num.toString(16).toUpperCase()}.`,
          details: { hex: num.toString(16) },
        };
      if (/\bdecimal|décimal\b/.test(n) && /0x[0-9a-f]+|0b[01]+/.test(n)) {
        const mHex = n.match(/0x([0-9a-f]+)/);
        const mBin = n.match(/0b([01]+)/);
        if (mHex)
          return {
            traite: true,
            outil: "codesFormats",
            texte: `0x${mHex[1]} en décimal = ${parseInt(mHex[1], 16)}.`,
            details: { decimal: parseInt(mHex[1], 16) },
          };
        if (mBin)
          return {
            traite: true,
            outil: "codesFormats",
            texte: `0b${mBin[1]} en décimal = ${parseInt(mBin[1], 2)}.`,
            details: { decimal: parseInt(mBin[1], 2) },
          };
      }
      return {
        traite: false,
        outil: "codesFormats",
        raison: "Conversion base : donne un nombre (ex : convertis 42 en binaire).",
      };
    }
    if (/\b(json.*(joli|pretty|formate|formaté)|formate.*json)\b/.test(n)) {
      const payload = (texte.match(/:\s*([\s\S]{3,})/)?.[1] || "").trim();
      if (!payload)
        return { traite: false, outil: "codesFormats", raison: "JSON : donne un JSON après « : »." };
      try {
        const obj = JSON.parse(payload);
        return {
          traite: true,
          outil: "codesFormats",
          texte: `JSON formaté :\n${JSON.stringify(obj, null, 2)}`,
          details: { valide: true },
        };
      } catch {
        return {
          traite: true,
          outil: "codesFormats",
          texte: "Ce JSON n'est pas valide.",
          details: { valide: false },
        };
      }
    }
    return { traite: false, outil: "codesFormats", raison: "Pas un code/format local." };
  }
  // --- 12. Géométrie ---
  geometrie({ texte = "" } = {}) {
    const n = normTxt(texte);
    const mRect = n.match(/aire.*rectangle\s*(\d+(?:[.,]\d+)?)\s*(?:par|x|sur)\s*(\d+(?:[.,]\d+)?)/);
    if (/\baire\b/.test(n) && mRect) {
      const a = parseFloat(mRect[1].replace(",", "."));
      const b = parseFloat(mRect[2].replace(",", "."));
      return {
        traite: true,
        outil: "geometrie",
        texte: `Aire du rectangle ${a} × ${b} = ${Math.round(a * b * 100) / 100}.`,
        details: { aire: a * b },
      };
    }
    const mCercle =
      n.match(/aire.*cercle.*rayon\s*(\d+(?:[.,]\d+)?)/) || n.match(/aire.*cercle\s*(\d+(?:[.,]\d+)?)/);
    if (/\baire\b/.test(n) && /cercle/.test(n) && mCercle) {
      const r = parseFloat(mCercle[1].replace(",", "."));
      const aire = Math.PI * r * r;
      return {
        traite: true,
        outil: "geometrie",
        texte: `Aire du cercle de rayon ${r} = ${Math.round(aire * 100) / 100}.`,
        details: { aire },
      };
    }
    const mPerimCarre =
      n.match(/perimetre.*carre.*cote\s*(\d+(?:[.,]\d+)?)/) ||
      n.match(/perimetre.*carre\s*(\d+(?:[.,]\d+)?)/);
    if (/\bperimetre\b/.test(n) && /carre/.test(n) && mPerimCarre) {
      const c = parseFloat(mPerimCarre[1].replace(",", "."));
      return {
        traite: true,
        outil: "geometrie",
        texte: `Périmètre du carré de côté ${c} = ${c * 4}.`,
        details: { perimetre: c * 4 },
      };
    }
    const mPerimCercle =
      n.match(/perimetre.*cercle.*rayon\s*(\d+(?:[.,]\d+)?)/) ||
      n.match(/circonference.*rayon\s*(\d+(?:[.,]\d+)?)/);
    if ((/\bperimetre\b/.test(n) || /circonference/.test(n)) && /cercle/.test(n) && mPerimCercle) {
      const r = parseFloat(mPerimCercle[1].replace(",", "."));
      const p = 2 * Math.PI * r;
      return {
        traite: true,
        outil: "geometrie",
        texte: `Périmètre du cercle de rayon ${r} = ${Math.round(p * 100) / 100}.`,
        details: { perimetre: p },
      };
    }
    const mVolCube =
      n.match(/volume.*cube.*cote\s*(\d+(?:[.,]\d+)?)/) || n.match(/volume.*cube\s*(\d+(?:[.,]\d+)?)/);
    if (/\bvolume\b/.test(n) && /cube/.test(n) && mVolCube) {
      const c = parseFloat(mVolCube[1].replace(",", "."));
      return {
        traite: true,
        outil: "geometrie",
        texte: `Volume du cube de côté ${c} = ${Math.pow(c, 3)}.`,
        details: { volume: Math.pow(c, 3) },
      };
    }
    const mVolSphere =
      n.match(/volume.*sphere.*rayon\s*(\d+(?:[.,]\d+)?)/) ||
      n.match(/volume.*boule.*rayon\s*(\d+(?:[.,]\d+)?)/);
    if (/\bvolume\b/.test(n) && (/sphere/.test(n) || /boule/.test(n)) && mVolSphere) {
      const r = parseFloat(mVolSphere[1].replace(",", "."));
      const v = (4 / 3) * Math.PI * Math.pow(r, 3);
      return {
        traite: true,
        outil: "geometrie",
        texte: `Volume de la sphère de rayon ${r} = ${Math.round(v * 100) / 100}.`,
        details: { volume: v },
      };
    }
    if (/\bpythagore|hypotenuse|hypoténuse\b/.test(n)) {
      const nums = [...n.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => parseFloat(m[1].replace(",", ".")));
      if (nums.length >= 2) {
        const a = nums[0],
          b = nums[1];
        const h = Math.sqrt(a * a + b * b);
        return {
          traite: true,
          outil: "geometrie",
          texte: `Pythagore : côtés ${a} et ${b} → hypoténuse ${Math.round(h * 100) / 100}.`,
          details: { hypotenuse: h },
        };
      }
      return {
        traite: false,
        outil: "geometrie",
        raison: "Pythagore : donne 2 côtés (ex : Pythagore côtés 3 et 4).",
      };
    }
    return { traite: false, outil: "geometrie", raison: "Pas un calcul de géométrie locale." };
  }
  // --- 13. Couleurs ---
  couleurs({ texte = "" } = {}) {
    const n = normTxt(texte);
    const mHex = texte.match(/#[0-9a-fA-F]{6}/);
    if (/\b(hex|rgb|rvb|couleur|complementaire)\b/.test(n) && mHex) {
      const rgb = hexVersRgb(mHex[0]);
      if (/\bcomplementaire\b/.test(n)) {
        const comp = couleurComplementaire(mHex[0]);
        return {
          traite: true,
          outil: "couleurs",
          texte: `Complémentaire de ${mHex[0]} = ${comp} (RGB ${hexVersRgb(comp).r}, ${hexVersRgb(comp).g}, ${hexVersRgb(comp).b}).`,
          details: { hex: mHex[0], complementaire: comp },
        };
      }
      if (/\brgb|rvb\b/.test(n))
        return {
          traite: true,
          outil: "couleurs",
          texte: `${mHex[0]} en RGB = rgb(${rgb.r}, ${rgb.g}, ${rgb.b}).`,
          details: { hex: mHex[0], rgb },
        };
      return {
        traite: true,
        outil: "couleurs",
        texte: `${mHex[0]} = RGB (${rgb.r}, ${rgb.g}, ${rgb.b}).`,
        details: { hex: mHex[0], rgb },
      };
    }
    const mRgb =
      n.match(/rgb\s*\(?\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/) ||
      n.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:en hex|hex)/);
    if (/\b(hex|rgb|rvb|couleur)\b/.test(n) && mRgb) {
      const hex = rgbVersHex(mRgb[1], mRgb[2], mRgb[3]);
      if (hex)
        return {
          traite: true,
          outil: "couleurs",
          texte: `RGB (${mRgb[1]}, ${mRgb[2]}, ${mRgb[3]}) en HEX = ${hex}.`,
          details: { rgb: [Number(mRgb[1]), Number(mRgb[2]), Number(mRgb[3])], hex },
        };
    }
    return {
      traite: false,
      outil: "couleurs",
      raison: "Couleur : donne un HEX (#FF0000) ou un RGB (255, 0, 0).",
    };
  }
  // --- 14. Cuisine (conversions standards, approx) ---
  cuisine({ texte = "" } = {}) {
    const n = normTxt(texte);
    const mTasseMl = n.match(
      /(\d+(?:[.,]\d+)?)\s*(tasse|tasses)\s+en\s*(ml|millilitre|millilitres|cl|litre|litres|l)/,
    );
    if (mTasseMl) {
      const v = parseFloat(mTasseMl[1].replace(",", "."));
      const ml = v * 250;
      const cible = mTasseMl[3];
      let out = cible.startsWith("cl") ? ml / 10 : cible.startsWith("l") ? ml / 1000 : ml;
      const unite = cible.startsWith("cl") ? "cl" : cible.startsWith("l") ? "L" : "ml";
      return {
        traite: true,
        outil: "cuisine",
        texte: `${v} tasse(s) = ${Math.round(out * 100) / 100} ${unite} (1 tasse ≈ 250 ml).`,
        details: { ml },
      };
    }
    const mCasMl = n.match(
      /(\d+(?:[.,]\d+)?)\s*(cuillere|cuillères|cuillere a soupe|cuilleres a soupe)\s*(?:a soupe)?\s+en\s*(ml|cl)/,
    );
    if (/cuillere/.test(n) && /soupe/.test(n) && mCasMl) {
      const v = parseFloat(mCasMl[1].replace(",", "."));
      const ml = v * 15;
      return {
        traite: true,
        outil: "cuisine",
        texte: `${v} cuillère(s) à soupe = ${ml} ml (1 c.à.s. ≈ 15 ml).`,
        details: { ml },
      };
    }
    const mCacMl =
      n.match(/(\d+(?:[.,]\d+)?)\s*cuillere.*cafe.*en\s*(ml|cl)/) ||
      n.match(/(\d+(?:[.,]\d+)?)\s*cuillere a cafe\s+en\s*(ml|cl)/);
    if (/cuillere/.test(n) && /cafe/.test(n) && mCacMl) {
      const v = parseFloat(mCacMl[1].replace(",", "."));
      const ml = v * 5;
      return {
        traite: true,
        outil: "cuisine",
        texte: `${v} cuillère(s) à café = ${ml} ml (1 c.à.c. ≈ 5 ml).`,
        details: { ml },
      };
    }
    const mTasseG = n.match(
      /(\d+(?:[.,]\d+)?)\s*(tasse|tasses)\s*(?:de\s*)?(farine|sucre)\s+en\s*(g|gramme|grammes)/,
    );
    if (mTasseG) {
      const v = parseFloat(mTasseG[1].replace(",", "."));
      const ing = mTasseG[3];
      const parTasse = ing === "farine" ? 120 : 200;
      return {
        traite: true,
        outil: "cuisine",
        texte: `${v} tasse(s) de ${ing} ≈ ${v * parTasse} g (1 tasse de ${ing} ≈ ${parTasse} g).`,
        details: { grammes: v * parTasse },
      };
    }
    return {
      traite: false,
      outil: "cuisine",
      raison: "Cuisine : donne une conversion (ex : convertis 2 tasses en ml, 2 tasses de farine en g).",
    };
  }
  // --- 15. Jeux & tirages ---
  jeuxTirages({ texte = "" } = {}) {
    const n = normTxt(texte);
    if (/\bpierre.*feuille.*ciseaux|pierre feuille ciseaux|shifumi\b/.test(n)) {
      const choixJoueur = /pierre/.test(n)
        ? "pierre"
        : /feuille/.test(n)
          ? "feuille"
          : /ciseaux/.test(n)
            ? "ciseaux"
            : null;
      const choix = ["pierre", "feuille", "ciseaux"];
      const ordi = choix[Math.floor(Math.random() * 3)];
      if (!choixJoueur)
        return {
          traite: true,
          outil: "jeuxTirages",
          texte: `Pierre, feuille, ciseaux : je joue ${ordi}. Dis-moi ton choix (ex : pierre feuille ciseaux : pierre).`,
          details: { ordi },
        };
      let res = "Égalité !";
      if (
        (choixJoueur === "pierre" && ordi === "ciseaux") ||
        (choixJoueur === "feuille" && ordi === "pierre") ||
        (choixJoueur === "ciseaux" && ordi === "feuille")
      )
        res = "Tu gagnes !";
      else if (choixJoueur !== ordi) res = "Je gagne !";
      return {
        traite: true,
        outil: "jeuxTirages",
        texte: `Tu joues ${choixJoueur}, je joue ${ordi}. ${res}`,
        details: { joueur: choixJoueur, ordi, resultat: res },
      };
    }
    const mTireNb = n.match(/tire (?:un )?nombre entre (\d+)\s*(?:et|a)\s*(\d+)/);
    if (/\btire.*nombre\b/.test(n) && mTireNb) {
      const a = Number(mTireNb[1]),
        b = Number(mTireNb[2]);
      const lo = Math.min(a, b),
        hi = Math.max(a, b);
      const r = lo + Math.floor(Math.random() * (hi - lo + 1));
      return {
        traite: true,
        outil: "jeuxTirages",
        texte: `Nombre tiré entre ${lo} et ${hi} : ${r}.`,
        details: { min: lo, max: hi, tirage: r },
      };
    }
    const mLoto =
      n.match(/tire (\d+) nombres? entre (\d+)\s*(?:et|a)\s*(\d+)/) || n.match(/loto.*(\d+) nombres?/);
    if ((/\bloto\b/.test(n) || /tire \d+ nombres/.test(n)) && mLoto) {
      const count = Number(mLoto[1]);
      const lo = mLoto[2] ? Number(mLoto[2]) : 1;
      const hi = mLoto[3] ? Number(mLoto[3]) : 49;
      if (count > hi - lo + 1)
        return { traite: false, outil: "jeuxTirages", raison: "Loto : trop de nombres pour l'intervalle." };
      const pool = [];
      for (let i = lo; i <= hi; i++) pool.push(i);
      const tirage = [];
      for (let i = 0; i < count; i++) {
        const idx = Math.floor(Math.random() * pool.length);
        tirage.push(pool.splice(idx, 1)[0]);
      }
      tirage.sort((a, b) => a - b);
      return {
        traite: true,
        outil: "jeuxTirages",
        texte: `Tirage loto (${count} nombres entre ${lo} et ${hi}) : ${tirage.join(", ")}.`,
        details: { tirage },
      };
    }
    return { traite: false, outil: "jeuxTirages", raison: "Pas un jeu/tirage local." };
  }

  // --- Dispatcher : appelé UNIQUEMENT après comprendre(), jamais à la place du cerveau ---
  peutTraiter({ texte = "", comprehension = null, fichier = null } = {}) {
    const nn = normTxt(texte);
    if (
      /\b(code|fonction|programme|script)\b/.test(nn) &&
      /\b(ecris|ecrire|fais|faire|corrige|aide|programme|fonction|script|code)\b/.test(nn) &&
      !/\b(squelette json|uuid|base64|slug)\b/.test(nn)
    )
      return null;
    // Ordre : limites d'abord, puis outils les plus spécifiques (cuisine / couleurs / codes / géométrie / dates / finances / nombres / texte / listes / jeux),
    // puis générateur / calculs / atelier / recherche. Chaque outil retourne traite:false si son motif strict ne match pas, on passe au suivant.
    const essais = [
      () => this.limitesLocales({ texte }),
      () => this.cuisine({ texte }),
      () => this.couleurs({ texte }),
      () => this.codesFormats({ texte }),
      () => this.geometrie({ texte }),
      () => this.datesTemps({ texte }),
      () => this.finances({ texte }),
      () => this.nombresAvances({ texte }),
      () => this.texteAvance({ texte, fichier }),
      () => this.listes({ texte }),
      () => this.jeuxTirages({ texte }),
      () => this.generateurUtilitaire({ texte }),
      () => this.calculsConversions({ texte, comprehension }),
      () => this.atelierTexte({ texte, fichier }),
      () => this.rechercheLocale({ texte }),
    ];
    for (const fn of essais) {
      try {
        const r = fn();
        if (r && r.traite) return r;
      } catch {}
    }
    return null;
  }
  executer({ texte = "", comprehension = null, fichier = null } = {}) {
    const r = this.peutTraiter({ texte, comprehension, fichier });
    if (!r) return { traite: false, outil: null, texte: "" };
    return {
      traite: true,
      outil: r.outil,
      texte: r.texte,
      details: r.details || null,
      via: "sacoche-0-credit",
    };
  }
}
