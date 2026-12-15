// agents.js — Agents à plusieurs (3.8.0) : logique pure, sans écran ni réseau (testée seule).
// Une demande est confiée à une petite équipe : un chef d'équipe répartit le travail (plan en JSON), 2 à 4 agents
// travaillent EN MÊME TEMPS chacun sur sa partie (avec Internet si besoin), puis un rédacteur assemble et relit le tout.

/** Rôles possibles. web : l'agent peut chercher sur Internet. */
export const ROLES = {
  chercheur: { nom: "Chercheur", ic: "loupe", web: true, consigne: "Tu rassembles les faits utiles et vérifiables (chiffres, dates, prix, lieux), en signalant ce qui doit être vérifié." },
  planificateur: { nom: "Planificateur", ic: "calendrier", web: false, consigne: "Tu construis le plan d'action concret : étapes dans l'ordre, délais, dépendances." },
  budget: { nom: "Budget", ic: "euro", web: false, consigne: "Tu chiffres : coûts détaillés poste par poste, total, pistes pour économiser. Les montants sont des estimations." },
  analyste: { nom: "Analyste", ic: "graphique", web: false, consigne: "Tu compares les options : avantages, inconvénients, risques, et tu recommandes avec tes raisons." },
  redacteur: { nom: "Rédacteur", ic: "plume", web: false, consigne: "Tu rédiges les textes demandés (messages, lettres, présentations), prêts à l'emploi." },
  developpeur: { nom: "Développeur", ic: "code", web: false, consigne: "Tu écris le code nécessaire, complet et commenté, avec la façon de l'utiliser." },
  expert: { nom: "Expert", ic: "diplome", web: false, consigne: "Tu apportes l'expertise du domaine : règles, bonnes pratiques, pièges à éviter." },
};
const IDS = Object.keys(ROLES);
export const MIN_AGENTS = 2;
export const MAX_AGENTS = 4;

/** Consigne du chef d'équipe : répartir la demande en tâches, réponse en JSON uniquement. */
export function consignePlan(demande, contexte = "") {
  return (
    "Tu es le chef d'une équipe d'agents IA. Répartis cette demande entre " +
    MIN_AGENTS +
    " à " +
    MAX_AGENTS +
    " agents qui travailleront en même temps, chacun sur une partie différente et complémentaire (pas de doublon).\n" +
    "Rôles possibles : " +
    IDS.map((k) => k + " (" + ROLES[k].consigne.replace(/^Tu /, "").split(" : ")[0] + ")").join(" ; ") +
    ".\n" +
    'Réponds UNIQUEMENT avec ce JSON, sans texte autour : {"agents":[{"role":"chercheur","tache":"…","web":true}]}\n' +
    "« tache » : une consigne précise d'une phrase pour cet agent. « web » : true seulement si l'agent a besoin d'informations récentes sur Internet.\n" +
    (contexte ? "\nDébut de la conversation :\n" + contexte + "\n" : "") +
    "\nDemande : " +
    demande
  );
}

/** Lit le plan renvoyé par l'IA (JSON parfois entouré de texte ou de ```). Sans plan valable : plan par défaut. */
export function lirePlan(texte, demande = "") {
  let brut = String(texte || "");
  const m = brut.match(/\{[\s\S]*\}/);
  let l = [];
  if (m) {
    try {
      const j = JSON.parse(m[0]);
      l = Array.isArray(j) ? j : Array.isArray(j.agents) ? j.agents : [];
    } catch {
      l = [];
    }
  }
  const vus = new Set(),
    plan = [];
  for (const a of l) {
    const role = String((a && a.role) || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
    const tache = String((a && a.tache) || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!ROLES[role] || tache.length < 8 || vus.has(role)) continue;
    vus.add(role);
    plan.push({ role, tache, web: !!a.web && ROLES[role].web });
    if (plan.length >= MAX_AGENTS) break;
  }
  return plan.length >= MIN_AGENTS ? plan : planParDefaut(demande);
}

/** Plan simple et sûr quand le chef d'équipe n'a pas répondu correctement. */
export function planParDefaut(demande = "") {
  const d = String(demande).toLowerCase();
  const plan = [{ role: "chercheur", tache: "Rassemble les informations et les faits utiles pour répondre à la demande.", web: /prix|tarif|actu|202\d|horaire|meilleur|compar|avis|voyage|week|séjour|sejour/.test(d) }];
  if (/code|appli|site|programme|script|fonction/.test(d)) plan.push({ role: "developpeur", tache: "Écris le code demandé, complet et prêt à l'emploi.", web: false });
  else if (/budget|co[uû]t|prix|€|euros?|combien/.test(d)) plan.push({ role: "budget", tache: "Chiffre la demande poste par poste avec un total.", web: false });
  else plan.push({ role: "planificateur", tache: "Construis un plan d'action concret, étape par étape.", web: false });
  plan.push({ role: "analyste", tache: "Compare les options possibles et recommande la meilleure avec tes raisons.", web: false });
  return plan;
}

/** Consigne d'un agent. sources : extraits web numérotés (facultatif). */
export function consigneAgent({ role, tache }, demande, sources = "") {
  const R = ROLES[role] || ROLES.expert;
  return (
    "Tu es l'agent « " +
    R.nom +
    " » d'une équipe qui travaille sur la demande d'un utilisateur. " +
    R.consigne +
    "\nTa tâche (et seulement elle, les autres agents font le reste) : " +
    tache +
    "\nDemande de l'utilisateur : " +
    demande +
    (sources ? "\n\nSources trouvées sur Internet (numérotées, cite [n]) :\n" + sources : "") +
    "\n\nRéponds en français, en Markdown, de façon concise et concrète (au plus 350 mots). Pas d'introduction."
  );
}

/** Consigne du rédacteur final : assembler, vérifier la cohérence, livrer une réponse unique. */
export function consigneSynthese(demande, resultats) {
  return (
    "Tu es le rédacteur final d'une équipe d'agents IA. Assemble leurs travaux en UNE réponse complète et directement utilisable pour l'utilisateur, en Markdown : un résumé de 2 lignes, puis les parties utiles avec des titres. " +
    "Relis en vérifiant : enlève les doublons, corrige les contradictions (garde l'information la plus prudente et dis-le), garde les numéros de sources [n] tels quels. " +
    "Ne parle pas des agents ni de l'équipe. Pose au plus une question à la fin si une information importante manque.\n\n" +
    "Demande de l'utilisateur : " +
    demande +
    "\n\n" +
    resultats
      .map((r) => "### Travail de l'agent " + (ROLES[r.role] || ROLES.expert).nom + (r.ok ? "" : " (n'a pas pu finir)") + "\n" + (r.ok ? r.texte : "(rien)"))
      .join("\n\n")
  );
}

/** Demande qui ne mérite pas une équipe (salutation, merci, oui/non) : réponse normale. */
export const tropSimple = (t) =>
  String(t || "").trim().split(/\s+/).length < 4 ||
  /^(?:merci|ok|oui|non|d'accord|super|parfait|salut|bonjour|bonsoir|coucou)\b/i.test(String(t || "").trim());

const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * 3.9.5 — Déclenchement AUTOMATIQUE de l'équipe, d'après le message seul (jamais à l'oral ni hors ligne : vérifié
 * par l'appelant). Volontairement strict : une équipe ne se monte que pour une demande vraiment large et à
 * plusieurs facettes (sinon une IA seule, un métier ou un outil suffit, et c'est plus rapide et moins coûteux).
 * Le mode Expert peut la couper. Renvoie true si l'équipe est justifiée.
 */
export function demandeEquipe(texte) {
  const t = String(texte || "").trim();
  if (tropSimple(t) || t.length < 50) return false;
  const n = norm(t);
  // 1) Demande explicite d'un travail d'équipe ou d'un dossier complet.
  if (/\b(a plusieurs|en equipe|plan complet|dossier complet|de a a z|prends? tout en charge|sous tous les angles|plusieurs angles|organise moi tout)\b/.test(n))
    return true;
  // 2) Demande à plusieurs facettes différentes reliées entre elles (budget ET planning ET comparaison…).
  const facettes = [
    /\b(budget|cout|couts|prix|combien ca (?:coute|couterait)|chiffrage|chiffre|financ)/,
    /\b(planning|calendrier|etapes|organis|programme|deroulement|retroplanning|dates)/,
    /\b(compar|avantages? et inconvenients|pour et contre|les? options|alternatives|quel\w* choisir)/,
    /\b(recherch|renseign|informations? sur|etat des lieux|ce qui existe|sur le marche)/,
    /\b(redige|ecris|redaction|lettre|message|presentation|argumentaire|pitch)/,
  ].filter((re) => re.test(n)).length;
  return facettes >= 2 && /\b(et|puis|ainsi que|avec (?:un|une|des|le|la)|aussi|en plus)\b/.test(n);
}
