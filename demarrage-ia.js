// demarrage-ia.js — Démarrage du moteur : configuration des IA disponibles dès l'ouverture, sans
// attendre Puter ; mode local.
import * as JN from "./journal.js";
import { audDemarrer } from "./audience.js";
import { finLocalQuota } from "./barre-ecriture.js";
import { relaisConnu } from "./compte.js";
import { upd } from "./connexion.js";
import { $, L, S, st } from "./etat.js";
import {
  actifs,
  cfCaps,
  cfV,
  definirCfCaps,
  definirCfV,
  definirPuterOK,
  enrober,
  nx,
  puterOK,
} from "./moteur-ia.js";
import { limite, pbadge, puterCredit } from "./puter.js";
import { catalogue, configurer, reexaminerPerso, workerFrais, workerInfo } from "./relais-annuaire.js";

// Démarrage : rien n'attend Puter. Les IA du relais sont prêtes tout de suite ; Puter s'ajoute dès qu'il est chargé et connecté.
async function demarrer() {
  nx.annuaire.surPanne = (ev) => {
    L("panne_" + ev.niveau, {
      fournisseur: ev.fournisseur,
      id: ev.id,
      kind: ev.kind,
      raison: ev.raison,
      ms: ev.jusqua - Date.now(),
    });
    if (ev.niveau !== "tache" && ev.jusqua - Date.now() > 300e3) {
      const pn = S.g("pannes", {});
      pn[ev.niveau === "fournisseur" ? ev.fournisseur : "m:" + ev.id] = {
        j: ev.jusqua,
        k: ev.kind,
        r: String(ev.raison || "").slice(0, 120),
      };
      S.s("pannes", pn);
    }
  };
  const wi = await workerInfo();
  definirCfV(wi.v);
  definirCfCaps(wi.caps || {});
  configurer();
  relaisConnu();
  audDemarrer();
  catalogue();
  setTimeout(reexaminerPerso, 4000);
  // 3.9.0 : stockage protégé + bandeau « espace presque plein » (rien n'est jamais effacé tout seul)
  import("./alerte-espace.js").then((M) => M.brancherAlerteEspace()).catch(() => {});
  // 3.8.0 : vidéos et musiques d’Onnaïa encore en cours quand l'appli a été fermée : leur suivi reprend
  setTimeout(() => import("./creation-medias.js").then((M) => M.reprendreCreationsOnnaia()).catch(() => {}), 1500);
  /* 3.5.1 : plus de sondage automatique (il vidait les quotas gratuits) : Onnaïa apprend des vraies demandes */ JN.log(
    "config_finale",
    { actifs: actifs().length, puter: puterOK, worker_v: cfV, perso: st.perso.length },
  );
  // Relais : rafraîchi en arrière-plan ; s'il a changé (mise à jour, nouvelles capacités), les IA sont reconfigurées.
  if (wi.t && navigator.onLine)
    workerFrais().then((o) => {
      if (o && (o.v !== cfV || JSON.stringify(o.caps) !== JSON.stringify(cfCaps))) {
        definirCfV(o.v);
        definirCfCaps(o.caps || {});
        configurer();
        catalogue();
        relaisConnu();
        JN.log("worker_maj", { v: cfV });
      }
    });
  // Puter : chargé en parallèle, ajouté dès qu'il est prêt (jusqu'à 15 s), sans jamais faire attendre une question.
  (async () => {
    for (let i = 0; i < 150 && !window.puter; i++) await new Promise((r) => setTimeout(r, 100));
    if (!window.puter) return;
    try {
      definirPuterOK(!!(await limite(Promise.resolve(window.puter.auth.isSignedIn()), 3000)));
    } catch {
      definirPuterOK(false);
    }
    if (puterOK) {
      configurer();
      finLocalQuota(true); // 3.9.1 : Puter connecté → plus besoin du mode Local automatique
      JN.log("puter_pret", {});
      puterCredit().then((ok) => {
        if (ok === false)
          nx.annuaire.poserPanneFournisseur("puter", {
            kind: "quota",
            raison: "crédit Puter épuisé",
            dureeMs: 3 * 3600e3,
          });
      });
    } else pbadge();
  })();
}

export function majModeLocal() {
  const b = $("#modeia");
  if (!b) return;
  const loc = !!st.horsLigne;
  b.classList.toggle("loc", loc);
  b.setAttribute("aria-pressed", String(loc));
  b.setAttribute(
    "aria-label",
    loc
      ? "Mode Local (sans IA) : touche pour revenir au mode IA"
      : "Mode IA : touche pour passer en mode Local (sans IA)",
  );
  $("#inwrap").classList.toggle("loc", loc);
  const i = $("#in");
  if (i)
    i.placeholder = loc
      ? innerWidth < 400
        ? "Mode Local…"
        : "Mode Local : demande à Onnaïa…"
      : innerWidth < 400
        ? "Message…"
        : "Écris à ONNAÏA…";
}

export let pret;

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherDemarrageIa() {
  finLocalQuota(); // 3.9.1 : mode Local automatique d'hier (limite atteinte) → retour au mode IA
  // Le démarrage ne doit jamais bloquer l'app : en cas d'erreur, Onnaïa continue avec ce qui a pu être configuré.
  pret = demarrer().catch((e) => {
    L("demarrage_erreur", { msg: String((e && e.message) || e).slice(0, 200) });
    try {
      enrober();
      upd();
    } catch {}
  });
}
