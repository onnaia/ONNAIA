// relais-annuaire.js — Relais et annuaire des IA : état du relais, pannes mémorisées, mesures de
// réussite, catalogue vérifié, registre partagé, examen discret des IA personnelles.
import { WORKER_URL, MODELES_PERSO } from "./config.js";
import * as JN from "./journal.js";
import {
  definirRelaisAdaptateurs,
  listerModelesPerso,
  equipeSansExamen,
} from "./onnaia-corps.mjs";
import { peut } from "./droits.js";
import { upd } from "./connexion.js";
import { L, S, V, st, toast } from "./etat.js";
import { cfCaps, cfV, enrober, nx, puterOK } from "./moteur-ia.js";
import { limite, pbadge, puterChat, puterModeles } from "./puter.js";

// État du relais : la dernière valeur connue sert tout de suite (démarrage instantané), puis elle est rafraîchie en arrière-plan.
export async function workerFrais() {
  try {
    const a = new AbortController(),
      to = setTimeout(() => a.abort(), 5000);
    const r = await fetch(WORKER_URL, { signal: a.signal });
    clearTimeout(to);
    const j = await r.json();
    if (!j || !j.ok) throw new Error("worker " + ((j && j.error) || r.status));
    const o = { v: +j.v || 1, caps: j.caps || {}, t: Date.now(), app: V };
    S.s("cfi", o);
    return o;
  } catch (e) {
    JN.log("worker_info_erreur", { msg: String((e && e.message) || e).slice(0, 100) });
    return null;
  }
}

export async function workerInfo() {
  const c = S.g("cfi", null);
  if (c && c.v && c.app === V) return c;
  return (await workerFrais()) || { v: 1, caps: {}, t: 0 };
}

// Pannes longues mémorisées entre deux lancements : fournisseur (clé = nom) ou modèle seul (clé = « m: » + identifiant).
function restaurerPannes() {
  const A = nx.annuaire,
    now = Date.now(),
    pn = S.g("pannes", {});
  let menage = false;
  for (const [k, o] of Object.entries(pn || {})) {
    if (!o || o.j <= now || (/gemini/.test(k) && !k.startsWith("m:") && o.k === "quota")) {
      delete pn[k];
      menage = true;
      continue;
    } // v3.2 : quota Gemini = par modèle, plus jamais tout le fournisseur
    if (k.startsWith("m:")) {
      const e = A.entrees.get(k.slice(2));
      if (e) e.panneJusqua = o.j;
    } else A.poserPanneFournisseur(k, { kind: o.k, raison: o.r, dureeMs: o.j - now });
  }
  if (menage) S.s("pannes", pn);
}

// Mesures de chaque IA (réussite, rapidité) : gardées sur l'appareil pour qu’Onnaïa choisisse mieux à chaque lancement.
let statsT = 0;

// Catalogue vérifié par le relais (v6) : les modèles retirés par leur fournisseur ne sont plus appelés.
// 3.9.0 : UNE seule mise à jour par mois (au premier lancement du mois, quand les quotas gratuits repartent à zéro) :
// les modèles disparus sont écartés, les nouveaux modèles gratuits (relais v19) sont ajoutés et utilisés tout de suite.
// Entre deux mises à jour, un modèle en panne n'est mis en pause que le temps nécessaire (annuaire-ia.js), jamais tout le mois.
export const moisCatalogue = (d = new Date()) => d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");

export async function catalogue() {
  if (cfV < 6 || !navigator.onLine) return;
  const c = S.g("cat", null);
  if (c && c.mois === moisCatalogue()) return;
  try {
    const r = await limite(
      fetch(WORKER_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "catalogue" }),
      }),
      12000,
    );
    if (!r.ok) return;
    const j = await r.json();
    if (!j || !j.dispo) return;
    const nouveaux = j.nouveaux && typeof j.nouveaux === "object" ? j.nouveaux : {},
      avant = JSON.stringify((c && c.nouveaux) || {});
    S.s("cat", { t: Date.now(), mois: moisCatalogue(), d: j.dispo, nouveaux });
    if (JSON.stringify(nouveaux) !== avant) configurer(); // nouveaux modèles : ajoutés tout de suite
    const ret = nx.annuaire.appliquerCatalogue(j.dispo);
    JN.log("catalogue", { retires: ret.length, ids: ret.slice(0, 20), nouveaux: (nouveaux.openrouter || []).slice(0, 12) });
  } catch (e) {
    JN.log("catalogue_erreur", { msg: String((e && e.message) || e).slice(0, 80) });
  }
}

// Registre partagé : mesures anonymes envoyées au relais (2 min au plus), mesures de tous reçues en retour
let dernierPartage = 0;

function partagerRegistre() {
  if (!cfCaps || !cfCaps.registre || !navigator.onLine || Date.now() - dernierPartage < 120000) return;
  dernierPartage = Date.now();
  nx.partagerRegistre(WORKER_URL).catch(() => {});
}

// 3.9.2 : liste des modèles Puter relue à la connexion puis une fois par mois (gratuit : aucune réponse d'IA demandée)
let puterLu = false;
async function actualiserPuter() {
  const c = S.g("putermod", null);
  if (puterLu || !navigator.onLine || (c && c.mois === moisCatalogue() && Array.isArray(c.l))) return;
  puterLu = true;
  const l = await puterModeles();
  if (!l) return;
  S.s("putermod", { mois: moisCatalogue(), l });
  JN.log("puter_modeles", { ok: true, n: l.length });
  configurer();
}

export function configurer() {
  try {
    definirRelaisAdaptateurs(cfCaps && cfCaps.persohttp ? WORKER_URL : "");
  } catch {}
  setTimeout(partagerRegistre, 3000);
  setTimeout(() => {
    try {
      navigator.onLine && nx.routeurSens && nx.routeurSens.preparer().catch(() => {});
    } catch {}
  }, 1500); // routeur prêt avant le 1er message
  try {
    const r = nx.configurerOnnaia({
      workerUrl: WORKER_URL,
      workerVersion: cfV,
      workerCaps: cfCaps,
      puterChat: puterOK ? puterChat : null,
      puterListe: puterOK ? (S.g("putermod", null) || {}).l || null : null,
      perso: peut("byok") ? st.perso : [],
      fetchFn: (...x) => fetch(...x),
      nouveaux: (S.g("cat", null) || {}).nouveaux || {},
    });
    L("config", { ajoutes: r.ajoutes.length, refuses: r.refuses.map((x) => x.id) });
  } catch (e) {
    L("config_error", { msg: String((e && e.message) || e) });
  }
  const cat = S.g("cat", null);
  if (cat && cat.d) nx.annuaire.appliquerCatalogue(cat.d);
  restaurerPannes();
  enrober();
  upd();
  pbadge();
  if (puterOK) actualiserPuter();
}

// Fournisseurs perso : liste des modèles relue une fois par mois en arrière-plan (sans rien consommer).
// Une clé refusée met le fournisseur en pause, avec la raison dans les réglages.
export async function reexaminerPerso() {
  if (!navigator.onLine) return;
  let change = false;
  for (const p of st.perso) {
    if (!p || p.model !== "*" || p.cat || p.actif === false) continue;
    if (p.examen && Date.now() - p.examen < 30 * 864e5 && Array.isArray(p.ids) && p.v32 && p.v392) continue; // v3.2 : un réexamen pour garder aussi les modèles utiles aux petites tâches // v3 : un fournisseur ajouté avant la v3 est réexaminé une fois (tous ses modèles gardés)
    try {
      const detail = new Map(),
        wu = cfCaps.byok ? WORKER_URL : "";
      let ids = [];
      try {
        ids = await listerModelesPerso({
          url: p.url,
          apiKey: p.apiKey,
          fetchFn: (...x) => fetch(...x),
          workerUrl: wu,
          detail,
        });
      } catch (e) {
        if (e && e.kind === "auth") {
          p.actif = false;
          p.probleme = "Clé refusée par " + p.nom + " : crée une nouvelle clé.";
          p.examen = Date.now();
          change = true;
          continue;
        }
        throw e;
      }
      const tp = MODELES_PERSO.find(
        (m) => m.url && String(m.url).replace(/\/+$/, "") === String(p.url).replace(/\/+$/, ""),
      );
      if (!ids.length && tp && tp.defauts) ids = tp.defauts.slice();
      // 3.9.2 : plus d'examen (il consommait la clé) : la liste (gratuite) est relue une fois par mois ; nouveaux modèles
      // ajoutés, modèles disparus retirés, ce qui a déjà été mesuré est gardé
      const choix = equipeSansExamen(
        ids.map((id) => detail.get(id) || id),
        p.choix,
      );
      p.examen = Date.now();
      change = true;
      JN.log("perso_reexamen", { nom: p.nom, n: ids.length, retenus: choix.length });
      if (choix.length) {
        p.choix = choix;
        p.ids = ids.slice(0, 400);
        p.nbModeles = ids.length;
        p.v32 = 1;
        p.v392 = 1;
        delete p.probleme;
      }
    } catch (e) {
      JN.log("perso_reexamen_erreur", { nom: p.nom, msg: String((e && e.message) || e).slice(0, 120) });
    }
  }
  if (change) {
    S.s("perso", st.perso);
    configurer();
    const pb = st.perso.filter((p) => p.probleme && p.actif === false);
    if (pb.length)
      toast(
        pb.length === 1
          ? pb[0].nom + " mis en pause : " + pb[0].probleme
          : pb.length + " IA personnelles mises en pause (détails dans Réglages → Connexions IA)",
      );
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherRelaisAnnuaire() {
  nx.annuaire.avis = S.g("avisia", {});

  nx.annuaire.surAvis = (a) => S.s("avisia", a);

  nx.annuaire.statsInit = S.g("iastats", {});

  nx.annuaire.surStats = () => {
    clearTimeout(statsT);
    statsT = setTimeout(() => {
      const o = {};
      for (const e of nx.annuaire.entrees.values())
        if (e.st && e.st.n > 0.05)
          o[e.id] = { n: +e.st.n.toFixed(3), ok: +e.st.ok.toFixed(3), lat: e.st.lat || 0 };
      S.s("iastats", o);
      nx.annuaire.statsInit = o;
    }, 1500);
  };

  setInterval(partagerRegistre, 150000);
}
