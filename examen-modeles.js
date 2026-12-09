// examen-modeles.js — Examen des modèles d'une clé personnelle (3 réponses vérifiables), équipe
// d'IA retenue, liste des modèles, raisons d'échec.
import { latSupposee } from "./noyau.js";
import { appelEleven, estEleven } from "./adaptateur-elevenlabs.js";
import { CATALOGUE_FAL, estFal } from "./adaptateur-fal.js";
import { CATALOGUE_REPLICATE, estReplicate } from "./adaptateur-replicate.js";
import { CATALOGUE_STABILITY, estStability } from "./adaptateur-stability.js";
import { appelPersoSimple, fetchAdapte } from "./adaptateurs.js";
import { RELAIS_ADAPTATEURS, definirRelaisAdaptateurs, lireErreur, viaRelais } from "./aides-adaptateurs.js";
import { estFacturation } from "./erreurs-livraison.js";
import { CODE, EXAMEN, PAS_CHAT, RAISON, decrireModele, niveauModele } from "./niveaux-modeles.js";

/** Fait passer l'examen aux candidats (en parallèle). -> [{ id, note (0-3), ms, erreur }] */
export async function examinerModeles({
  url,
  apiKey,
  ids,
  fetchFn,
  workerUrl = "",
  timeoutMs = 25000,
  surProgres = null,
  assezMs = 12000,
}) {
  let faits = 0;
  const t00 = Date.now(),
    fini = new Map();
  // On n'attend pas les retardataires : dès que 2 modèles ont réussi et que « assezMs » est passé, l'examen se termine
  // (un modèle qui met plus longtemps à répondre à 3 petites questions serait de toute façon trop lent à l'usage).
  const tous = (ids || []).map(async (id) => {
    const t0 = Date.now();
    let r;
    try {
      const texte = await appelPersoSimple({
        url,
        apiKey,
        model: id,
        fetchFn,
        workerUrl,
        timeoutMs,
        maxTokens: 1024,
        messages: [{ role: "user", content: EXAMEN.question }],
      });
      r = {
        id,
        note: EXAMEN.noter(texte),
        ms: Date.now() - t0,
        ...(estFacturation(texte) ? { erreur: "crédit épuisé : " + String(texte).slice(0, 150) } : {}),
      };
    } catch (e) {
      r = { id, note: 0, ms: Date.now() - t0, erreur: String((e && e.message) || e).slice(0, 120) };
    }
    try {
      surProgres && surProgres(++faits, ids.length);
    } catch {}
    fini.set(id, r);
    return r;
  });
  await new Promise((resolve) => {
    Promise.all(tous).then(resolve);
    const iv = setInterval(() => {
      const ok = [...fini.values()].filter((r) => !r.erreur && r.note >= 2).length;
      if (fini.size === (ids || []).length || (ok >= 2 && Date.now() - t00 >= assezMs)) {
        clearInterval(iv);
        resolve();
      }
    }, 250);
    Promise.all(tous).then(() => clearInterval(iv));
  });
  return (ids || []).map(
    (id) => fini.get(id) || { id, note: 0, ms: Date.now() - t00, erreur: "trop lent (examen non terminé)" },
  );
}

/** Pourquoi aucun modèle n'a réussi l'examen, en clair. */
export function raisonEchecExamen(resultats, nom = "ce fournisseur") {
  const errs = (resultats || []).map((r) => r.erreur || "").filter(Boolean),
    tout = errs.join(" | ");
  if (!(resultats || []).length) return "Aucun modèle de conversation trouvé chez " + nom + ".";
  if (
    /pre-?paid|purchase|payment method|billing|top[- ]?up|paid balance|subscribe|plans|credits?|crédit|balance/i.test(
      tout,
    )
  )
    return (
      "Ton compte " +
      nom +
      " n'a plus de crédit ou demande un moyen de paiement. Recharge-le chez " +
      nom +
      ", puis ajoute-le de nouveau."
    );
  if (/invalid|unauthori[sz]ed|authentication|sign in|forbidden|clé refusée|not allowed/i.test(tout))
    return (
      "La clé " +
      nom +
      " est refusée (invalide, expirée ou sans les bons droits). Crée une nouvelle clé chez " +
      nom +
      "."
    );
  if (/quota|rate|limit|high demand|exceeded/i.test(tout))
    return "Les modèles de " + nom + " sont saturés ou hors quota en ce moment. Réessaie plus tard.";
  if (errs.length < (resultats || []).length)
    return (
      "Les modèles de " +
      nom +
      " répondent, mais pas correctement (réponses fausses ou hors sujet) : Onnaïa préfère ne pas les utiliser."
    );
  return "Aucun modèle de " + nom + " n'a répondu (" + (errs[0] || "erreur inconnue").slice(0, 120) + ").";
}

/** Équipe formée d'après l'examen : les meilleurs (justes ET rapides), un spécialiste du code, un de raisonnement, un rapide. */
export function equipeDepuisExamen(resultats) {
  const reussis = (resultats || []).filter((r) => !r.erreur && r.note >= 2 && r.ms < 15000); // plus de 15 s pour 3 petites réponses : trop lent
  const niv = (r) =>
    Math.max(2, Math.min(5, r.note === 3 ? niveauModele(r.id) : Math.min(niveauModele(r.id), 3)));
  const score = (r) => niv(r) * 10 + r.note * 3 - Math.min(r.ms, 20000) / 2000;
  const tri = reussis.slice().sort((a, b) => score(b) - score(a) || a.ms - b.ms);
  const pris = [],
    ajouter = (r, role) => {
      if (r && !pris.some((x) => x.id === r.id) && pris.length < 6)
        pris.push({ id: r.id, niveau: niv(r), role, lat: r.ms });
    };
  const rapide = tri.filter((r) => r.note === 3).sort((a, b) => a.ms - b.ms)[0];
  tri
    .filter((r) => !CODE.test(r.id) && !RAISON.test(r.id) && r !== rapide && r.ms <= 10000)
    .slice(0, 3)
    .forEach((r) => ajouter(r, "général"));
  ajouter(
    tri.find((r) => CODE.test(r.id)),
    "code",
  );
  ajouter(
    tri.find((r) => RAISON.test(r.id)),
    "raisonnement",
  );
  if (rapide && (pris.length === 0 || rapide.ms < Math.min(...pris.map((x) => x.lat)) * 0.7))
    ajouter(rapide, "rapide");
  else if (
    rapide &&
    !CODE.test(rapide.id) &&
    !RAISON.test(rapide.id) &&
    pris.filter((x) => x.role === "général").length < 3
  )
    ajouter(rapide, "général"); // pas vraiment plus rapide : elle reste une bonne IA générale
  if (!pris.some((x) => x.role === "général") && tri[0]) ajouter(tri[0], "général");
  return pris;
}

/**
 * ÉQUIPE COMPLÈTE (v3) : on ne coupe plus. Les modèles examinés (mesurés) + TOUS les autres modèles de conversation
 * utilisables du fournisseur, gratuits ou de prix inconnu, classés ensuite par niveau, vitesse et fiabilité réelle.
 * Jamais un modèle payant non examiné (pas de dépense surprise sur ta clé) ni un modèle qui a raté l'examen.
 */
export function equipeComplete(resultats, modeles) {
  const eq = equipeDepuisExamen(resultats),
    vus = new Set(eq.map((x) => x.id));
  const res = new Map((resultats || []).map((r) => [r.id, r]));
  // Rien d'utile n'est jeté, mais chacun à sa place (le routeur ne choisit un modèle que s'il atteint le niveau demandé) :
  //  - examiné et réussi mais hors de l'équipe de tête (ou lent) : gardé avec SA vitesse mesurée et son vrai niveau ;
  //  - examiné, 1 bonne réponse sur 3 : gardé au niveau 2 = petites tâches internes seulement, jamais pour répondre ;
  //  - en panne à l'examen (erreur, clé refusée, introuvable) ou 0 bonne réponse : écarté (il ne servirait à rien).
  for (const r of resultats || []) {
    if (vus.has(r.id) || r.erreur) continue;
    if (r.note >= 2) {
      vus.add(r.id);
      eq.push({
        id: r.id,
        niveau: Math.max(2, Math.min(5, r.note === 3 ? niveauModele(r.id) : Math.min(niveauModele(r.id), 3))),
        role: "général",
        lat: r.ms,
      });
    } else if (r.note === 1) {
      vus.add(r.id);
      eq.push({ id: r.id, niveau: 2, role: "petites tâches", lat: r.ms });
    }
  }
  const rates = new Set((resultats || []).filter((r) => r.erreur || r.note < 1).map((r) => r.id));
  for (const m of modeles || []) {
    const d = decrireModele(m);
    if (!d.utilisable || vus.has(d.id) || rates.has(d.id) || res.has(d.id) || PAS_CHAT.test(d.id)) continue;
    if (d.prix > 0 && !d.gratuit) continue; // payant et jamais testé : on ne dépense pas ton crédit à l'aveugle
    vus.add(d.id);
    eq.push({
      id: d.id,
      niveau: Math.max(2, Math.min(5, niveauModele(d.id))),
      role: "général",
      lat: latSupposee(d.id),
      nonExamine: true,
    });
  }
  return eq;
}

/**
 * 3.9.2 : TOUS les modèles de conversation d'une clé, sans examen (l'examen consommait la clé). Niveau de départ estimé
 * d'après le nom et la fiche du fournisseur, corrigé ensuite par les vraies réponses. Payants compris : c'est la clé de
 * l'utilisateur, et le routeur tient compte du prix (le moins cher qui a le niveau passe devant).
 * anciens : équipe précédente (on garde ce qui a déjà été mesuré pour un modèle toujours présent).
 */
export function equipeSansExamen(modeles, anciens = []) {
  const avant = new Map((anciens || []).filter((x) => x && x.id).map((x) => [x.id, x]));
  const eq = [],
    vus = new Set();
  for (const m of modeles || []) {
    const d = decrireModele(m);
    if (!d.utilisable || vus.has(d.id) || PAS_CHAT.test(d.id)) continue;
    vus.add(d.id);
    const a = avant.get(d.id);
    if (a && !a.nonExamine) {
      eq.push({ ...a, prix: d.prix ?? a.prix ?? null, gratuit: d.gratuit || undefined });
      continue;
    }
    eq.push({
      id: d.id,
      niveau: Math.max(2, Math.min(5, niveauModele(d.id))),
      role: CODE.test(d.id) ? "code" : RAISON.test(d.id) ? "raisonnement" : "général",
      lat: latSupposee(d.id),
      prix: d.prix,
      gratuit: d.gratuit || undefined,
      nonExamine: true,
    });
    if (eq.length >= 400) break;
  }
  return eq;
}

/** Raison lisible d'une erreur de fournisseur (formats OpenAI, NVIDIA, Google…). */
export function raisonErreurFournisseur(d, status) {
  const x = Array.isArray(d) ? d[0] : d;
  const det =
    x && Array.isArray(x.detail)
      ? x.detail
          .map((v) =>
            v && typeof v === "object"
              ? [
                  Array.isArray(v.loc) ? v.loc.filter((p) => p !== "body").join(".") : "",
                  v.msg || v.message || "",
                ]
                  .filter(Boolean)
                  .join(" : ")
              : String(v),
          )
          .filter(Boolean)
          .join(" ; ")
      : "";
  const m =
    x &&
    ((x.error && (x.error.message || (typeof x.error === "string" ? x.error : ""))) ||
      det ||
      (typeof x.detail === "string" ? x.detail : "") ||
      x.message ||
      x.title);
  return typeof m === "string" && m
    ? m.slice(0, 300)
    : status === 401 || status === 403
      ? "clé refusée par le fournisseur"
      : status === 404
        ? "adresse ou modèle introuvable"
        : "erreur " + status;
}

/**
 * Tous les modèles d'un fournisseur (GET …/models) avec la clé de l'utilisateur. Appel direct d'abord (la clé reste sur
 * l'appareil) ; si le navigateur est bloqué (CORS), via le relais Onnaïa (workerUrl). -> [id…]. Erreur : e.kind = "auth" | "erreur" | "network".
 */
export async function listerModelesPerso({ url, apiKey, fetchFn, workerUrl = "", detail = new Map() }) {
  const base = String(url || "")
    .replace(/\/chat\/completions\/?$/, "")
    .replace(/\/+$/, "");
  const ff = fetchAdapte(fetchFn);
  if (estFal(base)) {
    if (workerUrl) definirRelaisAdaptateurs(RELAIS_ADAPTATEURS || workerUrl);
    return CATALOGUE_FAL.slice();
  } // fal ne donne pas de liste courte : catalogue vérifié au premier usage
  if (estStability(base)) {
    if (workerUrl) definirRelaisAdaptateurs(RELAIS_ADAPTATEURS || workerUrl);
    let r = null;
    try {
      r = await (fetchFn || fetch)("https://api.stability.ai/v1/user/balance", {
        headers: { Authorization: "Bearer " + apiKey },
      });
    } catch {
      r = await viaRelais(fetchFn || ((...a) => fetch(...a)), {
        url: "https://api.stability.ai/v1/user/balance",
        key: apiKey,
        methode: "GET",
      });
    }
    if (!r.ok) {
      const e = await lireErreur(r);
      e.kind = r.status === 401 || r.status === 403 ? "auth" : "erreur";
      throw e;
    }
    return CATALOGUE_STABILITY.slice();
  }
  if (estEleven(base)) {
    if (workerUrl) definirRelaisAdaptateurs(RELAIS_ADAPTATEURS || workerUrl);
    const r = await appelEleven(fetchFn || ((...a) => fetch(...a)), apiKey, "/models").catch((e) => {
      e.kind = e.status === 401 || e.status === 403 ? "auth" : "erreur";
      throw e;
    });
    const l = await r.json();
    return (Array.isArray(l) ? l : l.models || [])
      .map((m) => m.model_id || m.id)
      .filter(Boolean)
      .concat(["scribe_v1", "music_v1"]);
  }
  if (estReplicate(base)) {
    if (workerUrl) definirRelaisAdaptateurs(RELAIS_ADAPTATEURS || workerUrl);
    const r = await viaRelais(fetchFn || ((...a) => fetch(...a)), {
      url: "https://api.replicate.com/v1/account",
      key: apiKey,
      methode: "GET",
    });
    if (!r.ok) {
      const e = await lireErreur(r);
      e.kind = r.status === 401 || r.status === 403 ? "auth" : "erreur";
      throw e;
    }
    return CATALOGUE_REPLICATE.slice();
  }
  const lire = async (r) => {
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(
        d && d.error && !d.error.message && typeof d.error === "string"
          ? d.error
          : raisonErreurFournisseur(d, r.status),
      );
      e.status = r.status;
      e.kind =
        r.status === 401 || r.status === 403 || d.kind === "auth"
          ? "auth"
          : d.kind === "network"
            ? "network"
            : "erreur";
      throw e;
    }
    const l = Array.isArray(d?.data)
      ? d.data
      : Array.isArray(d?.models)
        ? d.models
        : Array.isArray(d?.modeles)
          ? d.modeles
          : Array.isArray(d)
            ? d
            : [];
    const vus = new Set(),
      out = [];
    for (const m of l) {
      const id = typeof m === "string" ? m : m && (m.id || m.name || m.model);
      if (typeof id !== "string" || !id) continue;
      const k = id.replace(/^models\//, "");
      if (vus.has(k)) continue;
      vus.add(k);
      out.push(k);
      if (typeof m === "object") detail.set(k, { ...m, id: k });
    }
    return out;
  };
  try {
    return await lire(
      await ff(base + "/models", {
        headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" },
      }),
    );
  } catch (e) {
    if (e && e.status) throw e; // le fournisseur a répondu (clé refusée…) : pas la peine d'essayer le relais
    if (!workerUrl) {
      const x = new Error(
        "ce fournisseur bloque l'appel depuis le navigateur et le relais Onnaïa n'est pas à jour",
      );
      x.kind = "network";
      throw x;
    }
    return lire(
      await ff(workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "persomodeles", url: base, key: apiKey }),
      }),
    );
  }
}

/** Niveaux par fonctionnalité pour le routage (le spécialiste du code est meilleur en code, etc.). */
export function niveauxPour(choix) {
  const n = choix.niveau,
    base = { general: n, explication_simple: n, code: n, creative: n, translation: n, long_context: n };
  if (choix.role === "code") {
    base.code = Math.min(5, n + 1);
    base.creative = Math.max(2, n - 1);
  }
  if (choix.role === "raisonnement") {
    base.explication_simple = Math.max(2, n - 1);
  }
  return base;
}
