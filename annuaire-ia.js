// annuaire-ia.js — L'annuaire des IA (OnnaiaAnnuaire) : quelle IA pour quelle fonction, du moins
// cher au plus cher, pannes, quotas, mesures de réussite, bascule silencieuse.
import { classifierErreur, estFacturation, estSurcharge, texteErreur } from "./erreurs-livraison.js";
import { appelerFonctionnalite, estimerJetons } from "./transport-ia.js";
const RELAIS_ONNAIA = new Set(["cloudflare", "groq", "openrouter"]); // IA payées par Onnaïa, servies par son relais

export class OnnaiaAnnuaire {
  constructor(corps = null) {
    this.corps = corps;
    this.entrees = new Map(); // id -> { id, transport, fonctionnalites, priorite, tags, actif, meta, panneJusqua }
    this.pannesFourn = new Map(); // fournisseur -> { jusqua, kind, raison }
    this.echecsRecents = new Map(); // fournisseur -> [{ t, id, kind }]
    this.surPanne = null; // rappel facultatif (journal)
    this.reglage = {};
    this.prefere = null; // IA de la conversation en cours : gardée tant qu'elle convient (réponses cohérentes)
    this.statsInit = {}; // mesures enregistrées lors des sessions précédentes (id -> { n, ok, lat })
    this.surStats = null; // rappel facultatif : sauvegarde des mesures
    this.dispo = null; // catalogue vérifié par le relais : { fournisseur: [modèles disponibles] }
  }
  // ---- Classement appris : chaque IA est jugée sur ses résultats réels (réussite, rapidité du premier mot) ----
  // Moyennes « qui oublient » (les résultats récents comptent plus), avec un a priori bienveillant pour une IA jamais essayée.
  restaurerStats(e) {
    const s = this.statsInit && this.statsInit[e.id];
    if (s && typeof s.n === "number") e.st = { n: +s.n || 0, ok: +s.ok || 0, lat: +s.lat || 0 };
  }
  noterResultat(e, ok, ms) {
    const d = 0.85,
      st = (e.st ??= { n: 0, ok: 0, lat: 0 });
    st.n = st.n * d + 1;
    st.ok = st.ok * d + (ok ? 1 : 0);
    if (ok && ms > 0) st.lat = st.lat ? Math.round(st.lat * 0.7 + ms * 0.3) : Math.round(ms);
    try {
      this.surStats && this.surStats(e);
    } catch {}
    try {
      this.surMesure && this.surMesure(e, ok, ms);
    } catch {}
  }
  fiabilite(e) {
    const st = e.st || { n: 0, ok: 0 };
    return (st.ok + 2) / (st.n + 3);
  }
  // AVIS DE L'UTILISATEUR (👍/👎, duel à l'aveugle) : le routeur apprend quelle IA répond le mieux à chaque type de demande.
  // avis[id][fonctionnalité] = { p: votes pour, n: votes contre }. Il faut au moins 2 votes pour bouger un niveau.
  noterAvis(id, fonctionnalite = "general", dp = 0, dn = 0) {
    if (!id) return;
    const f = String(fonctionnalite || "general").toLowerCase(),
      a = ((this.avis ??= {})[id] ??= {}),
      v = (a[f] ??= { p: 0, n: 0 });
    v.p = Math.max(0, v.p + dp);
    v.n = Math.max(0, v.n + dn);
    try {
      const e = this.entrees.get(id);
      if (e && e.meta && e.meta.reg && this.registre) this.registre.noterAvis(e.meta.reg.m, f, dp, dn);
    } catch {}
    try {
      this.surAvis && this.surAvis(this.avis);
    } catch {}
  }
  bonusAvis(e, f) {
    const a = this.avis && this.avis[e.id];
    if (!a) {
      try {
        return e.meta && e.meta.reg && this.registre ? this.registre.bonusAvis(e.meta.reg.m, f) : 0;
      } catch {
        return 0;
      }
    } // avis donnés à ce modèle chez un autre fournisseur
    const v = a[f] || a.general;
    if (!v) return 0;
    const tot = v.p + v.n;
    if (tot < 2) return 0;
    const score = (v.p + 1) / (tot + 2);
    return score >= 0.72 ? 1 : score <= 0.34 ? -1 : 0;
  }
  coutEffectif(e) {
    const base = (e.meta?.cout ?? e.priorite ?? 5) * (e.meta?.poids ?? 1);
    const lat = Math.min((e.st && e.st.lat) || 4000, 20000);
    return base * (1 + 3 * (1 - this.fiabilite(e))) * (0.6 + lat / 10000);
  }
  // Catalogue vérifié : un modèle retiré par son fournisseur n'est plus appelé (évite une attente et une erreur inutiles).
  appliquerCatalogue(dispo) {
    this.dispo = dispo && typeof dispo === "object" ? dispo : null;
    const retires = [];
    for (const e of this.entrees.values()) {
      e.horsCatalogue = this.estHorsCatalogue(e);
      if (e.horsCatalogue) retires.push(e.id);
    }
    return retires;
  }
  estHorsCatalogue(e) {
    if (!this.dispo || !e.meta?.modele || e.tags.includes("perso")) return false;
    const f = ["cloudflare", "groq", "openrouter"].find((x) => e.tags.includes(x));
    const liste = f && this.dispo[f];
    return Array.isArray(liste) && liste.length > 0 && !liste.includes(e.meta.modele);
  }
  fournisseurDe(e) {
    const t = (e && e.tags) || [];
    const f = t.find((x) => String(x).startsWith("fourn:"));
    if (f) return String(f).slice(6);
    return ["cloudflare", "puter", "groq", "openrouter"].find((x) => t.includes(x)) || (e && e.id) || "?";
  }
  fournisseurEnPause(f) {
    const p = this.pannesFourn.get(f);
    if (!p) return null;
    if (Date.now() >= p.jusqua) {
      this.pannesFourn.delete(f);
      return null;
    }
    return p;
  }
  modeleEnPause(e) {
    if (!e || !e.panneJusqua) return false;
    if (Date.now() >= e.panneJusqua) {
      e.panneJusqua = 0;
      return false;
    }
    return true;
  }
  poserPanneFournisseur(f, { kind = "unknown", raison = "", dureeMs = 120000, id = null } = {}) {
    const jusqua = Date.now() + dureeMs,
      ex = this.pannesFourn.get(f);
    if (!ex || ex.jusqua < jusqua)
      this.pannesFourn.set(f, { jusqua, kind, raison: String(raison).slice(0, 160) });
    try {
      this.surPanne &&
        this.surPanne({
          niveau: "fournisseur",
          fournisseur: f,
          id,
          kind,
          jusqua,
          raison: String(raison).slice(0, 160),
        });
    } catch {}
  }
  leverPanneFournisseur(f) {
    this.pannesFourn.delete(f);
  }
  // Une IA a échoué : est-ce le MODÈLE (on n'écarte que lui) ou le FOURNISSEUR (on écarte tous ses modèles) ?
  signalerEchec(entree, err, fonction = "") {
    // 3.9.0 : limite du jour d’Onnaïa atteinte (ou compte bloqué) : aucune IA n'est mise de côté ni ralentie
    if (err && (err.kind === "quota_onnaia" || err.kind === "compte_bloque"))
      return { niveau: "aucun", fournisseur: this.fournisseurDe(entree), kind: err.kind };
    if (err && estSurcharge(classifierErreur(err), texteErreur(err))) err.surcharge = true;
    {
      const cl = classifierErreur(err),
        n = this.charge(entree);
      if ((cl.status === 429 || /rate.?limit|too many requests/i.test(texteErreur(err))) && n >= 5) {
        const f0 = this.fournisseurDe(entree);
        (this.limitesApprises ??= {})[f0] = { n: Math.max(4, n - 2), t: Date.now() };
      }
    }
    const f = this.fournisseurDe(entree),
      cls = classifierErreur(err),
      msg = texteErreur(err),
      now = Date.now();
    if (typeof navigator !== "undefined" && navigator.onLine === false)
      return { niveau: "aucun", fournisseur: f, kind: cls.kind }; // pas de réseau : la faute d'aucune IA
    // Demande trop longue pour CE fournisseur (Groq gratuit : 8 000 jetons par minute) : ce n'est ni une panne ni un manque
    // de crédit (le message de Groq parle pourtant de « billing ») : on ne met rien de côté, l'IA suivante prend la demande.
    if (
      /request too large|too large for model|reduce your message size|context.?length|maximum context|too many tokens|prompt is too long|input is too long/i.test(
        msg,
      )
    )
      return { niveau: "aucun", fournisseur: f, kind: "trop_long" };
    // Délai exact donné par le fournisseur (« Please retry in 8h32m43s », « try again in 7.66s ») : on l'utilise tel quel.
    const dm = msg.match(/(?:retry|try again)\s+in\s+((?:\d+(?:\.\d+)?\s*(?:h|m(?!s)|s|ms)\s*)+)/i);
    const attente = dm
      ? [...dm[1].matchAll(/(\d+(?:\.\d+)?)\s*(ms|h|m|s)/gi)].reduce(
          (t, [, v, u]) => t + Number(v) * ({ h: 3600e3, m: 60e3, s: 1e3, ms: 1 }[u.toLowerCase()] || 0),
          0,
        )
      : 0;
    const journalier =
      /per.?day|daily|jour|quotidien|month|mois|insufficient|credit|crédit|balance|funds|allowance|usage.?limit/i.test(
        msg,
      );
    const sansCredit =
      /pre-?paid|purchase|payment method|billing|top[- ]?up|paid balance|subscribe|plans|add usage credits|out of credits/i.test(
        msg,
      );
    const fenetre = (this.echecsRecents.get(f) || []).filter((x) => now - x.t < 120000);
    fenetre.push({ t: now, id: entree.id, kind: cls.kind });
    this.echecsRecents.set(f, fenetre);
    const distincts = (ks) => new Set(fenetre.filter((x) => ks.includes(x.kind)).map((x) => x.id)).size;
    const modele = (ms) => {
      entree.panneJusqua = now + ms;
      try {
        this.surPanne &&
          this.surPanne({
            niveau: "modele",
            fournisseur: f,
            id: entree.id,
            kind: cls.kind,
            jusqua: entree.panneJusqua,
            raison: msg.slice(0, 120),
          });
      } catch {}
      return { niveau: "modele", fournisseur: f, kind: cls.kind };
    };
    const fourn = (ms) => {
      this.poserPanneFournisseur(f, { kind: cls.kind, raison: msg, dureeMs: ms, id: entree.id });
      return { niveau: "fournisseur", fournisseur: f, kind: cls.kind };
    };
    // 3.6.3 OpenRouter gratuit (50 demandes par jour pour tout Onnaïa) : plafond du JOUR atteint → tout OpenRouter attend minuit UTC
    // (remise à zéro), sans réessayer pour rien ; « Provider returned error » = le fournisseur de CE modèle est saturé → ce modèle
    // seul attend 1 min et le modèle gratuit suivant prend la demande ; limite par minute (20) → OpenRouter souffle 1 min.
    if (f === "openrouter" && (cls.kind === "quota" || cls.status === 429)) {
      if (/per.?day|free-models-per-day|daily/i.test(msg)) {
        const d = new Date(now);
        return fourn(
          Math.max(60e3, Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now + 60e3),
        );
      }
      if (/per.?min|free-models-per-min/i.test(msg)) return fourn(60e3);
      return modele(60e3);
    }
    // Quota propre à UN modèle (Gemini : « model: gemini-3-flash … per day ») : seul ce modèle attend, les autres du fournisseur continuent.
    if (cls.kind === "quota" && attente > 0 && /\bmodel\s*[:=]|for model|per model/i.test(msg))
      return modele(Math.min(attente + 5e3, 24 * 3600e3));
    // Google Gemini (offre gratuite) : « You exceeded your current quota » vise UN modèle (quota par modèle et par jour) ;
    // les autres modèles Gemini restent utilisables (journal 3.2 : tout Gemini mis en pause 3 h 40 pour un seul modèle).
    if (/gemini/.test(f) && (cls.kind === "quota" || cls.status === 429))
      return modele(attente > 0 ? Math.min(attente + 5e3, 24 * 3600e3) : 60 * 60e3);
    // Compte sans crédit ou moyen de paiement exigé : inutile de réessayer ce fournisseur avant plusieurs heures
    if (sansCredit && f !== "puter" && !(cls.kind === "quota" && attente > 0)) return fourn(6 * 3600e3);
    // Modèle introuvable, retiré, non autorisé par le relais ou sans hébergeur compatible (OpenRouter : « No endpoints found
    // matching your data policy ») : inutile de le réessayer avant demain. Les autres modèles du fournisseur restent utilisés.
    // Modèle retiré définitivement (Google : « no longer available to new users ») : écarté jusqu'à la mise à jour mensuelle
    // du catalogue (1er du mois suivant), les autres modèles restent. 3.9.0 : plus jamais « 30 jours » à l'aveugle.
    if (/no longer available|deprecated|has been (?:shut ?down|discontinued|removed)|is retired/i.test(msg)) {
      const d = new Date(now);
      return modele(Math.max(3600e3, Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - now + 60e3));
    }
    // Modèle SURCHARGÉ (Google : « experiencing high demand », 503 / 529) : seul CE modèle attend 20 min. Jamais tout le fournisseur :
    // ses petits modèles marchent souvent très bien et épargnent les autres fournisseurs.
    if (estSurcharge(cls, msg)) return modele(20 * 60e3);
    if (
      cls.status === 404 ||
      cls.status === 410 ||
      /no endpoints|data policy|not found|does not exist|model_not_found|non autoris|retir/i.test(msg)
    )
      return modele(24 * 3600e3);
    if (cls.kind === "auth") return fourn(f === "puter" ? 6 * 3600e3 : 30 * 60e3);
    if (cls.kind === "network") return fourn(90e3);
    if (cls.kind === "quota") {
      if (attente > 0)
        return attente > 10 * 60e3
          ? fourn(Math.min(attente + 5e3, 24 * 3600e3))
          : modele(Math.max(attente + 2e3, 15e3));
      if (journalier) return fourn(f === "puter" ? 3 * 3600e3 : 30 * 60e3);
      if (distincts(["quota"]) >= 2) return fourn(90e3);
      return modele(60e3);
    }
    if (cls.kind === "timeout")
      return f === "puter"
        ? fourn(10 * 60e3)
        : distincts(["timeout", "network"]) >= 3
          ? fourn(120e3)
          : modele(3 * 60e3);
    if (cls.status >= 500 && cls.status < 600)
      return distincts(["unknown", "timeout", "network"]) >= 3 ? fourn(120e3) : modele(5 * 60e3);
    if (cls.kind === "empty" || cls.kind === "truncated") return modele(3 * 60e3);
    // 422 « aucune réponse valable » : raté ponctuel du modèle sur CETTE demande → on passe simplement à la suivante, rien n'est bloqué.
    if (cls.status === 422 || /no valid response|try updating messages/i.test(msg))
      return { niveau: "aucun", fournisseur: f, kind: "rate" };
    // 400 encore refusée après adaptation, cause pas claire : ce modèle attend 10 min POUR CETTE TÂCHE seulement (le message
    // complet est au journal pour décider ensuite). Il reste utilisé pour tout le reste.
    if (cls.status === 400 && fonction) {
      (entree.pauseF ??= {})[fonction] = now + 10 * 60e3;
      try {
        this.surPanne &&
          this.surPanne({
            niveau: "tache",
            fournisseur: f,
            id: entree.id,
            kind: cls.kind,
            tache: fonction,
            jusqua: now + 10 * 60e3,
            raison: msg.slice(0, 300),
          });
      } catch {}
      return { niveau: "tache", fournisseur: f, kind: cls.kind };
    }
    return distincts(["unknown"]) >= 4 ? fourn(120e3) : modele(10 * 60e3); // 404 et autres : ce modèle seulement
  }
  etatFournisseurs() {
    const out = {};
    for (const e of this.entrees.values()) {
      const f = this.fournisseurDe(e),
        o = (out[f] ??= { fournisseur: f, modeles: 0, modelesEnPanne: [], pause: null });
      o.modeles++;
      if (this.modeleEnPause(e)) o.modelesEnPanne.push(e.id);
    }
    for (const [f, o] of Object.entries(out)) {
      const p = this.fournisseurEnPause(f);
      if (p) o.pause = { jusqua: p.jusqua, kind: p.kind, raison: p.raison };
    }
    return out;
  }
  ajouter({ id, transport, fonctionnalites = [], priorite = 10, tags = [], description = "" } = {}) {
    if (!id || typeof id !== "string") return { ok: false, raison: "Annuaire : il faut un id." };
    if (typeof transport !== "function")
      return {
        ok: false,
        raison: "Annuaire : il faut une fonction transport({ fonctionnalite, messages, signal, onToken }).",
      };
    const foncts = (fonctionnalites || []).map((f) => String(f).toLowerCase());
    const existe = this.entrees.has(id);
    this.entrees.set(id, {
      id,
      transport,
      fonctionnalites: foncts.length ? foncts : ["general"],
      priorite: Number(priorite) || 10,
      tags: (tags || []).map((t) => String(t).toLowerCase()),
      actif: true,
      panneJusqua: 0,
      appels: 0,
      pannes: 0,
      description: String(description || ""),
    });
    return { ok: true, id, remplace: existe };
  }
  activer(id) {
    const e = this.entrees.get(id);
    if (!e) return { ok: false };
    e.actif = true;
    return { ok: true, id };
  }
  desactiver(id) {
    const e = this.entrees.get(id);
    if (!e) return { ok: false };
    e.actif = false;
    return { ok: true, id };
  }
  // Pour une fonctionnalité : la liste ordonnée des IA disponibles.
  // Ordre : 1) IA personnelles, 2) IA qui atteignent le niveau demandé, 3) Puter (compte de l'utilisateur), 4) la moins coûteuse.
  // Lente ou peu fiable d'après ses résultats réels (premier mot après plus de 12 s, ou échecs répétés)
  // Débit d'écriture (caractères par seconde) : mesuré sur les longues réponses, sinon estimé d'après le fournisseur et la taille
  debit(e) {
    if (e.st && e.st.deb) return e.st.deb;
    const f = this.fournisseurDe(e);
    return (
      { groq: 1500, cloudflare: 150, openrouter: 120, puter: 100 }[f] ||
      ((e.meta?.latPrior || 4000) >= 12000 ? 40 : 120)
    );
  }
  // RÉPARTITION DE LA CHARGE : appels des 60 dernières secondes (par fournisseur et par modèle). Les quotas gratuits sont
  // partagés par tous les utilisateurs du relais : on évite de tout envoyer au même fournisseur (Groq surtout).
  noterAppel(e, long = false) {
    const now = Date.now(),
      m = (this.recents ??= new Map());
    for (const k of [this.fournisseurDe(e), "m:" + e.id, ...(long ? ["L:" + e.id] : [])]) {
      const l = (m.get(k) || []).filter((t) => now - t < 60e3);
      l.push(now);
      m.set(k, l);
    }
  }
  // parModele : "long" = longues écritures (mini-appli, document) de ce modèle seulement
  charge(e, parModele = false) {
    const l =
      this.recents &&
      this.recents.get(parModele === "long" ? "L:" + e.id : parModele ? "m:" + e.id : this.fournisseurDe(e));
    if (!l) return 0;
    const now = Date.now();
    return l.filter((t) => now - t < 60e3).length;
  }
  // LIMITE DE VITESSE APPRISE (jamais imposée) : aucune limite par défaut (une clé payante n'est jamais freinée). Seulement quand
  // un fournisseur répond « trop de demandes » (429), on retient combien d'appels il avait reçus dans la minute et on reste un peu
  // en dessous pour CETTE clé. Ne joue que sur le choix de la prochaine IA : un travail en cours (vidéo…) n'est jamais coupé.
  // Une limite apprise expire au bout d'une heure (la clé a pu passer en payant) et disparaît si la clé est changée.
  limiteMinute(e) {
    const l = this.limitesApprises && this.limitesApprises[this.fournisseurDe(e)];
    if (!l) return 0;
    if (Date.now() - l.t > 3600e3) {
      delete this.limitesApprises[this.fournisseurDe(e)];
      return 0;
    }
    return l.n;
  }
  limiteAtteinte(e) {
    const l = this.limiteMinute(e);
    return l > 0 && this.charge(e) >= l;
  }
  // Fournisseur précieux : très rapide et très demandé → gardé pour les vraies réponses, pas pour les petites tâches internes.
  estPrecieux(e) {
    return this.fournisseurDe(e) === "groq";
  }
  latAttendue(e) {
    const st = e.st;
    return st && st.n >= 1 && st.lat ? st.lat : e.meta?.latPrior || 4000;
  }
  estLente(e) {
    const st = e.st;
    return this.latAttendue(e) > 12000 || (!!st && st.n >= 1 && this.fiabilite(e) < 0.45);
  }
  // Fournisseur d'une IA tel qu'on peut le forcer : « groq », « nvidia » (clé perso « NVIDIA »), « cloudflare »…
  nomForcable(e) {
    const f = this.fournisseurDe(e);
    return String(f)
      .replace(/^perso-/, "")
      .replace(/^cf$/, "cloudflare");
  }
  // Pour une fonctionnalité : la liste ordonnée des IA disponibles.
  // Ordre : fournisseur forcé seulement (si demandé) ; puis IA personnelles RAPIDES, IA qui atteignent le niveau demandé,
  // IA de la conversation, Puter, puis la moins coûteuse (coût réel = tarif × fiabilité × rapidité apprises).
  // rapide : petite tâche (traduction, JSON d'une action, recherches) → la plus rapide parmi celles qui ont le niveau.
  // 3.6.2 : un fournisseur qui a déjà trop de demandes en cours (Pollinations : 2) passe en fin de liste
  sature(e) {
    const f = this.fournisseurDe(e);
    if (!/pollinations/.test(f)) return false;
    const o = globalThis.__nxOccupation;
    return !!o && o("gen.pollinations.ai") >= 2;
  }
  // 3.6.3 : « devant » = identifiants à placer en tête, dans cet ordre (ex. l'arbitre : Granite, puis Llama 3.3 70B en secours)
  listerPour(fonctionnalite, opts = {}) {
    let l = this._listerPour(fonctionnalite, opts);
    if (l.some((e) => this.sature(e)))
      l = [...l.filter((e) => !this.sature(e)), ...l.filter((e) => this.sature(e))];
    const dv = Array.isArray(opts.devant) ? opts.devant : [];
    if (!dv.length) return l;
    const tete = dv.map((id) => l.find((e) => e.id === id)).filter(Boolean);
    return [...tete, ...l.filter((e) => !tete.includes(e))];
  }
  // 3.6.3 : Groq proche de sa limite par minute (8 000 jetons, environ 5 réponses) : 4 appels ou plus à ce modèle dans la minute
  // 3.7 : dès 3 appels dans la minute (simulation du 3/12 : encore 2 refus « trop vite »), OpenRouter prend la suite plus tôt
  groqProcheLimite(e) {
    return this.fournisseurDe(e) === "groq" && this.charge(e, true) >= 3;
  }
  _listerPour(fonctionnalite, { forcer = null, rapide = false } = {}) {
    const f = String(fonctionnalite || "").toLowerCase();
    let cands = [...this.entrees.values()].filter(
      (e) =>
        e.actif &&
        !e.horsCatalogue &&
        e.fonctionnalites.includes(f) &&
        !(e.pauseF && e.pauseF[f] > Date.now()) &&
        !this.modeleEnPause(e) &&
        !this.fournisseurEnPause(this.fournisseurDe(e)) &&
        !this.limiteAtteinte(e),
    );
    if (forcer) {
      const vf = String(forcer).toLowerCase();
      cands = cands.filter((e) => this.nomForcable(e) === vf || this.fournisseurDe(e) === vf);
    }
    if (f === "vision" || !cands.some((e) => e.meta))
      return cands.sort(
        (a, b) =>
          (this.estLente(a) ? 1 : 0) - (this.estLente(b) ? 1 : 0) ||
          a.priorite - b.priorite ||
          a.id.localeCompare(b.id),
      );
    const rg = this.reglage || {};
    const niv = f === "code" && (rg.niveau || 3) >= 4 ? 5 : rg.niveau || 3;
    const lvl = (e) => Math.max(1, Math.min(6, (e.meta?.niveau?.[f] ?? 3) + this.bonusAvis(e, f))),
      cout = (e) => this.coutEffectif(e),
      lat = (e) => this.latAttendue(e);
    const vitesse = (e) => {
      const l = lat(e);
      return l <= 3000 ? 0 : l <= 8000 ? 1 : 2;
    };
    const lente = (e) => (this.estLente(e) ? 1 : 0);
    const ok = (e) => (lvl(e) >= niv ? 0 : 1);
    const pref = (e) => (e.id === this.prefere ? 0 : 1);
    // LONGUE RÉPONSE (mini-appli, document) : parmi les IA qui ont le niveau, celle qui ÉCRIT le plus vite (débit mesuré, sinon estimé)
    // Un modèle qui vient d'écrire une longue réponse (moins d'une minute) a souvent épuisé son quota par minute (erreur 429) : il passe après.
    if (rg.long) {
      const deb = (e) => this.debit(e),
        plein = (e) => (this.charge(e, "long") >= 1 ? 1 : 0);
      // Si la meilleure vient d'écrire, une IA rapide d'un cran en dessous (ex. Groq 20b, testée puis corrigée ensuite) vaut mieux qu'une IA 10 fois plus lente.
      const ok2 = (e) => (lvl(e) >= niv || (lvl(e) >= niv - 1 && deb(e) >= 500) ? 0 : 1);
      const rapideL = (e) => (deb(e) >= 500 ? 0 : 1);
      return cands.sort(
        (a, b) =>
          ok2(a) - ok2(b) ||
          lente(a) - lente(b) ||
          plein(a) - plein(b) ||
          rapideL(a) - rapideL(b) ||
          ok(a) - ok(b) ||
          deb(b) - deb(a) ||
          lvl(b) - lvl(a) ||
          a.id.localeCompare(b.id),
      );
    }
    // PETITE TÂCHE INTERNE (arbitre, recherches, traduction) : une IA rapide (moins de 4 s), en épargnant Groq et le fournisseur
    // le plus sollicité de la dernière minute. Groq reste utilisé si personne d'autre n'est assez rapide.
    // 3.6.3 (C-1) : les petites tâches internes passent d'abord par Cloudflare (neurones bon marché), pour épargner Groq ;
    // jamais par le modèle Cloudflare cher (Qwen 3.8 27B : 0,45 $ par million de jetons).
    const cfCher = (e) => this.fournisseurDe(e) === "cloudflare" && (e.meta?.cout ?? 0) >= 9;
    if (rapide || rg.rapide) {
      const vite = (e) => (lat(e) <= 4000 ? 0 : 1),
        poids = (e) => this.charge(e) + (this.estPrecieux(e) ? 4 : 0);
      // 3.9.1 (grande simulation) : la réserve gratuite Cloudflare (10 000 neurones par jour) était vide après ~85 messages,
      // pendant que Groq n'avait servi que ~7 % de sa limite du jour. Seuls les très petits modèles Cloudflare (granite,
      // llama 8B…) restent devant ; les moyens (gpt-oss-20b, mistral…) passent après Groq, le cher en dernier.
      const cfPetit = (e) => (e.meta?.cout ?? 9) <= 2;
      const rangR = (e) =>
        cfCher(e) ? 3 : this.fournisseurDe(e) === "cloudflare" ? (cfPetit(e) ? 0 : 2) : 1;
      // un très gros modèle (2 niveaux au-dessus du besoin) passe après : inutile de dépenser une grosse IA (ou le quota d'une clé) pour un mot
      const gros = (e) => (lvl(e) >= niv + 2 ? 1 : 0);
      // fournisseur payé au crédit (Pollinations…) : jamais dépensé pour une petite tâche interne s'il y a une autre IA
      const credit = (e) => (/pollinations/.test(this.fournisseurDe(e)) ? 1 : 0);
      // quotas des clés de l'utilisateur épargnés pour ces petites tâches : une IA commune rapide passe devant
      const cle = (e) => (e.tags.includes("perso") ? 1 : 0);
      return cands.sort(
        (a, b) =>
          ok(a) - ok(b) ||
          credit(a) - credit(b) ||
          lente(a) - lente(b) ||
          rangR(a) - rangR(b) ||
          vite(a) - vite(b) ||
          cle(a) - cle(b) ||
          gros(a) - gros(b) ||
          poids(a) - poids(b) ||
          lat(a) - lat(b) ||
          cout(a) - cout(b) ||
          a.id.localeCompare(b.id),
      );
    }
    // CONVERSATION VOCALE (réponse courte, lue à voix haute) : on attend une réponse en 1 à 2 s → parmi les IA qui ont le niveau,
    // la plus RAPIDE d'abord (journal 3.2.1 : 4,6 s perdues sur un modèle lent avant de passer à une IA qui répond en 1 s).
    // PETITE PHRASE (« comment ça va ? », « merci », « c'était long ») : même niveau exigé, mais la plus RAPIDE d'abord.
    // 3.6.2 : pour une petite phrase ou la voix, une IA gratuite rapide passe AVANT une IA payée au crédit (Pollinations) :
    // inutile de dépenser du crédit (et d'occuper le compte) pour « ça va ? ».
    if (this.vocal || rg.petit) {
      const credit = (e) => (/pollinations/.test(this.fournisseurDe(e)) ? 1 : 0);
      // 3.6.3 (D-1) : PETITE PHRASE (hors voix) : un petit modèle Cloudflare d'abord (Groq gardé pour les vraies questions),
      // Groq en secours ; les clés de l'utilisateur gardent leur place ; jamais le modèle Cloudflare cher.
      if (rg.petit && !this.vocal) {
        const fo = (e) => this.fournisseurDe(e);
        const rangP = (e) =>
          cfCher(e)
            ? 3
            : (fo(e) === "cloudflare" && (e.meta?.cout ?? 9) <= 4) || (e.tags.includes("perso") && !credit(e))
              ? 0
              : fo(e) === "groq"
                ? 1
                : 2;
        return cands.sort(
          (a, b) =>
            ok(a) - ok(b) ||
            lente(a) - lente(b) ||
            credit(a) - credit(b) ||
            rangP(a) - rangP(b) ||
            vitesse(a) - vitesse(b) ||
            cout(a) - cout(b) ||
            lat(a) - lat(b) ||
            lvl(b) - lvl(a) ||
            a.id.localeCompare(b.id),
        );
      }
      return cands.sort(
        (a, b) =>
          ok(a) - ok(b) ||
          lente(a) - lente(b) ||
          credit(a) - credit(b) ||
          vitesse(a) - vitesse(b) ||
          lat(a) - lat(b) ||
          lvl(b) - lvl(a) ||
          a.id.localeCompare(b.id),
      );
    }
    // Réponse : à qualité et rapidité égales, le modèle le moins sollicité de la dernière minute passe devant (répartition).
    const occupe = (e) => (this.charge(e, true) >= 3 ? 1 : 0);
    // Règle de choix (décidée avec l'éditeur) : QUALITÉ d'abord, puis DÉLAI (rapide, moyen, lent), puis COÛT en jetons.
    // Clés de l'utilisateur : devant à qualité ET rapidité égales (jamais devant une IA commune plus rapide ou meilleure).
    // 3.6.3 : IA communes dans cet ordre (plan décidé avec l'éditeur) : Groq d'abord (ses modèles se partagent la charge :
    // celui qui approche sa limite par minute passe après les autres), puis OpenRouter (gratuit, 50 demandes par jour), puis
    // Cloudflare (lent, réservé au secours) ; un modèle Groq proche de sa limite passe en dernier. Les clés de l'utilisateur et
    // Puter gardent leur place (rang 0). La qualité minimale (niveau exigé) reste toujours prioritaire.
    const rang = (e) => {
      const fo = this.fournisseurDe(e);
      return fo === "groq"
        ? this.groqProcheLimite(e)
          ? 3
          : 0
        : fo === "openrouter"
          ? 1
          : fo === "cloudflare"
            ? cfCher(e)
              ? 2.5
              : 2
            : 0;
    };
    // 3.9.2 : NOTE GLOBALE (décidée avec l'éditeur) : ni la meilleure, ni la moins chère, ni la plus rapide, mais le meilleur
    // compromis parmi les IA qui ont le niveau exigé (seuil obligatoire, jamais en dessous) :
    //  - qualité au-dessus du seuil : un petit bonus qui diminue (une très grosse IA pour une question simple ne gagne presque rien) ;
    //  - coût réel pour l'utilisateur (Puter, clé perso : prix au million de jetons) ; pour les réserves communes d’Onnaïa, leur
    //    tension du moment (Groq proche de sa limite, Cloudflare…) et, si l'utilisateur a ses propres IA (Puter, clé) qui ont
    //    le niveau, une pénalité : ses IA passent devant pour épargner les réserves partagées par tous ;
    //  - délai mesuré (au-delà de 3 s), fiabilité réelle, charge de la dernière minute ;
    //  - niveau seulement estimé (modèle jamais mesuré) : petite prudence, corrigée ensuite par les vraies réponses.
    const PARTAGES = ["groq", "cloudflare", "openrouter"];
    const partage = (e) => PARTAGES.includes(this.fournisseurDe(e));
    const aSesIA = cands.some((e) => !partage(e) && lvl(e) >= niv && !this.estLente(e));
    const prixReel = (e) => {
      const p = e.meta?.prix;
      if (typeof p === "number" && p >= 0) return p;
      // prix inconnu (clé perso) : souvent une offre gratuite ou peu chère ; estimé d'après le niveau
      return [0, 0.1, 0.1, 0.2, 0.5, 1.5, 3][Math.max(0, Math.min(6, Math.round(lvl(e))))];
    };
    const BONUS = [0, 0.6, 0.9, 1];
    const notes = new Map();
    const note = (e) => {
      if (notes.has(e)) return notes.get(e);
      let n = -BONUS[Math.max(0, Math.min(3, lvl(e) - niv))];
      // réserves communes : l'ordre décidé (Groq, puis OpenRouter, puis Cloudflare) reste plus fort que l'écart de qualité
      n += partage(e) ? rang(e) * 1.2 + (aSesIA ? 2.5 : 0) : 2.5 * Math.log10(1 + prixReel(e));
      const s = lat(e) / 1000;
      n += s <= 3 ? 0 : Math.min(3, (s - 3) * 0.15);
      n += 1.5 * (1 - this.fiabilite(e)) + occupe(e) * 0.5 + (e.meta?.estime ? 0.4 : 0);
      notes.set(e, n);
      return n;
    };
    return cands.sort(
      (a, b) =>
        lente(a) - lente(b) ||
        ok(a) - ok(b) ||
        pref(a) - pref(b) ||
        note(a) - note(b) ||
        cout(a) - cout(b) ||
        a.id.localeCompare(b.id),
    );
  }
  // COURSE ENTRE IA : on appelle la meilleure ; si elle n'a pas commencé à répondre au bout de quelques secondes (délai
  // adapté à sa vitesse habituelle), la suivante démarre EN PARALLÈLE. La première qui parle prend la main, l'autre est
  // arrêtée (au plus 2 IA à la fois, pour ménager les quotas). Si celle qui répond tombe en cours de route, la suivante
  // reprend. onToken(texteCumulé, idIA) : affichage progressif, seulement pour l'IA qui a pris la main.
  async appelerViaAnnuaire({
    fonctionnalite,
    messages,
    timeoutMs = 15000,
    onToken = null,
    forcer = null,
    rapide = false,
    relanceMs = null,
    devant = null,
    genre = rapide ? "fond" : null, // 3.9.3 : les petites tâches internes ne sont pas retirées des messages de la personne
  } = {}) {
    const f = String(fonctionnalite || "").toLowerCase();
    const liste = this.listerPour(f, { forcer, rapide, devant });
    if (!liste.length) {
      const e = new Error(
        forcer
          ? `L'IA « ${forcer} » n'est pas disponible pour le moment.`
          : `Aucune IA disponible pour « ${f} ».`,
      );
      e.status = 0;
      e.kind = forcer ? "force_indisponible" : "annuaire_vide";
      throw e;
    }
    const enFlux = typeof onToken === "function";
    return await new Promise((resolve, reject) => {
      let idx = 0,
        fini = false,
        leader = null,
        lastErr = null;
      // TRACE (affichée en mode Expert et dans « Comment cette réponse a été faite ») : chaque IA essayée et ce qui s'est passé.
      const t00 = Date.now(),
        essais = [],
        saute = [];
      const noter = (e, issue, extra = {}) => {
        const x = essais.find((k) => k.id === e.id && !k.issue);
        if (x) Object.assign(x, { issue, ms: Date.now() - t00 - x.t, ...extra });
      };
      const tracer = (choisi) => {
        const tr = {
          f,
          niveau: this.reglage?.niveau || null,
          raison: this.reglage?.raison || "",
          essais: essais.map(({ id, issue, kind, ms, t }) => ({
            id,
            issue: issue || "arrêtée",
            kind,
            ms,
            t,
          })),
          saute,
          choisi,
          total: Date.now() - t00,
        };
        this.derniereTrace = tr;
        return tr;
      };
      const enCours = new Set();
      // Une 2e IA ne démarre que si la 1re est VRAIMENT en retard sur son temps habituel (chaque IA lancée consomme un quota,
      // même arrêtée) : environ 2 fois son délai habituel, entre 4 et 12 s (vocal : entre 2,5 et 6 s).
      const delai = (e) =>
        relanceMs ||
        (this.vocal
          ? Math.max(2500, Math.min(this.latAttendue(e) * 1.6, 6000))
          : Math.max(4000, Math.min(this.latAttendue(e) * 1.8 + 1500, 12000)));
      // Taille de la demande (environ 3,3 caractères par jeton) : une IA qui ne peut pas la recevoir n'est pas appelée.
      const jetons = estimerJetons(messages);
      // Fournisseur dont un modèle vient de répondre « surchargé » : ses autres modèles passent APRÈS les autres fournisseurs
      // pour cette demande (journal : 3 modèles Gemini saturés essayés l'un après l'autre = 25 s perdues).
      const satures = new Set(),
        reportes = [];
      // 3.9.1 : limite du jour d’Onnaïa atteinte (le relais refuse tout) : les IA servies par le relais ne sont plus essayées
      // pour cette demande (simulation : 3 appels refusés de suite). Les clés perso et Puter restent possibles.
      let refusOnnaia = false;
      const utilisable = (e) =>
        e.actif &&
        !(refusOnnaia && RELAIS_ONNAIA.has(this.fournisseurDe(e))) &&
        !this.fournisseurEnPause(this.fournisseurDe(e)) &&
        !this.modeleEnPause(e);
      const prochain = () => {
        while (idx < liste.length) {
          const e = liste[idx++];
          if (e.meta?.maxEntree && jetons > e.meta.maxEntree) {
            saute.push({ id: e.id, pourquoi: "demande trop longue pour elle" });
            continue;
          }
          if (satures.has(this.fournisseurDe(e))) {
            reportes.push(e);
            continue;
          }
          if (utilisable(e)) return e;
        }
        while (reportes.length) {
          const e = reportes.shift();
          if (utilisable(e)) return e;
        }
        return null;
      };
      const echec = () => {
        fini = true;
        const err = new Error(lastErr?.message || `Toutes les IA ont échoué pour « ${f} ».`);
        err.status = lastErr?.status || 0;
        err.kind = lastErr?.kind || "annuaire_tous_echecs";
        err.trace = tracer(null);
        reject(err);
      };
      const lancer = () => {
        if (fini) return;
        const entree = prochain();
        if (!entree) {
          if (!enCours.size) echec();
          return;
        }
        entree.appels++;
        this.noterAppel(entree, !!this.reglage?.long);
        essais.push({ id: entree.id, t: Date.now() - t00 });
        const run = { entree, ctrl: new AbortController() },
          t0 = Date.now();
        let premier = 0;
        enCours.add(run);
        const relance = setTimeout(() => {
          if (!fini && !premier && enCours.size < 2) lancer();
        }, delai(entree));
        appelerFonctionnalite({
          fonctionnalite: f,
          messages,
          transport: entree.transport,
          timeoutMs,
          maxEssais: 1,
          signal: run.ctrl.signal,
          genre,
          onToken: enFlux
            ? (t) => {
                if (fini) return;
                if (!premier) {
                  premier = Date.now() - t0;
                  if (!leader) {
                    leader = run;
                    for (const o of enCours) if (o !== run) o.ctrl.abort();
                  }
                }
                if (leader === run && !estFacturation(String(t).slice(0, 300))) onToken(t, entree.id);
              }
            : null,
        })
          .then((res) => {
            clearTimeout(relance);
            enCours.delete(run);
            if (fini) return;
            fini = true;
            for (const o of enCours) o.ctrl.abort();
            entree.panneJusqua = 0;
            this.echecsRecents.delete(this.fournisseurDe(entree));
            this.noterResultat(entree, true, premier || Date.now() - t0);
            {
              const duree = (Date.now() - t0 - (premier || 0)) / 1000,
                n = String(res.texte || "").length;
              if (n > 1500 && duree > 1) {
                const st = (entree.st ??= { n: 0, ok: 0, lat: 0 });
                st.deb = st.deb ? Math.round(st.deb * 0.7 + (n / duree) * 0.3) : Math.round(n / duree);
              }
            }
            noter(entree, "réponse", { premier });
            for (const o of essais) if (!o.issue) o.issue = "arrêtée";
            resolve({
              ok: true,
              texte: res.texte,
              fonctionnalite: f,
              via: `annuaire:${entree.id}`,
              transportId: entree.id,
              trace: tracer(entree.id),
            });
          })
          .catch((e) => {
            clearTimeout(relance);
            enCours.delete(run);
            if (e && e.kind === "annule") {
              noter(entree, "arrêtée");
              if (!fini && !enCours.size) lancer();
              return;
            } // arrêtée car une autre a pris la main
            if (fini) return;
            lastErr = e;
            if (e && (e.kind === "quota_onnaia" || e.kind === "compte_bloque")) refusOnnaia = true;
            entree.pannes++;
            noter(entree, "échec", { kind: (e && e.kind) || "inconnu" });
            if (!(typeof navigator !== "undefined" && navigator.onLine === false))
              this.noterResultat(entree, false, 0);
            this.signalerEchec(entree, e, f);
            if (e && e.surcharge) satures.add(this.fournisseurDe(entree));
            if (leader === run) leader = null; // elle avait commencé puis a échoué : la suivante recommence l'affichage
            if (enCours.size === 0) lancer(); // sinon l'autre IA en lice continue
          });
      };
      lancer();
    });
  }
  // RÉFLEXION APPROFONDIE : deux IA de fournisseurs différents répondent en parallèle, puis une IA forte rédige la meilleure
  // réponse à partir des deux brouillons (corrige, complète, tranche). Trois appels : réservé aux demandes explicites.
  async appelerFusion({ fonctionnalite, messages, onToken = null, timeoutMs = 15000 } = {}) {
    const f = String(fonctionnalite || "").toLowerCase(),
      choisis = [],
      vus = new Set();
    for (const e of this.listerPour(f)) {
      const fo = this.fournisseurDe(e);
      if (vus.has(fo)) continue;
      vus.add(fo);
      choisis.push(e);
      if (choisis.length === 2) break;
    }
    if (choisis.length < 2)
      return this.appelerViaAnnuaire({ fonctionnalite: f, messages, onToken, timeoutMs });
    const brouillon = (e) => {
      const t0 = Date.now();
      return appelerFonctionnalite({
        fonctionnalite: f,
        messages,
        transport: e.transport,
        timeoutMs: 60000,
        maxEssais: 1,
      })
        .then((r) => {
          this.noterResultat(e, true, Date.now() - t0);
          return { e, texte: r.texte };
        })
        .catch((err) => {
          this.signalerEchec(e, err);
          return null;
        });
    };
    const rs = (await Promise.all(choisis.map(brouillon))).filter(Boolean);
    if (!rs.length) return this.appelerViaAnnuaire({ fonctionnalite: f, messages, onToken, timeoutMs });
    const seule = (x) => {
      if (onToken) onToken(x.texte, x.e.id);
      return {
        ok: true,
        texte: x.texte,
        fonctionnalite: f,
        via: `annuaire:${x.e.id}`,
        transportId: x.e.id,
        reflexion: true,
      };
    };
    if (rs.length === 1) return seule(rs[0]);
    const der = messages[messages.length - 1] || {},
      question =
        typeof der.content === "string"
          ? der.content
          : (der.content || [])
              .filter((p) => p.type === "text")
              .map((p) => p.text)
              .join("\n");
    const synthese = [
      {
        role: "system",
        content:
          String(messages[0]?.content || "") +
          "\nTâche : deux brouillons de réponse te sont fournis. Rédige LA meilleure réponse finale à la question : garde ce qui est juste et utile, corrige les erreurs ou contradictions, complète ce qui manque, structure clairement. Ne mentionne ni les brouillons ni d'autres IA.",
      },
      {
        role: "user",
        content:
          "Question :\n" +
          question +
          "\n\nBrouillon A :\n" +
          rs[0].texte +
          "\n\nBrouillon B :\n" +
          rs[1].texte,
      },
    ];
    const avant = this.reglage;
    this.reglage = { ...(avant || {}), niveau: 5, premium: true };
    // 3.6.3 : une IA de chaque fournisseur (Groq, OpenRouter, Cloudflare) : la synthèse va à un troisième fournisseur s'il a le meilleur niveau
    const dejaF = new Set(rs.map((x) => this.fournisseurDe(x.e))),
      troisieme = this.listerPour(f).find(
        (e) => !dejaF.has(this.fournisseurDe(e)) && (e.meta?.niveau?.[f] ?? 0) >= 5,
      );
    try {
      const r = await this.appelerViaAnnuaire({
        fonctionnalite: f,
        messages: synthese,
        onToken,
        timeoutMs,
        devant: troisieme ? [troisieme.id] : null,
      });
      return { ...r, reflexion: true };
    } catch {
      return seule(rs.sort((a, b) => b.texte.length - a.texte.length)[0]);
    } finally {
      this.reglage = avant;
    }
  }
  // Transport Cloudflare via le relais (objet « binding » avec run(model, { messages, signal, onToken })).
  creerTransportCloudflare({ binding, model }) {
    if (!binding || typeof binding.run !== "function") return null;
    const t = async ({ messages, signal, onToken }) => {
      const data = await binding.run(model, {
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        signal,
        onToken,
      });
      return {
        texte:
          data?.texte ?? data?.response ?? data?.result?.response ?? (typeof data === "string" ? data : ""),
        finishReason: data?.finishReason || "stop",
      };
    };
    t.stream = !!binding.stream;
    return t;
  }
  // Transport Puter (crédits du compte de l'utilisateur). Streaming si Puter le permet.
  creerTransportPuter({ puterChat = null, model = null } = {}) {
    if (typeof puterChat !== "function") return null;
    const t = async ({ messages, signal, onToken }) => {
      const opts = model ? { model } : {};
      if (onToken) {
        const it = await puterChat(messages, { ...opts, stream: true });
        if (it && typeof it[Symbol.asyncIterator] === "function") {
          let acc = "";
          for await (const part of it) {
            if (signal && signal.aborted)
              throw Object.assign(new Error("Délai dépassé"), { name: "AbortError" });
            const d = part?.text ?? part?.message?.content ?? "";
            if (d) {
              acc += d;
              onToken(acc);
            }
          }
          return { texte: acc, finishReason: "stop" };
        }
        const texte = it?.message?.content ?? it?.text ?? (typeof it === "string" ? it : "");
        return { texte: String(texte || ""), finishReason: "stop" };
      }
      const res = await puterChat(messages, opts);
      const texte =
        res?.message?.content ??
        res?.texte ??
        res?.text ??
        res?.content ??
        (typeof res === "string" ? res : "");
      return {
        texte: Array.isArray(texte) ? texte.map((x) => x?.text || "").join("") : String(texte || ""),
        finishReason: "stop",
      };
    };
    t.stream = true;
    return t;
  }
}
