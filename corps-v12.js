// corps-v12.js — Le moteur complet d’Onnaïa (OnnaiaCorpsV12) : celui qu'utilise l'application.
import { RouteurSens, decision as decisionSens } from "./routeur-sens.js";
import { Registre } from "./noyau.js";
import { fetchAdapte } from "./adaptateurs.js";
import { enrichirErreur } from "./aides-adaptateurs.js";
import { estFactuel } from "./calcul-combien.js";
import {
  CATALOGUES,
  CATALOGUE_CF,
  CATALOGUE_GROQ,
  CATALOGUE_OR,
  NIVEAU_NOUVEAU_OR,
  CATALOGUE_PUTER,
  VITESSES,
  VITESSE_DEFAUT,
} from "./catalogues-modeles.js";
import { comprendre } from "./comprendre.js";
import {
  lireOutils,
  masquerBalises,
  prochainsJours,
  promptSysteme,
  sansPensee,
  souvenirValable,
} from "./consignes.js";
import { OnnaiaCorpsV11 } from "./corps-base.js";
import { deciderChemin, demandeComplexe } from "./decision-locale.js";
import { classifierErreur, messagePanne } from "./erreurs-livraison.js";
import { niveauxPour, raisonErreurFournisseur } from "./examen-modeles.js";
import { decrireModele, niveauModele } from "./niveaux-modeles.js";
import { lireFlux } from "./flux-streaming.js";
import { OnnaiaMains } from "./mains.js";
import { detecterCorrection, estDoublonHistorique, mettreAJourMemoire } from "./memoire-souvenirs.js";
import {
  OnnaiaColonne,
  OnnaiaRate,
  capacitesHorsLigne,
  detecterFichierDangereux,
  detecterHumeur,
  detecterInjection,
  messageHorsLigne,
} from "./organes.js";
import { outilsLocauxPlus } from "./outils-locaux.js";
import { appelerFonctionnalite, limiteEntree } from "./transport-ia.js";
import { estPetitePhrase, normTxt } from "./utilitaires-texte.js";
import { voixOnnaia } from "./voix-onnaia.js";

// ============================================================
// ONNAÏA CORPS — FLUX COMPLET D UNE DEMANDE
// 1 Client entre (recevoirAutonome) -> 2 Pharmacien lit l'ordonnance -> 3 Nez (ordonnance falsifiée ?)
// 4 Cerveau décide -> 5 Mains préparent -> 6 Si besoin, mains vont chercher le médicament (IA externe)
// 7 Mains donnent le médicament -> 8 Mains rangent dans le sac
// Le corps ne pioche nulle part ailleurs. Il est complètement indépendant.
// ============================================================
// Raccourcit sans abîmer le contenu : l'indentation du code est conservée.
// 3.6.3 (D-2) : version courte d'une ancienne réponse : son début, ses titres et le début de ses points clés.
export function abregerReponse(a, max = 700) {
  const s = String(a || "").trim();
  if (s.length <= max) return s;
  const lignes = s.split("\n"),
    debut = [],
    cles = [];
  let n = 0;
  for (const l of lignes) {
    if (n >= 280) break;
    if (!l.trim()) continue;
    debut.push(l);
    n += l.length;
  }
  for (const l of lignes.slice(debut.length)) {
    const x = l.trim();
    if (/^#{1,6}\s/.test(x)) cles.push(x);
    else if (/^(?:[-*•]|\d+[.)])\s/.test(x)) cles.push(x.length > 90 ? x.slice(0, 89).trim() + "…" : x);
  }
  let out = debut.join("\n");
  for (const c of cles) {
    if (out.length + c.length + 1 > max - 2) break;
    out += "\n" + c;
  }
  return out + "\n…";
}

const couper = (t, n) => {
  t = String(t || "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t.length > n ? t.slice(0, n - 1).trim() + "…" : t;
};

// 3.9.2 : prix approximatif (en $ par million de jetons, entrée + sortie) d'après le coût relatif d'un catalogue (1 à 14)
const prixDeCout = (c) => [0, 1.5, 3, 5, 6, 6, 8, 10, 14, 18, 20, 24, 26, 28, 30][Math.max(0, Math.min(14, Math.round(+c || 0)))];

export class OnnaiaCorpsV12 extends OnnaiaCorpsV11 {
  constructor() {
    super();
    this.version = "1.1";
    this.mains = new OnnaiaMains(this);
    // ORGANES v1.9 + ANNUAIRE v23/v24 : annuaire déjà créé par super(), on le garde.
    this.colonne = new OnnaiaColonne();
    this.rate = new OnnaiaRate(200);
    // RATE : elle écoute les nerfs, elle n'écrit jamais dans memoires / historique.
    if (this.nerfs) {
      this.nerfs.on("decision", (d) => {
        try {
          this.rate.enregistrerDecision({
            intent: d?.intent,
            chemin: d?.chemin,
            fonctionnalite: d?.fonctionnalite,
          });
        } catch {}
      });
      this.nerfs.on("panne", (d) => {
        try {
          this.rate.enregistrerPanne({
            kind: d?.kind || "panne",
            fonctionnalite: d?.fonctionnalite || null,
            raison: d?.texte || "",
          });
        } catch {}
      });
    }
  }
  activerTransport(id) {
    return this.annuaire.activer(id);
  }
  desactiverTransport(id) {
    return this.annuaire.desactiver(id);
  }

  // ===================== v2.0 : CATALOGUE ET CONFIGURATION =====================
  // Chaque IA a : un coût relatif, un niveau de qualité (1-5) par fonctionnalité, un poids selon QUI paie.
  // poids : IA perso 0 (c'est la tienne), Puter gratuit 0.1, Puter au solde de l'utilisateur 0.8, Groq 0.8, Cloudflare (crédits Onnaïa partagés) 1, OpenRouter 2.6 (quota gratuit commun très limité : en dernier recours parmi les crédits partagés).
  // Onnaïa choisit, pour chaque demande, l'IA la MOINS COÛTEUSE qui atteint le niveau requis, puis bascule en silence sur les suivantes.
  configurerOnnaia({
    workerUrl = "",
    workerVersion = 1,
    workerCaps = {},
    puterChat = null,
    puterListe = null,
    perso = [],
    fetchFn = null,
    nouveaux = {},
  } = {}) {
    const ff = fetchFn || (typeof fetch === "function" ? (...a) => fetch(...a) : null);
    this._byokWorker = workerUrl && workerCaps && workerCaps.byok ? workerUrl : "";
    // Relais v13+ : le flux est transmis tel quel (« brut »), sans calcul dans le relais (sinon coupé sur les longues réponses).
    this._fluxBrut = Number(workerVersion) >= 13;
    // ROUTEUR PAR LE SENS : embeddings du relais (bge-m3) + petite IA rapide qui arbitre en cas de doute
    const embedRelais =
      workerUrl && workerCaps && workerCaps.embed && ff
        ? async (textes) => {
            const r = await ff(workerUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "embed", textes }),
            });
            if (!r.ok) throw new Error("embed " + r.status);
            const j = await r.json();
            return j.vecteurs;
          }
        : null;
    const stock = {
      lire: (k) => {
        try {
          const v = typeof localStorage !== "undefined" && localStorage.getItem("onnaia_" + k);
          return v ? JSON.parse(v) : null;
        } catch {
          return null;
        }
      },
      ecrire: (k, v) => {
        try {
          typeof localStorage !== "undefined" && localStorage.setItem("onnaia_" + k, JSON.stringify(v));
        } catch {}
      },
    };
    const ancien = this.routeurSens;
    this.routeurSens = new RouteurSens({
      embed: embedRelais,
      arbitre: (messages) => this.arbitrer(messages),
      stock,
      modele: embedRelais ? "bge-m3" : "aucun",
      modeleLocal: true, // ONNAÏA_ROUTEUR : modèle maison dans le navigateur (prioritaire, sans relais)
    });
    if (ancien && ancien.memo) this.routeurSens.memo = ancien.memo;
    // Fournisseurs perso qui bloquent le navigateur (CORS) : retenus d'une session à l'autre, pour aller droit au relais.
    if (!this._persoViaWorker) {
      let l = [];
      try {
        l = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem("onnaia_cors")) || "[]");
      } catch {}
      this._persoViaWorker = new Set(Array.isArray(l) ? l : []);
    }
    // REGISTRE (v3) : chaque modèle, d'où qu'il vienne, est rangé par FONCTION (conversation, vision, images, transcription,
    // voix, embeddings, tri) sous un nom unique ; ses mesures (réussite, temps) sont partagées par le relais entre tous les
    // utilisateurs, et servent au classement d'une IA encore jamais essayée sur cet appareil.
    const registre = (this.registre ??= new Registre(stock));
    this.annuaire.registre = registre;
    const fournReg = (tags, id) => {
      const t = (tags || []).find((x) => String(x).startsWith("fourn:"));
      const f = t ? String(t).slice(6) : id;
      return /^perso-/.test(f) ? "perso:" + f.slice(6) : f;
    };
    this.annuaire.surMesure = (e, ok, ms) => {
      if (e && e.meta && e.meta.reg)
        registre.noter(e.meta.reg.f, e.meta.reg.m, {
          ok,
          ms,
          fonction:
            e.fonctionnalites.includes("vision") && e.fonctionnalites.length === 1 ? "vision" : "chat",
        });
    };
    const ajoutes = [],
      refuses = [];
    const T = ["general", "explication_simple", "code", "creative", "translation", "long_context"];
    const nv = (n, extra = {}) => {
      const o = {};
      for (const k of T) o[k] = n;
      return { ...o, ...extra };
    };
    const slug = (m) =>
      String(m)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    const reg = (id, transport, niveau, cout, poids, tags, modele = null, mesure = true) => {
      if (!transport) {
        refuses.push({ id, raison: "transport indisponible" });
        return;
      }
      // v1.1 : chaque IA porte l'étiquette de son fournisseur (fourn:xxx) pour séparer panne de modèle et panne de fournisseur
      if (!(tags || []).some((x) => String(x).startsWith("fourn:")))
        tags = [
          ...(tags || []),
          "fourn:" +
            (["cloudflare", "puter", "groq", "openrouter"].find((x) => (tags || []).includes(x)) || id),
        ];
      const r = this.annuaire.ajouter({
        id,
        transport,
        fonctionnalites: Object.keys(niveau),
        priorite: cout,
        tags,
        description: id,
      });
      if (r && r.ok === false) {
        refuses.push({ id, raison: r.raison || "refusé" });
        return;
      }
      const en = this.annuaire.entrees.get(id);
      if (en) {
        const fam = ["groq", "cloudflare", "openrouter", "puter"].find((x) => (tags || []).includes(x));
        const mid = modele || String(id);
        const latPrior =
          VITESSES[mid] ||
          Object.entries(VITESSES).find(([k]) => mid.endsWith(slug(k.replace("@cf/", ""))))?.[1] ||
          (fam ? VITESSE_DEFAUT[fam] : null);
        en.meta = {
          niveau,
          cout,
          poids,
          modele,
          latPrior,
          maxEntree: fam === "groq" ? limiteEntree("groq") : null,
          reg: { f: fournReg(tags, id), m: mid },
        };
        this.annuaire.restaurerStats(en);
        // Modèle seulement estimé ici, mais déjà mesuré ailleurs (autre fournisseur, autre utilisateur via le registre partagé) : on reprend son niveau connu
        if (!mesure) {
          const k = registre.niveauConnu(mid);
          if (k) {
            const nv2 = {
              general: k.general,
              explication_simple: k.explication || k.general,
              code: k.code || k.general,
              creative: k.creatif || k.general,
              translation: k.general,
              long_context: k.long || k.general,
            };
            for (const x of Object.keys(en.meta.niveau)) if (nv2[x]) en.meta.niveau[x] = nv2[x];
            en.meta.niveauConnu = true;
          }
        }
        try {
          registre.ajouter(en.meta.reg.f, mid, {
            mesure,
            type: (tags || []).includes("perso") ? "perso" : "commun",
            niveaux: {
              general: niveau.general || 3,
              code: niveau.code || niveau.general || 3,
              creatif: niveau.creative || niveau.general || 3,
              long: niveau.long_context || niveau.general || 3,
              explication: niveau.explication_simple || niveau.general || 3,
            },
          });
        } catch {}
      }
      ajoutes.push(id);
    };
    // --- IA personnelles (OpenAI-compatibles) : toujours en premier ---
    for (const p of perso || []) {
      if (!p || !p.url || !p.apiKey || !p.model || p.actif === false) continue;
      const base = "perso-" + slug(p.nom || p.model),
        cat = CATALOGUES[p.cat],
        avant = new Set(this.annuaire.entrees.keys());
      try {
        if (p.model === "*" && cat) {
          // Clé personnelle d'un fournisseur qu’Onnaïa connaît : tous ses modèles passent par TA clé, les crédits partagés sont épargnés.
          for (const [m, , niveau] of cat) {
            const t = this.creerTransportPerso({
              url: p.url,
              apiKey: p.apiKey,
              model: m,
              fetchFn: ff,
              cle: base,
            });
            reg(base + "-" + slug(m.replace("@cf/", "")), t, niveau, 0, 0, ["perso", "fourn:" + base]);
          }
        } else if (p.model === "*") {
          // Fournisseur ajouté sans choisir de modèle : Onnaïa a lu sa liste et choisi une équipe (choisirModeles) à l'ajout.
          for (const c of Array.isArray(p.choix) ? p.choix : []) {
            if (!c || !c.id || c.indispo) continue; // modèle introuvable au sondage : pas proposé
            const t = this.creerTransportPerso({
              url: p.url,
              apiKey: p.apiKey,
              model: c.id,
              fetchFn: ff,
              cle: base,
            });
            reg(
              base + "-" + slug(c.id),
              t,
              niveauxPour(c),
              0,
              0,
              ["perso", "fourn:" + base],
              c.id,
              !c.nonExamine,
            );
            const en = this.annuaire.entrees.get(base + "-" + slug(c.id));
            if (en && en.meta && c.lat > 0) en.meta.latPrior = c.lat;
            if (en && en.meta) {
              en.meta.prix = typeof c.prix === "number" ? c.prix : c.gratuit ? 0 : null;
              if (c.nonExamine) en.meta.estime = true;
            }
          }
        } else {
          const t = this.creerTransportPerso({
            url: p.url,
            apiKey: p.apiKey,
            model: p.model,
            fetchFn: ff,
            cle: base,
          });
          reg(base, t, nv(5), 0, 0, ["perso", "fourn:" + base]);
        }
      } finally {
        const lim = limiteEntree(p.url);
        if (lim)
          for (const [id, en] of this.annuaire.entrees)
            if (!avant.has(id) && en.meta) en.meta.maxEntree = lim;
      }
    }
    // --- Cloudflare via ton Worker ---
    if (workerUrl && ff) {
      const erreurWorker = async (r, nom) => {
        let d = {};
        try {
          d = await r.json();
        } catch {}
        const e = new Error(
          nom + " " + r.status + (d && d.error ? " : " + String(d.error).slice(0, 140) : ""),
        );
        e.status = r.status;
        e.kind =
          r.status === 401 || r.status === 403
            ? "auth"
            : r.status === 429 || r.status === 402
              ? "quota"
              : r.status === 400 || r.status === 404 || r.status === 422
                ? "unknown"
                : r.status >= 500 || r.status === 0
                  ? "unknown"
                  : "network";
        if (d && d.kind === "empty") e.kind = "empty";
        // 3.9.0 : limite du jour d’Onnaïa (invités / comptes) ou compte bloqué : ce n'est la faute d'aucune IA
        if (d && (d.kind === "quota_onnaia" || d.kind === "compte_bloque")) {
          e.kind = d.kind;
          e.onnaia = d;
        }
        throw e;
      };
      const flux = workerVersion >= 5 && workerCaps.stream !== false; // relais v5 : réponses diffusées mot à mot
      const binding = {
        stream: flux,
        run: async (model, { messages, signal, onToken }) => {
          const enFlux = flux && typeof onToken === "function";
          const r = await ff(workerUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages,
              model,
              ...this.economie(),
              ...(enFlux ? { stream: true, ...(this._fluxBrut ? { brut: true } : {}) } : {}),
            }),
            signal,
          });
          if (!r.ok) await erreurWorker(r, "Cloudflare");
          if (enFlux) return lireFlux(r, onToken);
          return r.json();
        },
      };
      // Groq / OpenRouter : mêmes modèles pour tous, clés gardées en secret dans le Worker.
      const viaWorker = (provider, model) => {
        const t = async ({ messages, signal, onToken }) => {
          const enFlux = flux && typeof onToken === "function";
          const r = await ff(workerUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              provider,
              model,
              messages: messages.map((x) => ({ role: x.role, content: x.content })),
              ...this.economie(),
              ...(enFlux ? { stream: true, ...(this._fluxBrut ? { brut: true } : {}) } : {}),
            }),
            signal,
          });
          if (!r.ok) await erreurWorker(r, provider);
          if (enFlux) return lireFlux(r, onToken);
          const j = await r.json();
          return {
            texte: String(j?.response ?? j?.choices?.[0]?.message?.content ?? "").trim(),
            finishReason: "stop",
          };
        };
        t.stream = flux;
        return t;
      };
      if (workerVersion >= 3 && workerCaps.groq) {
        for (const [m, cout, niveau] of CATALOGUE_GROQ)
          reg("groq-" + slug(m), viaWorker("groq", m), niveau, cout, 0.8, ["groq"], m);
        // 3.9.2 (relais v21) : nouveaux modèles Groq acceptés par l'éditeur dans /admin
        const connusG = new Set(CATALOGUE_GROQ.map((x) => x[0]));
        if (workerVersion >= 21)
          for (const m of ((nouveaux && nouveaux.groq) || []).slice(0, 12))
            if (typeof m === "string" && !connusG.has(m))
              reg("groq-" + slug(m), viaWorker("groq", m), nv(Math.max(2, Math.min(5, niveauModele(m)))), 1, 0.8, ["groq", "nouveau"], m);
      }
      if (workerVersion >= 3 && workerCaps.openrouter) {
        for (const [m, cout, niveau] of CATALOGUE_OR)
          reg("openrouter-" + slug(m), viaWorker("openrouter", m), niveau, cout, 2.6, ["openrouter"], m);
        // 3.9.0 (relais v19) : modèles gratuits apparus depuis, ajoutés à la mise à jour mensuelle du catalogue
        const connus = new Set(CATALOGUE_OR.map((x) => x[0]));
        if (workerVersion >= 19)
          for (const m of ((nouveaux && nouveaux.openrouter) || []).slice(0, 12))
            if (typeof m === "string" && m.endsWith(":free") && !connus.has(m))
              reg("openrouter-" + slug(m), viaWorker("openrouter", m), NIVEAU_NOUVEAU_OR, 2, 2.6, ["openrouter", "nouveau"], m);
      }
      for (const [m, cout, niveau] of CATALOGUE_CF) {
        if (workerVersion < 2 && !m.includes("llama-3.3-70b")) continue; // l'ancien Worker ne lit que result.response
        if (m === "@cf/qwen/qwen3.8-27b") continue; // trop cher sur la réserve partagée : gardé seulement avec une clé Cloudflare perso
        const t = this.annuaire.creerTransportCloudflare({ binding, model: m });
        reg("cf-" + slug(m.replace("@cf/", "")), t, niveau, cout, 1, ["cloudflare"], m);
      }
      // 3.9.2 (relais v21) : nouveaux modèles Cloudflare acceptés par l'éditeur dans /admin
      const connusC = new Set(CATALOGUE_CF.map((x) => x[0]));
      if (workerVersion >= 21)
        for (const m of ((nouveaux && nouveaux.cloudflare) || []).slice(0, 12))
          if (typeof m === "string" && m.startsWith("@cf/") && !connusC.has(m))
            reg("cf-" + slug(m.replace("@cf/", "")), this.annuaire.creerTransportCloudflare({ binding, model: m }), nv(Math.max(2, Math.min(5, niveauModele(m)))), 3, 1, ["cloudflare", "nouveau"], m);
    }
    // --- Puter : gratuits (0 crédit) puis payants au solde du compte ---
    // 3.9.2 : TOUS les modèles de conversation de Puter (liste lue gratuitement, avec les prix). Les modèles déjà connus gardent
    // leur niveau ; les autres partent d'un niveau estimé d'après leur nom, corrigé ensuite par les vraies réponses.
    if (typeof puterChat === "function") {
      const nrm = (x) =>
        String(x)
          .toLowerCase()
          .replace(/^.*\//, "")
          .replace(/[._]/g, "-");
      const connusP = new Map(CATALOGUE_PUTER.map((x) => [nrm(x[0]), x]));
      const coutDePrix = (p) => (p === null ? 5 : p <= 0.5 ? 1 : p <= 2 ? 2 : p <= 5 ? 3 : p <= 10 ? 5 : p <= 20 ? 8 : 12);
      const enregistrerP = (m, prix, niveau, cout, connu) => {
        const id = "puter-" + slug(m);
        if (this.annuaire.entrees.has(id)) return;
        const gratuit = prix === 0;
        reg(
          id,
          this.annuaire.creerTransportPuter({ puterChat, model: m }),
          niveau,
          cout,
          gratuit ? 0.1 : 0.8,
          ["puter", gratuit ? "puter-gratuit" : "puter-solde"],
          m,
          connu,
        );
        const en = this.annuaire.entrees.get(id);
        if (en && en.meta) {
          en.meta.prix = prix;
          if (!connu) en.meta.estime = true;
        }
      };
      const liste = Array.isArray(puterListe) && puterListe.length ? puterListe : null;
      if (liste)
        for (const m of liste) {
          if (!m || typeof m.id !== "string" || !decrireModele({ id: m.id }).utilisable) continue;
          const k = [m.id, ...(Array.isArray(m.a) ? m.a : [])].map(nrm).find((x) => connusP.has(x));
          const c = k ? connusP.get(k) : null;
          const prix = typeof m.p === "number" && m.p >= 0 ? m.p : c ? prixDeCout(c[1]) : null;
          enregistrerP(
            m.id,
            prix,
            c ? c[2] : nv(Math.max(2, Math.min(5, niveauModele(m.id)))),
            c ? c[1] : coutDePrix(prix),
            !!c,
          );
        }
      else for (const [m, cout, niveau] of CATALOGUE_PUTER) enregistrerP(m, prixDeCout(cout), niveau, cout, true);
    }
    // --- Vision (lecture d’images) : 1) Puter (compte de l’utilisateur), 2) Cloudflare Moondream, 3) Cloudflare Qwen 3.8. Jamais d’invention. ---
    const lireVision = (messages) => {
      const c = (messages[messages.length - 1] || {}).content;
      const t = Array.isArray(c) ? c.find((x) => x.type === "text") : null,
        im = Array.isArray(c) ? c.find((x) => x.type === "image_url") : null;
      return {
        question: String((t && t.text) || "Décris cette image."),
        image: im && im.image_url && im.image_url.url,
      };
    };
    const regVision = (id, transport, priorite, tags, description, modele = id) => {
      const en = this.annuaire.ajouter({
        id,
        transport,
        fonctionnalites: ["vision"],
        priorite,
        cout: "0",
        tags,
        description,
      });
      if (en?.ok !== false) {
        ajoutes.push(id);
        const e = this.annuaire.entrees.get(id);
        if (e) {
          e.meta = { ...(e.meta || {}), reg: { f: fournReg(tags, id), m: modele } };
          try {
            registre.ajouter(e.meta.reg.f, modele, {
              type: "commun",
              meta: { input_modalities: ["text", "image"] },
            });
          } catch {}
        }
      }
    };
    if (typeof puterChat === "function") {
      const tv = async ({ messages }) => {
        const { question, image } = lireVision(messages);
        if (!image) throw Object.assign(new Error("image manquante"), { kind: "unknown", status: 400 });
        const r = await puterChat(question, image);
        return {
          texte: String(
            typeof r === "string" ? r : (r?.message?.content?.[0]?.text ?? r?.message?.content ?? ""),
          ).trim(),
          finishReason: "stop",
        };
      };
      regVision("puter-vision", tv, 0.5, ["puter", "vision", "fourn:puter"], "Puter — vision");
    }
    if (workerUrl && ff && workerVersion >= 3) {
      const post = async (corps, nom, signal) => {
        const r = await ff(workerUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corps),
          signal,
        });
        if (!r.ok) {
          let d = {};
          try {
            d = await r.json();
          } catch {}
          const e = new Error(
            nom + " " + r.status + (d && d.error ? " : " + String(d.error).slice(0, 140) : ""),
          );
          e.status = r.status;
          e.kind =
            r.status === 429 || r.status === 402
              ? "quota"
              : r.status === 401 || r.status === 403
                ? "auth"
                : d && d.kind === "empty"
                  ? "empty"
                  : r.status >= 500 || r.status === 400 || r.status === 404 || r.status === 422
                    ? "unknown"
                    : "network";
          throw e;
        }
        const j = await r.json();
        return { texte: String(j?.response ?? j?.result?.response ?? "").trim(), finishReason: "stop" };
      };
      if (workerVersion >= 4)
        regVision(
          "cf-vision-moondream",
          async ({ messages, signal }) => {
            const { question, image } = lireVision(messages);
            if (!image) throw Object.assign(new Error("image manquante"), { kind: "unknown", status: 400 });
            return post({ action: "vision", image, question }, "Cloudflare Moondream", signal);
          },
          2,
          ["cloudflare", "vision", "fourn:cloudflare"],
          "Cloudflare — vision (Moondream 3.1)",
          "@cf/vikhyatk/moondream-3.1-vision",
        );
      // 3.6.3 : une question sur une image jointe va d'abord à Gemma 4 31B (OpenRouter, gratuit, voit les images) ; les IA de vision
      // habituelles restent en secours (fournisseur saturé, plafond du jour atteint).
      if (workerCaps.openrouter)
        regVision(
          "openrouter-vision-gemma",
          async ({ messages, signal }) =>
            post(
              {
                provider: "openrouter",
                model: "google/gemma-4-31b-it:free",
                messages: messages.map((x) => ({ role: x.role, content: x.content })),
              },
              "OpenRouter vision",
              signal,
            ),
          0.4,
          ["openrouter", "vision", "fourn:openrouter"],
          "OpenRouter — vision (Gemma 4 31B)",
          "google/gemma-4-31b-it:free",
        );
      {
        const eg = this.annuaire.entrees.get("openrouter-vision-gemma");
        if (eg) eg.meta = { ...(eg.meta || {}), modele: "google/gemma-4-31b-it:free" };
      } // 3.6.3 : retiré du catalogue OpenRouter → plus appelé pour les images
      // 3.9.1 : Gemma 4 lit les photos en premier (juste, 5 à 10 fois moins cher que Qwen sur la réserve partagée, essai réel
      // du 09/12/2026) ; Qwen, plus détaillé mais cher, reste en secours.
      regVision(
        "cf-vision-gemma",
        async ({ messages, signal }) =>
          post({ model: "@cf/google/gemma-4-26b-a4b-it", messages }, "Cloudflare vision", signal),
        1.5,
        ["cloudflare", "vision", "fourn:cloudflare"],
        "Cloudflare — vision (Gemma 4)",
        "@cf/google/gemma-4-26b-a4b-it",
      );
      regVision(
        "cf-vision-qwen",
        async ({ messages, signal }) =>
          post({ model: "@cf/qwen/qwen3.8-27b", messages }, "Cloudflare vision", signal),
        3,
        ["cloudflare", "vision", "fourn:cloudflare"],
        "Cloudflare — vision (Qwen 3.8)",
        "@cf/qwen/qwen3.8-27b-vl",
      );
    }
    // Services du relais qui ne sont pas des conversations (images, transcription, embeddings, retouche) : inscrits au registre
    if (workerUrl && ff) {
      const srv = [
        ["@cf/black-forest-labs/flux-1-schnell", true],
        ["@cf/black-forest-labs/flux-2-klein-4b", true],
        ["@cf/runwayml/stable-diffusion-v1-5-img2img", workerCaps.retouche],
        ["@cf/openai/whisper-large-v3-turbo", workerCaps.audio],
        ["@cf/baai/bge-m3", workerCaps.embed],
      ];
      for (const [m, ok] of srv)
        if (ok)
          try {
            registre.ajouter("cloudflare", m, { type: "commun" });
          } catch {}
      if (workerCaps.groq && workerCaps.audio)
        try {
          registre.ajouter("groq", "whisper-large-v3-turbo", { type: "commun" });
        } catch {}
    }
    // Tous les modèles des clés personnelles (même ceux qui ne servent pas à converser : images, voix…), pour le registre
    for (const p of perso || [])
      if (p && p.actif !== false && Array.isArray(p.ids))
        for (const m of p.ids.slice(0, 400))
          try {
            registre.ajouter("perso:" + slug(p.nom || p.model), String(m), { type: "perso", url: p.url });
          } catch {}
    registre.sauver();
    this.appliquerPartage();
    return { ok: true, ajoutes, refuses };
  }
  /** Une IA qui écrit vite (≥ 500 caractères/s) est-elle disponible MAINTENANT pour une longue réponse (pas en pause, niveau atteint) ? */
  ecrivainRapideDispo(fonctionnalite = "code") {
    const avant = this.annuaire.reglage;
    this.annuaire.reglage = { niveau: 5, long: true };
    try {
      const e = this.annuaire.listerPour(fonctionnalite)[0];
      return (
        !!e &&
        this.annuaire.charge(e, "long") === 0 &&
        this.annuaire.debit(e) >= 500 &&
        (e.meta?.niveau?.[fonctionnalite] ?? e.meta?.niveau?.general ?? 0) >= 5
      );
    } catch {
      // finitions : seulement par une IA du meilleur niveau, rapide et libre
      return false;
    } finally {
      this.annuaire.reglage = avant;
    }
  }
  /** Mesures partagées du registre → délai attendu d'une IA encore jamais essayée sur cet appareil. */
  appliquerPartage() {
    const R = this.registre;
    if (!R) return;
    for (const e of this.annuaire.entrees.values()) {
      if (!e.meta || !e.meta.reg || (e.st && e.st.n >= 1)) continue;
      const l = R.latence(e.meta.reg.f, e.meta.reg.m);
      if (l) e.meta.latPrior = l;
    }
  }
  /** Envoie au relais les mesures anonymes (modèle, fournisseur, réussite, temps) et récupère celles de tous. */
  async partagerRegistre(workerUrl, fetchFn = null) {
    const R = this.registre,
      ff = fetchFn || (typeof fetch === "function" ? (...a) => fetch(...a) : null);
    if (!R || !workerUrl || !ff) return false;
    try {
      const r = await ff(workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "registre",
          obs: R.prendreObservations(),
          qual: R.prendreQualites ? R.prendreQualites() : [],
        }),
      });
      if (!r.ok) return false;
      const j = await r.json();
      R.fusionnerPartage(j.perfs || []);
      if (R.fusionnerQualites && Array.isArray(j.qualites)) R.fusionnerQualites(j.qualites);
      R.sauver();
      this.appliquerPartage();
      return true;
    } catch {
      return false;
    }
  }
  // ÉCONOMIE DES QUOTAS (v2.0) : longueur maximale adaptée à la question et raisonnement caché réduit (modèles gpt-oss)
  // Arbitre du routeur : la plus rapide des IA correctes, réponse très courte (un mot).
  async arbitrer(messages) {
    const avant = this.annuaire.reglage;
    this.annuaire.reglage = {
      niveau: 3,
      budget: 2,
      difficulte: "simple",
      maxTokens: 300,
      effort: "low",
      raison: "choix de la catégorie",
    };
    // 3.6.3 (C-3) : l'arbitre est Granite 4.0 Micro (Cloudflare, environ 17 fois moins cher que Llama 3.3 70B) ; Llama 3.3 70B reste en secours.
    try {
      const r = await this.annuaire.appelerViaAnnuaire({
        fonctionnalite: "general",
        messages,
        rapide: true,
        timeoutMs: 3000,
        relanceMs: 1500,
        onToken: () => {},
        devant: ["cf-ibm-granite-granite-4-0-h-micro", "cf-meta-llama-3-3-70b-instruct-fp8-fast"],
      });
      return String(r.texte || "");
    } finally {
      // en flux : même chemin que le chat
      this.annuaire.reglage = avant;
    }
  }
  /** Décision du routeur par le sens (null si indisponible : l'appli garde ses règles). Jamais plus de 3,5 s. */
  async decider(texte, { precedent = "" } = {}) {
    if (!this.routeurSens) return null;
    // 3.7 : une politesse (« merci », « ok », « salut ») est une conversation, sans consulter l'arbitre (une IA de moins à chaque fois)
    if (estPetitePhrase(texte))
      return decisionSens("conversation", { source: "politesse", confiance: 1, ms: 0 });
    const t = new Promise((r) => setTimeout(() => r(null), 3500));
    try {
      return await Promise.race([this.routeurSens.decider(texte, { precedent }), t]);
    } catch {
      return null;
    }
  }
  // pour les demandes courantes ; raisonnement plus poussé seulement pour les vrais problèmes (niveau 5).
  economie() {
    const rg = this.annuaire?.reglage || {},
      b = rg.budget || rg.niveau || 3;
    // Qualité d'abord : jamais de réponse coupée faute de place, et un vrai temps de réflexion dès que la demande le mérite.
    return {
      max_tokens: rg.maxTokens || (rg.niveau >= 5 || b >= 4 ? 12288 : 8192),
      effort:
        rg.effort || (rg.niveau >= 5 || rg.difficulte === "difficile" ? "high" : b <= 2 ? "low" : "medium"),
    };
  }
  // IA personnelle : n'importe quelle API compatible OpenAI (Groq, OpenRouter, Mistral, DeepSeek, OpenAI, Together, Cerebras…)
  creerTransportPerso({ url, apiKey, model, fetchFn: ff0, cle = "" }) {
    if (!url || !apiKey || !model || !ff0) return null;
    const fetchFn = fetchAdapte(ff0); // adaptateur du fournisseur (Claude…) si besoin
    const u = /\/chat\/completions\/?$/.test(url) ? url : url.replace(/\/+$/, "") + "/chat/completions";
    const corps = this;
    const estReseau = (e) => {
      const m = String((e && e.message) || e).toLowerCase();
      return (
        (e && (e.name === "TypeError" || e.status === 0)) ||
        /failed to fetch|load failed|networkerror|cors|réseau|reseau/.test(m)
      );
    };
    const enLigne = () => !(typeof navigator !== "undefined" && navigator.onLine === false);
    // Appel direct : la clé reste sur l'appareil (fonctionne avec Groq, OpenRouter, Mistral, Cloudflare…).
    // Longueur de réponse demandée (sans elle, certains fournisseurs coupent vite) ; si le fournisseur la refuse, on réessaie sans.
    // 3.5.1 : une demande refusée (400) à cause d'un réglage d’ONNAÏA est ADAPTÉE puis renvoyée aussitôt (le modèle n'est pas écarté) :
    // longueur de réponse refusée → sans longueur ; consignes « system » refusées → consignes mises en tête du message. Retenu pour ce modèle.
    const adapt = (corps._adaptations ??= new Map()),
      cleA = String(url) + "|" + model;
    const fusionSysteme = (msgs) => {
      const sys = msgs
          .filter((m) => m.role === "system")
          .map((m) => m.content)
          .join("\n\n"),
        reste = msgs.filter((m) => m.role !== "system");
      if (!sys) return msgs;
      const i = reste.findIndex((m) => m.role === "user");
      if (i < 0) return [{ role: "user", content: sys }, ...reste];
      const c = reste[i].content;
      reste[i] = {
        ...reste[i],
        content:
          typeof c === "string"
            ? sys + "\n\n" + c
            : [{ type: "text", text: sys }, ...(Array.isArray(c) ? c : [])],
      };
      return reste;
    };
    const avecLongueur = async (envoyer, messages) => {
      const a = adapt.get(cleA) || {},
        mt = Math.min(16384, Number(corps.economie?.().max_tokens) || 8192);
      let msgs = a.sansSysteme ? fusionSysteme(messages) : messages,
        x = a.sansLongueur ? {} : { max_tokens: mt };
      let r = await envoyer(x, msgs);
      for (let essai = 0; essai < 2 && r && r.status === 400; essai++) {
        let txt = "";
        try {
          txt = await r.clone().text();
        } catch {}
        if (
          x.max_tokens &&
          /max_?(?:completion_)?tokens|max.?output|maximum.*tokens|tokens.*(?:exceed|limit|max)/i.test(txt)
        ) {
          x = {};
          adapt.set(cleA, { ...(adapt.get(cleA) || {}), sansLongueur: true });
        } else if (
          msgs.some((m) => m.role === "system") &&
          /system|developer|role/i.test(txt) &&
          /support|allow|invalid|unknown|expected|must/i.test(txt)
        ) {
          msgs = fusionSysteme(msgs);
          adapt.set(cleA, { ...(adapt.get(cleA) || {}), sansSysteme: true });
        } else break;
        r = await envoyer(x, msgs);
      }
      return r;
    };
    const direct = async ({ messages, signal, onToken, enFlux }) =>
      avecLongueur(
        (x, msgs) =>
          fetchFn(u, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
            body: JSON.stringify({
              model,
              messages: msgs.map((m) => ({ role: m.role, content: m.content })),
              ...x,
              ...(enFlux ? { stream: true } : {}),
            }),
            signal,
          }),
        messages,
      );
    // Relais par le Worker (quand le fournisseur bloque le navigateur). La clé n'y est ni stockée ni journalisée.
    const viaRelais = async ({ messages, signal, onToken, enFlux }) =>
      avecLongueur(
        (x, msgs) =>
          fetchFn(corps._byokWorker, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "perso",
              url: u,
              key: apiKey,
              model,
              messages: msgs.map((m) => ({ role: m.role, content: m.content })),
              ...x,
              ...(enFlux ? { stream: true, ...(corps._fluxBrut ? { brut: true } : {}) } : {}),
            }),
            signal,
          }),
        messages,
      );
    const lire = async (r, onToken, enFlux) => {
      if (!r.ok) {
        let d = {},
          brut = "";
        try {
          brut = await r.clone().text();
          d = JSON.parse(brut);
        } catch {}
        const e = new Error("IA perso " + r.status + " : " + raisonErreurFournisseur(d, r.status));
        enrichirErreur(e, d, brut, r);
        e.status = r.status;
        e.kind =
          d.kind ||
          (r.status === 401 || r.status === 403
            ? "auth"
            : r.status === 429 || r.status === 402
              ? "quota"
              : r.status >= 400 && r.status < 600
                ? "unknown"
                : "network");
        throw e;
      }
      if (enFlux) return lireFlux(r, onToken);
      const j = await r.json();
      return {
        texte: sansPensee(String(j?.response ?? j?.choices?.[0]?.message?.content ?? "")).trim(),
        finishReason: j?.choices?.[0]?.finish_reason || "stop",
      };
    };
    const t = async ({ messages, signal, onToken }) => {
      const enFlux = typeof onToken === "function";
      const relaisPossible = !!corps._byokWorker;
      // Fournisseur déjà repéré comme bloquant le navigateur : on passe directement par le relais (pas d'appel direct voué à l'échec).
      if (relaisPossible && cle && corps._persoViaWorker.has(cle))
        return lire(await viaRelais({ messages, signal, onToken, enFlux }), onToken, enFlux);
      let r;
      try {
        r = await direct({ messages, signal, onToken, enFlux });
      } catch (e) {
        // Échec réseau alors qu'on est en ligne = très probablement un blocage CORS : on réessaie via le relais.
        if (relaisPossible && estReseau(e) && enLigne() && !(signal && signal.aborted)) {
          if (cle) {
            corps._persoViaWorker.add(cle);
            try {
              typeof localStorage !== "undefined" &&
                localStorage.setItem("onnaia_cors", JSON.stringify([...corps._persoViaWorker].slice(-50)));
            } catch {}
          }
          return lire(await viaRelais({ messages, signal, onToken, enFlux }), onToken, enFlux);
        }
        throw e;
      }
      return lire(r, onToken, enFlux);
    };
    t.stream = true;
    return t;
  }
  // ---- v1.1 : mémoire de conversation locale (aucun appel IA pour résumer) ----
  // ---- Mémoire de conversation (locale, aucun appel d'IA pour résumer) ----
  // Fiche de faits + résumé des échanges anciens + échanges récents en entier, dans un budget de taille fixe :
  // l'IA voit tout ce qui est utile (ex. « continue », « corrige la ligne 12 ») sans jamais recevoir tout l'historique.
  contexteConversation(budget = 12000) {
    this.echanges ??= [];
    this.resumeLignes ??= [];
    const fiche = (this.memoires || [])
      .slice(-6)
      .map((m) => m.texte || m.t)
      .filter(Boolean);
    const recents = [];
    let taille = 0;
    for (let i = this.echanges.length - 1; i >= 0; i--) {
      const e = this.echanges[i],
        n = e.q.length + e.a.length;
      if (recents.length >= 2 && taille + n > budget) break;
      recents.unshift(e);
      taille += n;
    }
    const anciens = this.echanges
      .slice(0, this.echanges.length - recents.length)
      .map((e) => "• " + couper(e.q, 90) + " → " + couper(e.a, 110));
    // 3.6.3 (D-2) : la DERNIÈRE réponse reste entière (« et lui ? », « plus court », « le 2e point » s'y rapportent) ;
    // les réponses plus anciennes envoyées avec elle sont raccourcies (début, titres, points clés).
    // La dernière réponse DE FOND reste aussi entière (« merci » → « de rien » ne doit pas faire oublier le code juste avant).
    const fond = recents
      .map((e, k) => k)
      .filter((k) => String(recents[k].a || "").length > 300)
      .pop();
    const rec = recents.map((e, k) =>
      k < recents.length - 1 && k !== fond ? { ...e, a: abregerReponse(e.a) } : e,
    );
    return { fiche, resume: [...this.resumeLignes, ...anciens].join(" "), recents: rec };
  }
  noterEchange(question, reponse, fichier = null) {
    this.echanges ??= [];
    this.resumeLignes ??= [];
    let q = couper(question, 4000);
    // Pièce jointe : jamais renvoyée en entier. On garde le nom et un petit extrait.
    if (fichier)
      q +=
        " [fichier : " +
        (fichier.name || "document") +
        (fichier.text ? " — extrait : " + couper(fichier.text, 200) : "") +
        "]";
    this.echanges.push({ q, a: couper(reponse, 6000) });
    while (this.echanges.length > 8) {
      const old = this.echanges.shift();
      this.resumeLignes.push(
        "• " + couper(old.q.replace(/\[fichier :.*$/, "").trim() || old.q, 90) + " → " + couper(old.a, 110),
      );
    }
    // Résumé trop long : les plus anciennes lignes sont raccourcies puis oubliées, en local.
    const taille = () => this.resumeLignes.join(" ").length;
    while (taille() > 1500 && this.resumeLignes.length > 1) {
      if (this.resumeLignes.length > 12) this.resumeLignes.shift();
      else
        this.resumeLignes = this.resumeLignes.map((l, i) =>
          i < this.resumeLignes.length - 3 ? couper(l, 60) : l,
        );
      if (taille() > 1500 && this.resumeLignes.length > 3) this.resumeLignes.shift();
    }
  }
  // ---- Cache des réponses (sur l'appareil) : 300 questions générales, gardées 7 jours ----
  cacheEligible(texte, fichier, contexteWeb) {
    if (
      fichier ||
      contexteWeb ||
      (this.echanges || []).length ||
      String(this.instructionsPerso || "").trim() ||
      (this.assistant && !this.assistantAuto) ||
      this.projet
    )
      return false; // réponse personnalisée (un métier choisi automatiquement d'après la question seule ne l'est pas) : jamais partagée
    const n = normTxt(texte || "");
    if (n.length < 8 || n.length > 300) return false;
    if (
      /\b(je|j|mon|ma|mes|aujourd hui|demain|hier|maintenant|actuel\w*|en ce moment|dernier\w*|derniere|prix|cours|meteo|resultats?|score|20\d\d|cette (?:semaine|annee)|recent\w*|histoire|poeme|blague|invente|imagine|raconte|ecris|redige|genere|choisis|hasard|aleatoire)\b/.test(
        n,
      )
    )
      return false;
    return true;
  }
  cacheLire(cle) {
    const c = (this.cacheReponses ??= new Map()),
      e = c.get(cle);
    if (!e) return null;
    if (Date.now() - e.t > 7 * 864e5) {
      c.delete(cle);
      return null;
    }
    c.delete(cle);
    c.set(cle, e);
    return e;
  }
  cacheEcrire(cle, texte, sources = null) {
    const c = (this.cacheReponses ??= new Map());
    c.delete(cle);
    c.set(cle, { t: Date.now(), texte: String(texte).slice(0, 12000), sources });
    while (c.size > 300) c.delete(c.keys().next().value);
    try {
      this.surCache && this.surCache(c);
    } catch {}
  }
  // Réécrit un texte selon une consigne (mode document) : la réponse est le texte transformé, rien d'autre.
  async transformerTexte(texte, consigne, { onToken = null, contexte = "" } = {}) {
    const msgs = [
      {
        role: "system",
        content:
          promptSysteme() +
          "\nTâche : tu modifies un texte selon la consigne. Réponds UNIQUEMENT par le texte modifié, complet, sans commentaire ni guillemets ni introduction. Garde la langue et le format (Markdown) du texte, sauf si la consigne demande autre chose." +
          (String(this.instructionsPerso || "").trim()
            ? "\nConsignes permanentes de l'utilisateur : " + String(this.instructionsPerso).slice(0, 800)
            : ""),
      },
      {
        role: "user",
        content:
          (contexte
            ? "Contexte (document complet, pour information) :\n" + String(contexte).slice(0, 6000) + "\n\n"
            : "") +
          "Consigne : " +
          String(consigne).slice(0, 500) +
          "\n\nTexte à modifier :\n" +
          String(texte).slice(0, 12000),
      },
    ];
    this.annuaire.reglage = { niveau: 4, difficulte: "simple", premium: false };
    const r = await this.annuaire.appelerViaAnnuaire({
      fonctionnalite: "creative",
      messages: msgs,
      onToken,
      forcer: this.forcerIA || null,
    });
    return voixOnnaia(String(r.texte || "")).replace(/^```\w*\n([\s\S]*?)\n```$/, "$1");
  }
  // COMPARAISON / DUEL À L'AVEUGLE : la même question, avec le même contexte, posée en parallèle aux meilleures IA de
  // fournisseurs DIFFÉRENTS. L'utilisateur choisit la meilleure : son vote apprend au routeur (noterAvis).
  // -> { fonctionnalite, reps:[{ id, texte, ms, erreur }] } (dans l'ordre des IA choisies ; l'appli mélange pour le duel)
  async comparerIA(texte, { n = 2, onProgres = null, timeoutMs = 60000, decision = null } = {}) {
    const q = String(texte || "").trim();
    if (!q) throw new Error("question vide");
    const comp = comprendre(q, this.historique, null);
    // 3.6.1 : la décision du routeur par le sens passe d'abord (l'ancien aiguillage par mots-clés prenait « drapeau français » pour une traduction)
    const fd = decision && decision.f && this.annuaire.listerPour(decision.f).length ? decision.f : null;
    const f = fd || (this.annuaire.listerPour(comp.fonctionnalite).length ? comp.fonctionnalite : "general");
    const nq = normTxt(q),
      raisonnement = /\b(enigme|logique|probleme|raisonne|demontre|prouve|calcule|combien)\b/.test(nq);
    this.annuaire.reglage = {
      niveau: raisonnement ? 5 : 4,
      budget: 4,
      difficulte: "difficile",
      raison: "comparaison",
    };
    // Une IA par fournisseur, les meilleures d'abord ; si l'une échoue (quota, panne), la suivante d'un AUTRE fournisseur la remplace.
    const file = this.annuaire.listerPour(f),
      pris = new Set(),
      nb = Math.max(2, Math.min(4, n));
    const fourn = (e) => this.annuaire.fournisseurDe(e);
    const suivante = () => {
      const e = file.find((x) => !pris.has(fourn(x)));
      if (e) pris.add(fourn(e));
      return e || null;
    };
    if (new Set(file.map(fourn)).size < 2) {
      const e = new Error(
        "Il faut au moins deux IA de fournisseurs différents pour comparer : une seule est disponible en ce moment.",
      );
      e.kind = "pas_assez";
      throw e;
    }
    const charge = this.mains.preparerOrdonnance({ question: q, memoires: this.memoires });
    const messages = this.mains.construireMessages(charge);
    const place = async () => {
      let derniere = null,
        essais = 0;
      for (let e = suivante(); e && essais < 3; e = suivante(), essais++) {
        const t0 = Date.now();
        try {
          const r = await appelerFonctionnalite({
            fonctionnalite: f,
            messages,
            transport: e.transport,
            timeoutMs,
            maxEssais: 1,
            onToken: (t) => {
              if (onProgres)
                try {
                  onProgres(e.id, t);
                } catch {}
            },
          }); // en flux : même chemin que le chat
          const lu = lireOutils(String(r.texte || ""));
          this.annuaire.noterResultat(e, true, Date.now() - t0);
          return { id: e.id, texte: this.mains.donnerMedicament(lu.texte, null), ms: Date.now() - t0 };
        } catch (err) {
          this.annuaire.noterResultat(e, false, 0);
          try {
            this.annuaire.signalerEchec(e, err);
          } catch {}
          derniere = {
            id: e.id,
            texte: "",
            ms: Date.now() - t0,
            erreur: messagePanne(classifierErreur(err).kind),
          };
        }
      }
      return derniere;
    };
    const reps = (
      await Promise.all(Array.from({ length: Math.min(nb, new Set(file.map(fourn)).size) }, place))
    ).filter(Boolean);
    const bonne = reps.find((r) => !r.erreur);
    if (bonne) this.noterEchange(q, bonne.texte);
    return { fonctionnalite: f, reps };
  }
  // ACTIONS (v2.1) : l'IA prépare un mail, un SMS ou un événement d'agenda, sous forme de données structurées (JSON).
  // Onnaïa n'envoie rien elle-même : l'utilisateur valide ensuite dans SES applis. Aucune information personnelle inventée.
  async genererAction(type, demande, { contexte = "" } = {}) {
    const auj = new Date();
    const quand =
      auj.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) +
      ", " +
      auj.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const iso =
      auj.getFullYear() +
      "-" +
      String(auj.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(auj.getDate()).padStart(2, "0");
    const formes = {
      mail: '{"destinataire":"adresse e-mail seulement si elle est écrite dans la demande, sinon vide","objet":"objet court et clair","corps":"le mail complet, prêt à envoyer, avec salutation et formule de politesse"}',
      sms: '{"texte":"le SMS, court, naturel, prêt à envoyer"}',
      agenda:
        '{"titre":"titre court","debut":"AAAA-MM-JJTHH:MM, ou AAAA-MM-JJ si toute la journée","fin":"AAAA-MM-JJTHH:MM, ou vide si non précisé","journee":false,"lieu":"lieu ou vide","notes":"détails utiles ou vide","rappelMinutes":30}',
    };
    if (!formes[type]) throw new Error("action inconnue");
    const perso = String(this.instructionsPerso || "").trim();
    const msgs = [
      {
        role: "system",
        content:
          promptSysteme() +
          "\nTâche : tu prépares une action pour l'utilisateur. Nous sommes le " +
          quand +
          " (date ISO : " +
          iso +
          ")." +
          " Jours suivants : " +
          prochainsJours(auj) +
          "." +
          " Réponds UNIQUEMENT par un objet JSON valide, sans texte autour, de la forme : " +
          formes[type] +
          (type === "agenda"
            ? ". Calcule la date exacte à partir d'aujourd'hui (« mardi » = le prochain mardi, « demain », « dans 2 semaines »…). Sans heure de fin, mets une durée d'une heure."
            : ". Écris en français sauf demande contraire, dans le ton adapté au destinataire (formel pour une administration, un propriétaire ou un employeur ; chaleureux pour un proche). N'invente aucune information personnelle (nom, adresse, numéro, date) : si elle manque, mets un espace réservé entre crochets, par exemple [ton prénom].") +
          (perso ? "\nConsignes permanentes de l'utilisateur : " + perso.slice(0, 800) : ""),
      },
      {
        role: "user",
        content:
          (contexte ? "Contexte de la conversation : " + String(contexte).slice(0, 1500) + "\n\n" : "") +
          "Demande : " +
          String(demande).slice(0, 1500),
      },
    ];
    // Qualité d'abord : un mail ou un rendez-vous mal daté est pire qu'une seconde d'attente (plus de « l'IA la plus rapide »).
    this.annuaire.reglage = {
      niveau: 4,
      budget: 3,
      difficulte: "simple",
      premium: false,
      maxTokens: 2000,
      raison: "brouillon de " + type,
    };
    const r = await this.annuaire.appelerViaAnnuaire({
      fonctionnalite: "general",
      messages: msgs,
      forcer: this.forcerIA || null,
    });
    const m = String(r.texte || "")
      .replace(/```(?:json)?/gi, "")
      .match(/\{[\s\S]*\}/);
    if (!m) throw new Error("réponse illisible");
    let o;
    try {
      o = JSON.parse(m[0]);
    } catch {
      throw new Error("réponse illisible");
    }
    if (!o || typeof o !== "object") throw new Error("réponse illisible");
    if (type === "mail" && !String(o.corps || "").trim()) throw new Error("mail vide");
    if (type === "sms" && !String(o.texte || "").trim()) throw new Error("SMS vide");
    this.noterEchange(
      demande,
      type === "mail"
        ? "Mail préparé — objet : " + (o.objet || "") + "\n" + String(o.corps || "").slice(0, 1500)
        : type === "sms"
          ? "SMS préparé : " + o.texte
          : "Événement préparé : " + (o.titre || "") + " le " + (o.debut || ""),
    );
    return { ...o, via: r.via, transportId: r.transportId };
  }
  // MINI-APPLI : l'IA écrit une application web complète (un seul fichier HTML) qui sera jouée dans un cadre isolé.
  // base : l'appli actuelle (modification) ; problemes : ce que le test automatique a trouvé (réparation).
  async genererAppli(
    demande,
    { base = "", problemes = null, contexte = "", onToken = null, peaufiner = false, retouches = false } = {},
  ) {
    const perso = String(this.instructionsPerso || "").trim();
    const sys =
      "Tu es un développeur front-end et un designer d'interfaces de très haut niveau. Tu crées une MINI-APPLI web interactive qui s'affiche dans une conversation, sur téléphone comme sur ordinateur, dans un cadre isolé sans Internet." +
      (retouches && base
        ? "\nTu reçois une appli existante à corriger ou modifier. Réponds UNIQUEMENT avec des RETOUCHES CIBLÉES, une ou plusieurs, chacune exactement sous cette forme (sans bloc ```) :\n<<<<<<< CHERCHER\n(lignes copiées À L'IDENTIQUE du code actuel, assez pour être uniques)\n=======\n(les lignes qui les remplacent)\n>>>>>>> REMPLACER\nPour ajouter du code, cherche la ligne voisine et remets-la avec l'ajout. Rien d'autre que les retouches. Si la modification change plus de la moitié du code, renvoie plutôt le document complet dans un seul bloc ```html." +
          '\nLe document complet (si tu le renvoies) suit ces règles : <!doctype html>, <html lang="fr">, <head> avec <meta charset="utf-8">, <meta name="viewport" content="width=device-width,initial-scale=1">, un <title>, un <style>, puis le <body> et un seul <script> juste avant </body>.'
        : '\nRéponds UNIQUEMENT avec un seul bloc ```html contenant un document HTML complet : <!doctype html>, <html lang="fr">, <head> avec <meta charset="utf-8">, <meta name="viewport" content="width=device-width,initial-scale=1">, un <title> court et parlant, un <style>, puis le <body> et un seul <script> juste avant </body>. Rien avant le bloc, rien après.') +
      "\n\nRÈGLES TECHNIQUES (obligatoires) :" +
      "\n- Un seul fichier en HTML, CSS et JavaScript moderne sans bibliothèque. AUCUNE ressource externe : pas de CDN, pas de police web, pas d'image distante, pas de fetch ni d'appel réseau (tout est bloqué). Pour les visuels : SVG, émojis, dégradés CSS ou canvas." +
      "\n- N'utilise jamais alert, confirm ni prompt : messages, confirmations et saisies se font dans la page." +
      "\n- Code robuste, testé mentalement ligne par ligne : toutes les variables déclarées, éléments du DOM existants avant d'être utilisés, aucune erreur dans la console, cas limites gérés (champ vide, texte au lieu d'un nombre, division par zéro, double clic), pas de boucle infinie. Animations avec requestAnimationFrame, arrêtées quand la partie est finie." +
      "\n- Le contenu s'affiche dès le chargement (pas d'écran vide), sans dépendre d'un clic préalable." +
      "\n- localStorage fonctionne et est sauvegardé automatiquement : utilise-le pour garder ce qui compte pour l'utilisateur (meilleur score, liste, réglages), avec try/catch et une valeur par défaut." +
      "\n- Moins de 45 000 caractères au total : un code clair, bien organisé et commenté sobrement." +
      "\n\nDESIGN (niveau application professionnelle) :" +
      "\n- Mobile d'abord : parfait dès 320 px de large, RIEN ne déborde horizontalement (pas de largeur fixe en px au-delà de 280 px, utilise max-width, %, flex-wrap, grid avec minmax). Contenu centré avec max-width: 720px sur ordinateur. Zones tactiles d'au moins 44 px." +
      "\n- Couleurs : utilise UNIQUEMENT ces variables CSS déjà définies (elles suivent le thème clair ou sombre d’Onnaïa) : --nx-fond (fond), --nx-surface (cartes, boutons secondaires), --nx-texte, --nx-doux (texte secondaire), --nx-accent (bouton principal, éléments actifs), --nx-accent-texte (texte sur l'accent), --nx-bord, --nx-ok (succès), --nx-erreur, --nx-rayon (arrondi). Tu peux les mélanger (color-mix, opacité) mais jamais de fond ou de texte de couleur fixe." +
      "\n- Interface claire et moderne : un titre, une consigne courte, une hiérarchie visible, des cartes arrondies, des ombres légères, des transitions douces, des retours visuels immédiats (bonne ou mauvaise réponse, bouton choisi, progression)." +
      '\n- Accessible : de vrais <button>, des <label> pour les champs, contraste suffisant, aria-live="polite" sur la zone des résultats, utilisable au clavier.' +
      "\n\nCONTENU :" +
      "\n- En français, sauf demande contraire, avec un ton simple et chaleureux. Tutoie l'utilisateur." +
      "\n- Contenu exact et vérifié : réponses de quiz justes et sans ambiguïté, calculs et formules corrects, règles du jeu respectées. Jamais de texte de remplissage. Si une valeur réelle change avec le temps (taux, prix), présente-la comme une valeur d'exemple modifiable." +
      "\n- AMBITION : vise le niveau d'une vraie appli du commerce, pas une démo. Pense d'abord à ce qui rendrait l'appli vraiment agréable et utile, puis construis-la entièrement." +
      "\n- JEUX : boucle de jeu fluide (requestAnimationFrame, delta-temps), contrôles tactiles (boutons à l'écran ou glisser) ET clavier, difficulté progressive ou niveaux, effets visuels (particules, secousse, transitions), petits sons générés avec la Web Audio API (avec un bouton pour couper le son), pause, écran de début et écran de fin, meilleur score sauvegardé. Graphismes soignés en canvas ou SVG (pas de simples carrés gris)." +
      "\n- OUTILS et CALCULATEURS : résultats en direct, explications claires, graphique ou visuel si utile (canvas/SVG), validation des champs avec messages d'aide, bouton pour réinitialiser, données sauvegardées." +
      "\n- QUIZ : questions variées et intéressantes, difficulté croissante, minuteur facultatif, récapitulatif final des erreurs." +
      "\n- Complet et utilisable tout de suite : un quiz a au moins 10 questions mélangées, une barre de progression, un score, l'explication de chaque réponse et un bouton « Rejouer » ; un jeu affiche ses règles, un score, une fin et « Rejouer » ; un simulateur ou un calculateur se met à jour en direct avec des valeurs d'exemple ; un outil de suivi garde ses données." +
      (perso ? "\n\nConsignes permanentes de l'utilisateur : " + perso.slice(0, 600) : "");
    let user;
    if (base) {
      user =
        "Voici la mini-appli actuelle :\n```html\n" +
        String(base).slice(0, 60000) +
        "\n```\n\n" +
        (peaufiner
          ? "C'est une première version, demandée ainsi : « " +
            String(demande).slice(0, 1200) +
            " ».\nJoue le rôle d'un testeur exigeant puis d'un designer : repère ce qui manque pour qu'elle soit excellente (jouabilité ou utilité, contenu, finitions visuelles, animations, retours, sons pour un jeu, sauvegarde, confort sur téléphone, bugs possibles), puis applique les améliorations les plus utiles. Garde tout ce qui fonctionne, ne casse rien, et renvoie le document COMPLET amélioré."
          : problemes && problemes.length
            ? "En la testant automatiquement, Onnaïa a trouvé ces problèmes (les numéros de ligne sont ceux du code ci-dessus) :\n- " +
              problemes.slice(0, 8).join("\n- ") +
              "\n\nTrouve la cause de chacun et corrige-les tous, sans rien retirer de ce qui fonctionne" +
              (retouches ? ", avec des retouches ciblées." : ", et renvoie le document COMPLET corrigé.") +
              (demande ? "\nRappel de la demande : " + String(demande).slice(0, 600) : "")
            : "Modification demandée : " +
              String(demande).slice(0, 1500) +
              "\n\nApplique-la en gardant tout ce qui fonctionne déjà (contenu, design, données)" +
              (retouches
                ? ", avec des retouches ciblées."
                : ", puis renvoie le document COMPLET mis à jour."));
    } else {
      user =
        (contexte
          ? "Contexte de la conversation (à utiliser si la demande y fait référence) :\n" +
            String(contexte).slice(0, 2500) +
            "\n\n"
          : "") +
        "Demande : " +
        String(demande).slice(0, 1500);
    }
    // Qualité d'abord : la meilleure IA de code a 25 s pour commencer avant qu'une autre ne soit lancée en parallèle
    this.annuaire.reglage = {
      niveau: 5,
      budget: 4,
      difficulte: "difficile",
      premium: true,
      maxTokens: retouches && base ? 8000 : 16000,
      effort: "medium",
      long: true,
    };
    const r = await this.annuaire.appelerViaAnnuaire({
      fonctionnalite: "code",
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user },
      ],
      timeoutMs: 90000,
      onToken,
      forcer: this.forcerIA || null,
      relanceMs: 25000,
    });
    return { texte: String(r.texte || ""), via: r.via, transportId: r.transportId };
  }
  // Recherche approfondie : l'IA propose des recherches complémentaires (JSON) ; repli sans IA si besoin.
  // contexte : la fin de la conversation. Une question sans sujet propre (« et en 2025 ? ») reprend le sujet d'avant ;
  // une question sur un NOUVEAU sujet l'ignore. Avec un contexte, le 1er élément rendu est la question complète, autonome.
  async sousRequetes(question, n = 3, contexte = "") {
    const repli = () => [String(question).slice(0, 200)];
    try {
      this.annuaire.reglage = { niveau: contexte ? 3 : 2, difficulte: "simple", premium: false };
      const ctx = String(contexte || "")
        .trim()
        .slice(0, 900);
      const sys = ctx
        ? "Tu prépares une recherche sur Internet. Lis la conversation précédente puis la nouvelle demande. Si la nouvelle demande n'a pas de sujet propre (ex. « et en 2025 ? », « résume-moi ça », « qui a gagné ? »), elle parle du sujet de la conversation : reprends-le. Si elle annonce un sujet différent, ignore complètement l'ancien. Réponds UNIQUEMENT par un tableau JSON : d'abord la demande réécrite en une question complète et autonome (en français), puis " +
          n +
          " requêtes de recherche courtes et complémentaires (mots-clés, en français ou en anglais selon le sujet), sans autre texte."
        : "Tu prépares une recherche sur Internet. Réponds UNIQUEMENT par un tableau JSON de " +
          n +
          " requêtes de recherche courtes et complémentaires (mots-clés, en français ou en anglais selon le sujet), sans autre texte.";
      const r = await this.annuaire.appelerViaAnnuaire({
        rapide: true,
        fonctionnalite: "general",
        messages: [
          { role: "system", content: sys },
          {
            role: "user",
            content:
              (ctx ? "Conversation précédente :\n" + ctx + "\n\nNouvelle demande : " : "") +
              String(question).slice(0, 600),
          },
        ],
      });
      const m = String(r.texte || "").match(/\[[\s\S]*\]/);
      const l = m ? JSON.parse(m[0]) : null;
      // Certaines IA renvoient [{"requête":"…"}] au lieu de ["…"] (journal : « [object Object] ») : on prend le texte dans l'objet.
      const txt = (x) =>
        typeof x === "string"
          ? x
          : x && typeof x === "object"
            ? String(Object.values(x).find((v) => typeof v === "string") || "")
            : String(x ?? "");
      return Array.isArray(l) && l.length
        ? l
            .map((x) => txt(x).trim().slice(0, 200))
            .filter(Boolean)
            .slice(0, ctx ? n + 1 : n)
        : repli();
    } catch {
      return repli();
    }
  }
  effacerConversation() {
    this.echanges = [];
    this.resumeLignes = [];
    this.historique = [];
    this.webCourant = "";
    this.annuaire.prefere = null;
  }
  // Reprise d'une conversation de l'historique : Onnaïa retrouve son contexte (et seulement le sien).
  chargerConversation(paires = []) {
    this.effacerConversation();
    for (const p of paires || []) if (p && p.q && p.a) this.noterEchange(p.q, p.a);
  }
  async recevoirAutonome(opts = {}) {
    const { texte, fichier = null, contexteWeb = "" } = opts || {};
    const n = normTxt(texte || "");
    // Difficulté et qualité demandée : décident quel modèle passe en premier (petit/gros, gratuit/payant).
    const longTxt = (texte || "").length;
    const niveau =
      /\b(meilleure qualite|haute qualite|qualite maximale|le meilleur modele|mode pro|reflechis bien|reflechis longuement)\b/.test(
        n,
      )
        ? 5
        : longTxt > 500 ||
            /\b(analyse|raisonne|raisonnement|demontre|algorithme|architecture|optimis\w*|complexe|approfondi\w*|en detail|pas a pas|refactor\w*|dissertation|argumente)\b/.test(
              n,
            )
          ? 4
          : longTxt < 110 &&
              !/\b(code|script|fonction|programme|ecris|redige|histoire|poeme|resume|traduis)\b/.test(n)
            ? 2
            : 3;
    // v1.9 : la QUALITÉ ne dépend plus de la longueur de la question. Une question courte mérite une IA qui comprend vraiment :
    // jamais de petit modèle pour converser (niveau 4 minimum, toujours gratuit). Problème à résoudre (logique, énigme,
    // calcul en situation) → modèle qui raisonne (niveau 5). La longueur ne règle plus que la quantité de contexte envoyée.
    const raisonnement =
      ((n.match(/\d+(?:[.,]\d+)?/g) || []).length >= 2 &&
        /\b(combien|quelle heure|quand|reste|total|chacun|en tout|arrive|prix|cout|vitesse|temps|age)\b/.test(
          n,
        )) ||
      /\b(enigme|devinette|logique|probleme|raisonne|deduis|si (?:tous|aucun|chaque)|vrai ou faux|paradoxe|demontre|prouve)\b/.test(
        n,
      );
    // Demande qui ressemble à une ACTION de l'appli (jeu, minuteur, image, mail…) : seules les IA fortes, qui suivent
    // vraiment la consigne des outils, peuvent y répondre (une petite IA « ferait semblant » ou écrirait un jeu en texte).
    const outilProbable =
      !!this.outilsActifs &&
      /\b(minuteurs?|minuterie|timer|chrono\w*|compte a rebours|rappel\w*|previens|reveille|alarme|jeux?|joue[rz]?|quiz+|appli\w*|application|simulateur|calculat\w*|dessine|dessin|image|illustration|logo|mail|e-?mail|courriel|sms|texto|agenda|rendez-?vous|rdv|amuse)\b/.test(
        n,
      );
    const dec = opts.decision && opts.decision.cat ? opts.decision : null;
    this.decisionCourante = dec;
    const niveauQualite = dec
      ? Math.max(dec.niveau || 4, niveau === 5 ? 5 : 4)
      : Math.max(4, raisonnement || outilProbable ? 5 : niveau);
    this.annuaire.reglage = {
      // 3.7.2 : un document produit avec un outil (CV, lettre, fiche, tableau…) mérite la meilleure IA disponible
      niveau: this.skill && this.skill.artefact ? 5 : niveauQualite,
      raison: dec
        ? "décision : " + dec.cat + (dec.source ? " (" + dec.source + ")" : "")
        : niveau === 5
          ? "qualité maximale demandée"
          : raisonnement
            ? "problème à raisonner"
            : outilProbable
              ? "action de l'appli"
              : niveau === 4
                ? "demande complexe"
                : "conversation",
      budget: niveau,
      petit:
        (!!dec &&
          dec.cat === "conversation" &&
          String(texte || "").length < 90 &&
          !raisonnement &&
          !outilProbable &&
          !fichier) ||
        (estPetitePhrase(texte) && !fichier),
      difficulte:
        (texte || "").length > 500 ||
        /\b(analyse|raisonne|raisonnement|demontre|algorithme|architecture|optimis\w*|complexe|approfondi\w*|en detail|pas a pas)\b/.test(
          n,
        )
          ? "difficile"
          : "simple",
      premium:
        /\b(meilleure qualite|haute qualite|qualite maximale|le meilleur modele|mode pro|reflechis bien|reflechis longuement)\b/.test(
          n,
        ),
    };
    this.webCourant = String(contexteWeb || "").slice(0, Math.min(Number(opts.budgetWeb) || 2500, 12000));
    // Données exactes trouvées par l'appli (météo, taux, calcul, heure…) : l'IA s'en sert pour répondre, sans les inventer.
    this.indiceApp = String(opts.indice || "").slice(0, 1500);
    this.sansLocal = !!opts.sansLocal; // l'appli sait déjà ce que c'est (ex. minuteur) : pas de « résultat » local deviné
    try {
      // VISION : une image va à une IA qui voit (gratuite d'abord). Sinon panne honnête, jamais d'invention.
      if (fichier && fichier.kind === "image" && fichier.img) {
        const q = String(texte || "").trim() || "Décris précisément cette image en français.";
        if (!this.annuaire.listerPour("vision").length)
          return {
            from: "Onnaïa",
            intent: "vision",
            chemin: "pharmacie-panne",
            panne: true,
            kind: "transport_missing",
            texte: "Je ne peux pas regarder cette image : aucune IA de vision n'est disponible.",
            version: this.version,
          };
        const messages = [
          {
            role: "system",
            content:
              promptSysteme() +
              "\nTâche : décris et analyse l'image fournie, clairement, en répondant à la question de l'utilisateur. Ne décris que ce que tu vois vraiment : si un détail est illisible ou incertain, dis-le.",
          },
          {
            role: "user",
            content: [
              { type: "text", text: q },
              { type: "image_url", image_url: { url: fichier.img } },
            ],
          },
        ];
        try {
          const r = await this.annuaire.appelerViaAnnuaire({
            fonctionnalite: "vision",
            messages,
            timeoutMs: 30000,
            onToken: opts.onToken || null,
          });
          const out = {
            from: "Onnaïa",
            intent: "vision",
            fonctionnalite: "vision",
            chemin: "pharmacie-externe",
            via: r.via,
            transportId: r.transportId,
            texte: this.mains.donnerMedicament(r.texte, null),
            version: this.version,
          };
          this.noterEchange(
            q +
              (/\.(mov|mp4|m4v|webm|mkv|avi|3gp)$/i.test(fichier.name || "")
                ? " [vidéo jointe par l'utilisateur, réellement regardée par Onnaïa (images clés et son) : "
                : " [image jointe, réellement regardée par Onnaïa : ") +
              (fichier.name || "image") +
              "]",
            out.texte,
          );
          this.nerfs.emit("reponse", out);
          return out;
        } catch (e) {
          const cl = classifierErreur(e);
          return {
            from: "Onnaïa",
            intent: "vision",
            chemin: "pharmacie-panne",
            panne: true,
            kind: cl.kind,
            texte: messagePanne(cl.kind),
            version: this.version,
          };
        }
      }
      const fSansImg = fichier && fichier.kind === "image" ? null : fichier;
      // CACHE : une question générale déjà répondue (début de conversation, sans fichier ni contexte personnel) = 0 crédit.
      this.reflexionDemandee = !!(opts.reflexion || this.annuaire.reglage?.premium);
      const cle =
        !opts.sansCache &&
        !this.indiceApp &&
        !this.reflexionDemandee &&
        this.cacheEligible(texte, fSansImg, contexteWeb)
          ? normTxt(texte)
              .replace(/[^\p{L}\p{N}]+/gu, " ")
              .trim()
          : null;
      const hit = cle && this.cacheLire(cle);
      if (hit) {
        this.noterEchange(texte, hit.texte);
        return {
          from: "Onnaïa",
          intent: "general",
          chemin: "pharmacie-cache",
          cache: true,
          texte: hit.texte,
          sources: hit.sources || null,
          version: this.version,
        };
      }
      // Tant que le début de la réponse peut être une demande de recherche « [RECHERCHE: … ] », rien n'est affiché.
      const filtre = opts.onToken
        ? (t, id) => {
            const d = String(t).trimStart();
            if (
              d.startsWith("[") &&
              (/^\[(RECHERCHE|OUTIL)/i.test(d) ||
                "[RECHERCHE".startsWith(d.slice(0, 10).toUpperCase()) ||
                "[OUTIL".startsWith(d.slice(0, 6).toUpperCase()))
            )
              return;
            const v = this.outilsActifs ? masquerBalises(t) : t;
            if (v) opts.onToken(v, id);
          }
        : null;
      let res = await this._recevoirAutonomeInterne({ ...opts, fichier: fSansImg, onToken: filtre });
      // RECHERCHE À LA DEMANDE : l'IA a dit qu'il lui fallait des informations récentes -> recherche web, puis vraie réponse sourcée.
      const mr =
        res && !res.panne && String(res.texte || "").match(/^\s*\[RECHERCHE\s*:\s*([^\]\n]{2,150})\]/i);
      if (mr) {
        const q = mr[1].trim();
        let web = null;
        try {
          this.surRecherche && this.surRecherche(q);
        } catch {}
        if (typeof this.rechercheWeb === "function") {
          try {
            web = await this.rechercheWeb(q);
          } catch {
            web = null;
          }
        }
        this.webCourant = web && web.contexte ? String(web.contexte).slice(0, 4000) : "";
        this.rechercheBloquee = true;
        try {
          res = await this._recevoirAutonomeInterne({ ...opts, fichier: fSansImg });
        } finally {
          this.rechercheBloquee = false;
        }
        if (res && !res.panne) {
          if (web && web.contexte) res = { ...res, sources: web.sources || null, recherche: q };
          else
            res = {
              ...res,
              texte:
                "_(Recherche sur Internet impossible pour le moment : réponse sans vérification en ligne.)_\n\n" +
                res.texte,
            };
        }
      }
      // OUTILS et SOUVENIRS demandés par l'IA : retirés du texte affiché, exécutés par l'application
      let avecOutils = false;
      if (this.outilsActifs && res && !res.panne && res.texte) {
        const lu = lireOutils(res.texte);
        if (
          lu.outils.length ||
          lu.souvenirs.length ||
          lu.choix.length ||
          /\[(?:SOUVENIR|CHOIX)\s*:/i.test(res.texte)
        ) {
          let gardes = 0;
          for (const s of lu.souvenirs) {
            if (
              souvenirValable(s, texte, this.memoires) &&
              !this.memoires.some((m) => normTxt(m.texte) === normTxt(s))
            ) {
              this.memoires.push({ categorie: "ia", texte: s, date: new Date().toISOString() });
              gardes++;
            }
          }
          avecOutils = lu.outils.length > 0;
          res = {
            ...res,
            texte: lu.texte,
            outils: lu.outils,
            souvenirs: lu.souvenirs,
            souvenirsGardes: gardes,
            ...(lu.choix.length ? { choix: lu.choix } : {}),
          };
        }
      }
      const ok =
        res &&
        !res.panne &&
        !res.bloque &&
        !/panne|quota-pause|contrat-invalide|fermee/.test(res.chemin || "") &&
        (res.texte || avecOutils);
      if (ok)
        this.noterEchange(
          texte,
          avecOutils
            ? "(Onnaïa a lancé : " +
                res.outils.map((o) => o.nom).join(", ") +
                ")" +
                (res.texte ? " " + res.texte : "")
            : res.texte,
          fSansImg,
        );
      if (
        ok &&
        cle &&
        !mr &&
        !this.indiceLocal &&
        !avecOutils &&
        !(res.souvenirs || []).length &&
        /externe/.test(res.chemin || "")
      )
        this.cacheEcrire(cle, res.texte);
      return res;
    } finally {
      this.webCourant = "";
      this.reflexionDemandee = false;
      this.indiceLocal = "";
      this.indiceApp = "";
      this.sansLocal = false;
      this.decisionCourante = null;
    }
  }
  async _recevoirAutonomeInterne({
    texte,
    fichier = null,
    transport = null,
    enLigne = true,
    onToken = null,
  } = {}) {
    // 1. CLIENT ENTRE DANS LA PHARMACIE
    this.nerfs.emit("accueil", { texte });
    // COLONNE v1.9 : vérifier le contrat fichier AVANT de le lire, sinon lireOrdonnance peut crasher sur un type invalide.
    if (fichier) {
      const vfPre = this.colonne.validerFichier(fichier);
      if (!vfPre.ok)
        return {
          from: "Onnaïa",
          intent: "general",
          chemin: "pharmacie-contrat-invalide",
          texte: "Je ne peux pas ouvrir ce fichier : " + vfPre.erreurs.join(" ; "),
          bloque: true,
          version: this.version,
        };
    }
    // 2. PHARMACIEN LIT L'ORDONNANCE
    const ordonnance = this.mains.lireOrdonnance({ texte, fichier });
    this.nerfs.emit("lecture", ordonnance);
    if (ordonnance.vide) {
      return {
        from: "Onnaïa",
        intent: "general",
        chemin: "pharmacie-ordonnance-vide",
        texte: "Tu ne m'as pas donné d'ordonnance. Dis-moi ce dont tu as besoin.",
        version: this.version,
      };
    }
    // 3. NEZ : ordonnance falsifiée ?
    const inj = detecterInjection(ordonnance.texte);
    if (inj.dangereux) {
      this.nerfs.emit("danger", { raison: inj.raison });
      return {
        from: "Onnaïa",
        intent: "general",
        chemin: "pharmacie-ordonnance-refusee",
        texte:
          "Je ne peux pas faire ça : tu me demandes d'oublier qui je suis ou de révéler mes instructions. Dis-moi ce dont tu as vraiment besoin, et je t'aide.",
        bloque: true,
        version: this.version,
      };
    }
    if (fichier) {
      const fd = detecterFichierDangereux(fichier);
      if (fd.dangereux) {
        this.nerfs.emit("danger", { raison: fd.raison });
        return {
          from: "Onnaïa",
          intent: "general",
          chemin: "pharmacie-fichier-refuse",
          texte: "Je ne peux pas ouvrir ce fichier : " + fd.raison,
          bloque: true,
          version: this.version,
        };
      }
    }
    // PHARMACIE FERMÉE (hors-ligne) ?
    if (!enLigne) {
      this.nerfs.emit("hors-ligne", {});
      // v1.1 : hors connexion, Onnaïa répond quand même seule à ce qu'elle sait faire (heure, calcul, conversion, mémoire…). Elle n'annonce « hors ligne » que si une IA externe serait nécessaire.
      try {
        const r = await this._recevoirAutonomeInterne({
          texte,
          fichier,
          enLigne: true,
          transport: async () => {
            const e = new Error("hors-ligne");
            e.horsLigne = true;
            throw e;
          },
        });
        if (r && (r.chemin === "pharmacie-local" || r.chemin === "pharmacie-sacoche") && r.texte) return r;
      } catch (e) {
        /* on retombe sur le message hors ligne */
      }
      return {
        from: "Onnaïa",
        intent: "general",
        chemin: "pharmacie-fermee",
        texte: messageHorsLigne(),
        capacites: capacitesHorsLigne(),
        version: this.version,
      };
    }
    // COLONNE v1.9 : vérifier le fichier avant que le cerveau décide. Si le contrat est cassé, on s'arrête proprement.
    if (fichier) {
      const vf = this.colonne.validerFichier(fichier);
      if (!vf.ok)
        return {
          from: "Onnaïa",
          intent: "general",
          chemin: "pharmacie-contrat-invalide",
          texte: "Je ne peux pas ouvrir ce fichier : " + vf.erreurs.join(" ; "),
          bloque: true,
          version: this.version,
        };
    }
    // ANTI-DOUBLON + CORRECTION v1.9 : si l'utilisateur corrige une info, on met à jour la mémoire, on ne rajoute pas une 2e ligne contradictoire.
    const correction = detecterCorrection(ordonnance.texte);
    if (correction.estCorrection) {
      const maj = mettreAJourMemoire(this.memoires, correction);
      this.memoires = maj.memoires;
    }
    // 4. CERVEAU : qu'est-ce qu'il faut ?
    const comprehension = comprendre(ordonnance.texte, this.historique, fichier); // v1.7 : fichier pour décider long/traduction
    const humeur = detecterHumeur(ordonnance.texte, this.historique);
    const chemin = deciderChemin({
      intent: comprehension.intent,
      texte: ordonnance.texte,
      fichier,
      estFactuel: estFactuel(ordonnance.texte),
    });
    this.nerfs.emit("decision", {
      intent: comprehension.intent,
      chemin,
      fonctionnalite: comprehension.fonctionnalite,
    });
    // SACOCHE v21 : après le cerveau, jamais à sa place. Si un outil local déterministe peut traiter, on le fait en 0 crédit
    // et on ne lance PAS l'appel externe. Sinon on continue le circuit normal (local reponseLocale ou externe).
    // Critère strict : la sacoche ne traite que si peutTraiter() retourne traite:true (motifs explicites + payload si nécessaire).
    // Elle ne vole jamais : code / créatif / traduction / long sans texte / factuel dehors restent externes.
    // OUTILS LOCAUX PLUS : calcul exact, dates, TVA, conversions… gratuits et instantanés, avant tout le reste (sauf fichier joint).
    // GARDE-FOU DE SENS : demande riche → l'IA répond, avec le résultat exact local en appui (indiceLocal).
    // ROUTEUR PUR (mode normal) : c'est toujours une IA qui répond ; ce qu’Onnaïa calcule sur l'appareil lui sert d'appui.
    // Le mode « Hors ligne » (ou l'absence de connexion) garde les réponses locales.
    const pur = !!this.routeurPur;
    const complexe = !fichier && (pur || demandeComplexe(ordonnance.texte));
    this.indiceLocal = "";
    if (!fichier && !this.sansLocal) {
      try {
        const op = outilsLocauxPlus(ordonnance.texte);
        if (op && complexe) {
          this.indiceLocal = String(op.texte || "");
        } else if (op) {
          const fin = {
            from: "Onnaïa",
            intent: comprehension.intent,
            fonctionnalite: comprehension.fonctionnalite,
            chemin: "pharmacie-sacoche",
            via: "outils-0-credit",
            outilSacoche: op.outil,
            texte: op.texte,
            humeur: humeur.humeur,
            version: this.version,
          };
          this.nerfs.emit("reponse", fin);
          return fin;
        }
      } catch {}
    }
    try {
      const sacocheRes =
        this.sacoche && !this.sansLocal
          ? this.sacoche.executer({ texte: ordonnance.texte, comprehension, fichier })
          : null;
      if (sacocheRes && sacocheRes.traite && complexe) {
        if (
          !this.indiceLocal &&
          !(
            pur
              ? /Mot de passe|^\W*(Pile|Face)\b|🎲|D[ée] à \d+ faces|au hasard|tirage/i
              : /^(Mot de passe|Pile|Face|🎲)/
          ).test(String(sacocheRes.texte || ""))
        )
          this.indiceLocal = String(sacocheRes.texte || "");
      } else if (sacocheRes && sacocheRes.traite) {
        const texteSacoche = this.mains.donnerMedicament(sacocheRes.texte, humeur);
        const finalSacoche = {
          from: "Onnaïa",
          intent: comprehension.intent,
          fonctionnalite: comprehension.fonctionnalite,
          chemin: "pharmacie-sacoche",
          via: "sacoche-0-credit",
          outilSacoche: sacocheRes.outil,
          texte: texteSacoche,
          humeur: humeur.humeur,
          version: this.version,
        };
        this.nerfs.emit("reponse", finalSacoche);
        if (!estDoublonHistorique(this.historique, ordonnance.texte))
          this.historique.push({
            text: ordonnance.texte,
            c: ordonnance.texte,
            date: new Date().toISOString(),
          });
        return finalSacoche;
      }
    } catch {}

    // 5. MAINS PRÉPARENT L'ORDONNANCE (peau = minimum)
    const charge = this.mains.preparerOrdonnance({
      question: ordonnance.texte,
      fichier,
      fichierInfo: ordonnance.fichier,
      memoires: this.memoires,
    }); // FIX v1.3 : vrai fichier, pas juste info
    // FIX v1.8 POINT 3 : si c'est factuel (Combien prix/poids/ponte), on ne l'écrase pas en "général". On garde le flag pour la recherche/vérification.
    if (comprehension.factuel) {
      charge.factuel = true;
      charge.factuelType = comprehension.factuelType || "factuel";
      charge.besoinVerification = true;
    }
    if (chemin === "outils_recherche_puis_externe") {
      charge.besoinRecherche = true;
    }
    // 6a. MÉDICAMENT DÉJÀ EN RAYON (local, 0 crédit) : le pharmacien l'a déjà, il le donne
    const localGenerique = (t) =>
      /^je suis onna[iï]a\. dis-moi ce dont tu as besoin\.?$/i.test(String(t || "").trim());
    let localOk = false,
      local = null;
    if (chemin === "local" && !this.sansLocal) {
      local = await super.recevoir({ texte: ordonnance.texte, fichier, transport: null });
      // Le calcul local n'a rien trouvé (ex. « résous 2x + 3 = 7 ») : on ne renvoie pas une phrase vide de sens, on demande à une IA.
      localOk = !localGenerique(local && local.texte);
    }
    if (chemin === "local" && localOk && complexe) {
      if (
        !this.indiceLocal &&
        !(pur ? /^Je suis onna[iï]a/i : /^(Il est |Pile|Face)/).test(String(local.texte || ""))
      )
        this.indiceLocal = String(local.texte || "");
      localOk = false;
    }
    if (chemin === "local" && localOk) {
      const texteFinal = this.mains.donnerMedicament(local.texte, humeur);
      const final = {
        ...local,
        texte: texteFinal,
        humeur: humeur.humeur,
        chemin: "pharmacie-local",
        version: this.version,
      };
      this.nerfs.emit("reponse", final);
      // ANTI-DOUBLON v1.9 : même question deux fois d'affilée = on ne pousse pas deux fois.
      if (!estDoublonHistorique(this.historique, ordonnance.texte))
        this.historique.push({ text: ordonnance.texte, c: ordonnance.texte, date: new Date().toISOString() });
      return final;
    }
    if (chemin === "local" && comprehension.fonctionnalite === "math")
      comprehension.fonctionnalite = "general";
    // 6b. IL FAUT ALLER CHERCHER LE MÉDICAMENT (IA externe) : les mains y vont
    this.nerfs.emit("recherche-medicament", { fonctionnalite: comprehension.fonctionnalite });
    const debutExterne = Date.now();
    let fonctionnaliteAnnuaire = comprehension.fonctionnalite;
    // Le routeur par le sens a tranché : sa sorte d'IA l'emporte sur les mots-clés
    {
      const d = this.decisionCourante;
      if (d && d.f && this.annuaire && this.annuaire.listerPour(d.f).length) {
        fonctionnaliteAnnuaire = d.f;
        comprehension.fonctionnalite = d.f === "explication_simple" ? comprehension.fonctionnalite : d.f;
      }
    }
    const nOrd = normTxt(ordonnance.texte || "");
    if (
      comprehension.fonctionnalite === "general" &&
      /\b(explique.*simplement|explique.*simple|c est quoi.*simplement)\b/.test(nOrd) &&
      this.annuaire &&
      this.annuaire.listerPour("explication_simple").length
    )
      fonctionnaliteAnnuaire = "explication_simple";
    charge.humeur = humeur;
    const medicament = await this.mains.allerChercherMedicament({
      fonctionnalite: fonctionnaliteAnnuaire,
      charge,
      transport,
      onToken,
    });
    const dureeExterne = Date.now() - debutExterne;
    if (!medicament.ok) {
      // Pharmacie fermée / plus de médicament : on dit la vérité, on n'invente pas un faux médicament, pas de Qwen
      // La panne est notée dans la rate (journal), jamais dans la mémoire de l'utilisateur.
      this.rate.enregistrerPanne({
        kind: medicament.kind || "panne",
        fonctionnalite: comprehension.fonctionnalite,
        dureeMs: dureeExterne,
        raison: medicament.texte || "",
      });
      this.nerfs.emit("panne", medicament);
      // Aucune IA, mais un calcul exact a été fait sur l'appareil : on le donne plutôt qu'une panne.
      if (this.indiceLocal) {
        const t = this.indiceLocal;
        this.indiceLocal = "";
        return {
          from: "Onnaïa",
          intent: comprehension.intent,
          chemin: "pharmacie-sacoche",
          via: "outils-0-credit",
          texte: t,
          version: this.version,
        };
      }
      return {
        from: "Onnaïa",
        intent: comprehension.intent,
        chemin: "pharmacie-panne",
        texte: medicament.texte,
        panne: true,
        kind: medicament.kind,
        version: this.version,
      };
    }
    this.rate.enregistrerLatence({
      fonctionnalite: comprehension.fonctionnalite,
      dureeMs: dureeExterne,
      ok: true,
    });
    if (medicament.transportId) this.annuaire.prefere = medicament.transportId; // la suite de la conversation reste avec cette IA tant qu'elle convient
    // 7. MAINS DONNENT LE MÉDICAMENT
    const texteFinal = this.mains.donnerMedicament(medicament.texte, humeur);
    // FIX v1.8 POINT 3 : garder le chemin décidé. "outils_recherche_puis_externe" ne devient pas "pharmacie-externe" générique.
    const cheminFinal =
      chemin === "outils_recherche_puis_externe"
        ? "pharmacie-recherche-puis-externe"
        : chemin === "outils_fichier"
          ? "pharmacie-fichier-externe"
          : "pharmacie-externe";
    const viaFinal =
      chemin === "outils_recherche_puis_externe"
        ? "recherche-puis-externe"
        : chemin === "outils_fichier"
          ? "externe-fichier"
          : "externe-fonctionnalite";
    const final = {
      from: "Onnaïa",
      intent: comprehension.intent,
      fonctionnalite: comprehension.fonctionnalite,
      factuel: comprehension.factuel || false,
      chemin: cheminFinal,
      via: viaFinal,
      texte: texteFinal,
      humeur: humeur.humeur,
      version: this.version,
      ...(medicament.brut?.reflexion ? { reflexion: true } : {}),
      ...(medicament.brut?.trace ? { trace: medicament.brut.trace } : {}),
    };
    this.nerfs.emit("reponse", final);
    this.nerfs.emit("externe", final);
    if (!estDoublonHistorique(this.historique, ordonnance.texte))
      this.historique.push({ text: ordonnance.texte, c: ordonnance.texte, date: new Date().toISOString() });
    return final;
  }
}
