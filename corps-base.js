// corps-base.js — Le corps de base d’Onnaïa (OnnaiaCorps puis v1.1) : flux complet d'une demande
// avec les organes.
import { OnnaiaAnnuaire } from "./annuaire-ia.js";
import { analyserCombien, estFactuel } from "./calcul-combien.js";
import { comprendre } from "./comprendre.js";
import { construireCharge } from "./contexte-conversation.js";
import { CacheSimple, deciderChemin } from "./decision-locale.js";
import { classifierErreur, messagePanne } from "./erreurs-livraison.js";
import { informerFichier } from "./informateur-fichiers.js";
import {
  ajouterMemoire,
  detecterCorrection,
  estDoublonHistorique,
  mettreAJourMemoire,
} from "./memoire-souvenirs.js";
import { OnnaiaNerfs } from "./organes.js";
import { extraireCalcul, nfr } from "./outils-locaux.js";
import { OnnaiaSacoche } from "./sacoche.js";
import { appelerFonctionnalite } from "./transport-ia.js";
import { normTxt, normaliserOral } from "./utilitaires-texte.js";
import { VERSION_CORPS } from "./version-corps.js";
import { voixOnnaia } from "./voix-onnaia.js";

export class OnnaiaCorps {
  constructor() {
    this.historique = [];
    this.memoires = [];
    this.cache = new CacheSimple(100);
    this.stats = { appels: 0, local: 0, externe: 0, pannes: 0 };
    this.version = VERSION_CORPS;
    // SACOCHE v21 : accrochée en permanence, dans son propre compartiment. Ne décide jamais de l'intention.
    this.sacoche = new OnnaiaSacoche(this);
    // ANNUAIRE v23/v27 FUSIONNÉ : carnet d'adresses fonctionnalité -> transport(s). Ne décide jamais de l'intention.
    // C'est un ORGANE du corps, pas un service à aller chercher. Créé une fois ici, il reste avec le corps, en mémoire.
    // this.annuaire et this.carnet pointent vers le MÊME objet : le corps l'a toujours avec soi.
    this.annuaire = new OnnaiaAnnuaire(this);
    this.carnet = this.annuaire;
  }
  async recevoir({ texte, fichier = null, transport = null }) {
    const texteOral = normaliserOral(texte);
    // 1. YEUX : informer, pas décider
    const infoFichier = informerFichier(fichier);
    // 2. COEUR : retenir si c'est une info utilisateur
    // ANTI-DOUBLON + CORRECTION v1.9 : si c'est une correction, on met à jour, on ne rajoute pas une 2e ligne contradictoire.
    const corrBase = detecterCorrection(texteOral);
    if (corrBase.estCorrection) {
      const majBase = mettreAJourMemoire(this.memoires, corrBase);
      this.memoires = majBase.memoires;
    } else {
      const mem = ajouterMemoire(texteOral);
      if (mem && !this.memoires.some((m) => normTxt(m.texte) === normTxt(mem.texte))) this.memoires.push(mem);
    }
    // 3. CERVEAU : v19
    const decision = comprendre(texteOral, this.historique);
    const intent = decision.intent;
    // 4. ESTOMAC : chemin
    const fact = estFactuel(texteOral);
    const chemin = deciderChemin({ intent, texte: texteOral, fichier, estFactuel: fact });
    // Cache 0 crédit : même question déjà répondue
    if (chemin !== "outils_fichier") {
      const cached = this.cache.get(texteOral);
      if (cached) return { ...cached, fromCache: true, chemin, decision };
    }
    // 5. LOCAL : simple, sans IA externe
    if (chemin === "local") {
      this.stats.local++;
      const reponse = voixOnnaia(reponseLocale(texteOral));
      const out = { from: "Onnaïa", intent, chemin, decision, texte: reponse, via: "local-0-credit" };
      if (!estDoublonHistorique(this.historique, texteOral))
        this.historique.push({ intent, text: texteOral }); // pas de cache : l'heure ou le hasard changent
      return out;
    }
    if (chemin === "outils_fichier") {
      // On informe, on ne fait pas semblant d'avoir appelé une IA
      const reponse = voixOnnaia(
        `J'ai regardé ton fichier : ça ressemble à ${infoFichier?.label || "un fichier"}. Dis-moi ce que tu veux que j'en fasse : ${infoFichier?.actions?.join(", ") || "résumer"}.`,
      );
      const out = {
        from: "Onnaïa",
        intent,
        chemin,
        decision,
        texte: reponse,
        via: "outils-yeux",
        infoFichier,
      };
      if (!estDoublonHistorique(this.historique, texteOral))
        this.historique.push({ intent, text: texteOral });
      return out;
    }
    if (chemin === "outils_recherche_puis_externe" && !transport) {
      // Sans transport, on dit la vérité : on a la question factuelle, mais pas d'IA branchée
      const reponse = voixOnnaia(
        "C'est une question factuelle. Je n'ai pas d'IA externe branchée pour le moment pour la vérifier, donc je ne vais pas inventer de réponse.",
      );
      return { from: "Onnaïa", intent, chemin, decision, texte: reponse, via: "outils-sans-transport" };
    }
    // 6. PEAU : charge minimum
    const charge = construireCharge({ question: texteOral, fichier, memoires: this.memoires });
    const messages = this.construireMessages(charge);
    // 7. JAMBES : vers la fonctionnalité
    try {
      this.stats.appels++;
      this.stats.externe++;
      const res = await appelerFonctionnalite({ fonctionnalite: intent, messages, transport });
      const texteFinal = voixOnnaia(res.texte);
      const out = {
        from: "Onnaïa",
        intent,
        chemin,
        decision,
        texte: texteFinal,
        via: "externe-fonctionnalite:" + intent,
        essais: res.essais,
      };
      if (!estDoublonHistorique(this.historique, texteOral))
        this.historique.push({ intent, text: texteOral });
      this.cache.set(texteOral, out);
      return out;
    } catch (e) {
      this.stats.pannes++;
      const cls = classifierErreur(e);
      const reponse = voixOnnaia(messagePanne(cls.kind));
      return {
        from: "Onnaïa",
        intent,
        chemin,
        decision,
        texte: reponse,
        via: "panne:" + cls.kind,
        erreur: cls,
        panne: true,
      };
    }
  }
}

function reponseLocale(texte) {
  const n = normTxt(texte);
  // FIX v1.6 COMBIEN : réponse directe pour calcul pur / prix / problème
  const _acR = analyserCombien(texte);
  if (_acR && _acR.type === "calcul_pur") return _acR.explication;
  if (_acR && _acR.type === "calcul_prix") return _acR.explication;
  if (_acR && _acR.type === "calcul_probleme") return _acR.explication;
  if (/^(bonjour|salut|hello|coucou|bonsoir)/.test(n))
    return "Bonjour ! Je suis Onnaïa. Pose-moi une question.";
  if (/^merci/.test(n)) return "Avec plaisir !";
  if (/^(qui es[- ]tu|tu es[- ]qui|presente[- ]toi)/.test(n))
    return "Je suis Onnaïa, une assistante qui répond seule aux demandes simples et choisit une fonctionnalité quand c'est nécessaire.";
  // FIX v1.4 MATH : on cherche le calcul PARTOUT, pas seulement en début.
  // "Calcule 12*8 stp" / "Combien font 12*8 ?" / "C'est combien 45+55 ?" doivent donner le résultat.
  // FIX v2.0 % : "55 % dee 130", "60 euh % dde 90", "26 % ed 70", "61 % e 20", "55 % d 190" = "de" avec fautes/fillers. On tolère "dee/dde/ed/e/d" et "euh" entre les morceaux.
  const mPct = n.match(
    /(\d+(?:[.,]\d+)?)\s*(?:euh\s+)?%\s*(?:euh\s+)?(?:de|dee|dde|ed|e|d)\s+(?:euh\s+)?(\d+(?:[.,]\d+)?)/,
  );
  if (mPct) {
    const v = (parseFloat(mPct[1].replace(",", ".")) * parseFloat(mPct[2].replace(",", "."))) / 100;
    return `${mPct[1]} % de ${mPct[2]} = **${nfr(v, 4)}**`;
  }
  const ex = extraireCalcul(n.replace(/\beuh\s+/g, ""));
  if (ex) return `${ex.expression} = **${nfr(ex.valeur, 6)}**`;
  if (/^[\d\s+\-*/().,^%x×÷]+$/.test(n) && /[+\-*/^x×÷]/.test(n)) {
    try {
      const expr = n
        .replace(/,/g, ".")
        .replace(/[x×]/g, "*")
        .replace(/÷/g, "/")
        .replace(/\^/g, "**")
        .replace(/%/g, "/100");
      const v = Function('"use strict";return(' + expr + ")")();
      if (typeof v === "number" && isFinite(v)) return `${texte.trim()} = **${nfr(v, 6)}**`;
    } catch {}
  }
  const m = n.match(/^(\d+(?:[.,]\d+)?)\s*%\s*(?:de|dee|dde|ed|e|d)\s+(\d+(?:[.,]\d+)?)/);
  if (m) {
    const v = (parseFloat(m[1].replace(",", ".")) * parseFloat(m[2].replace(",", "."))) / 100;
    return `${m[1]} % de ${m[2]} = **${nfr(v, 4)}**`;
  }
  if (/^(quelle heure est il|il est quelle heure)(?: maintenant)?[ ?!.]*$/.test(n))
    return "Il est " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + ".";
  if (/^(pile ou face)[ ?!.]*$/.test(n)) return Math.random() < 0.5 ? "Pile !" : "Face !";
  return "Je suis Onnaïa. Dis-moi ce dont tu as besoin.";
}

// ---------- ONNAÏA CORPS v1.1 — flux complet avec nouveaux organes ----------
export class OnnaiaCorpsV11 extends OnnaiaCorps {
  constructor() {
    super();
    this.nerfs = new OnnaiaNerfs();
    this.version = "1.1";
  }
}
