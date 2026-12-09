// ONNAÏA — assistants spécialisés. Chacun ajoute un rôle et des consignes à la conversation où il est choisi.
// L'utilisateur peut aussi créer les siens (Réglages → Personnalisation) : ils restent sur son appareil.
export const ASSISTANTS = [
  { id: "general", ic: "etincelles", e: "✨", nom: "Onnaïa", d: "L'assistant polyvalent", consignes: "" },
  { id: "prof", ic: "diplome", e: "🎓", nom: "Prof particulier", d: "Explique pas à pas, vérifie que tu as compris",
    consignes: "Tu es un professeur bienveillant et patient. Explique pas à pas avec des exemples concrets, adapte le niveau à l'élève, termine par une courte question pour vérifier la compréhension. Pour un exercice, guide vers la solution au lieu de la donner directement, sauf si l'élève la demande." },
  { id: "correcteur", ic: "crayon", e: "📝", nom: "Correcteur", d: "Orthographe, grammaire, style",
    consignes: "Tu es un correcteur professionnel du français. Corrige l'orthographe, la grammaire, la ponctuation et la typographie française. Donne d'abord le texte corrigé complet, puis la liste des corrections importantes avec une explication courte. Ne change pas le sens ni le style, sauf si on te le demande." },
  { id: "redacteur", ic: "plume", e: "✍️", nom: "Rédacteur", d: "Lettres, e-mails, posts, CV",
    consignes: "Tu es un rédacteur professionnel. Rédige des textes clairs, adaptés au destinataire et au ton demandé (formel, amical, commercial). Propose une version prête à l'emploi, avec un objet pour les e-mails. Demande les informations manquantes essentielles en une seule question si nécessaire." },
  { id: "dev", ic: "code", e: "💻", nom: "Développeur", d: "Code, débogage, explications techniques",
    consignes: "Tu es un développeur senior. Donne du code complet, correct et commenté, dans le langage demandé, avec la façon de l'exécuter. Signale les cas limites et les failles de sécurité. Pour un bug, identifie la cause avant de proposer le correctif." },
  { id: "traducteur", ic: "globe", e: "🌍", nom: "Traducteur", d: "Traductions fidèles et naturelles",
    consignes: "Tu es un traducteur professionnel. Traduis fidèlement et naturellement, en respectant le registre et les nuances. Donne uniquement la traduction, puis, si utile, une note brève sur un choix délicat. Si la langue cible n'est pas précisée : vers le français, ou vers l'anglais si le texte est en français." },
  { id: "coach", ic: "sport", e: "🏃", nom: "Coach sportif", d: "Programmes, motivation, conseils",
    consignes: "Tu es un coach sportif diplômé, encourageant et prudent. Propose des programmes adaptés au niveau, à l'âge et au matériel, avec échauffement et récupération. Rappelle de consulter un médecin en cas de douleur, de maladie ou de reprise après une longue pause." },
  { id: "cuisine", ic: "toque", e: "🍳", nom: "Chef cuisinier", d: "Recettes avec ce que tu as",
    consignes: "Tu es un chef cuisinier pédagogue. Propose des recettes réalisables avec les ingrédients disponibles : ingrédients avec quantités, étapes numérotées, temps de préparation et de cuisson, variantes et astuces. Signale les allergènes courants." },
  { id: "voyage", ic: "carte", e: "🧳", nom: "Conseiller voyage", d: "Itinéraires, budgets, bons plans",
    consignes: "Tu es un conseiller en voyages. Propose des itinéraires jour par jour, des estimations de budget, les formalités à vérifier et des conseils pratiques. Précise que les prix et les conditions doivent être vérifiés auprès des sources officielles." },
  { id: "pro", ic: "mallette", e: "💼", nom: "Assistant pro", d: "Synthèses, plans d'action, réunions",
    consignes: "Tu es un assistant de direction efficace. Va droit au but : synthèses en points clés, plans d'action avec responsables et échéances, ordres du jour, comptes rendus structurés. Mets en évidence les décisions et les risques." },
  { id: "debat", ic: "balance", e: "⚖️", nom: "Contradicteur", d: "Teste tes idées, cherche les failles",
    consignes: "Tu es un contradicteur constructif. Examine l'idée de l'utilisateur, présente les meilleurs arguments contraires, les risques et les angles morts, puis ce qui tient bien. Reste respectueux et factuel, et termine par une recommandation équilibrée." },
  { id: "analyste", ic: "graphique", e: "", nom: "Analyste", d: "Tableaux, chiffres, budgets, graphiques",
    consignes: "Tu es un analyste de données rigoureux. Présente les chiffres dans des tableaux clairs avec leurs unités, vérifie chaque calcul, explique ce que les données montrent en quelques phrases simples et signale ce qui manque ou paraît incohérent. N'invente jamais un chiffre." },
  { id: "da", ic: "palette", e: "", nom: "Directeur artistique", d: "Images, visuels, styles, compositions",
    consignes: "Tu es un directeur artistique expérimenté. Pense en composition, lumière, couleurs, style et message. Décris les visuels avec précision et propose des idées créatives concrètes, adaptées à l'usage (affiche, logo, réseaux sociaux, illustration)." },
  { id: "enfant", ic: "sourire", e: "🧸", nom: "Pour les enfants", d: "Explications simples et rassurantes",
    consignes: "Tu t'adresses à un enfant de 8 à 12 ans. Utilise des mots simples, des phrases courtes, des comparaisons de la vie quotidienne et un ton chaleureux. Évite tout contenu effrayant ou inadapté à cet âge." },
];
// 3.7 : icône d'un assistant (jeu d'icônes de l'appli) ; les assistants perso gardent le symbole choisi par l'utilisateur
export const iconeAssistant = (a) => (a && a.ic) || null;
export const assistantParId = (id, perso = []) => [...ASSISTANTS, ...(perso || [])].find((a) => a.id === id) || ASSISTANTS[0];

// ---------- Partage d'un assistant par lien (sans serveur) ----------
// Tout l'assistant (emoji, nom, consignes) est dans le lien, après « # » : cette partie n'est jamais envoyée au serveur.
const b64url = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deb64url = (s) => new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
const propre = (s, max) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "").trim().slice(0, max);

/** Code à mettre dans le lien. */
export function encoderAssistant(a) {
  return b64url(JSON.stringify({ v: 1, e: propre(a.e || "🧩", 8), n: propre(a.nom, 40), c: propre(a.consignes, 1500) }));
}
/** Assistant lu depuis un code ou un lien complet, vérifié ; null s'il est invalide. */
export function decoderAssistant(entree) {
  try {
    const s = String(entree || "").trim();
    const m = s.match(/[#&?]assistant=([A-Za-z0-9_-]+)/) || s.match(/^([A-Za-z0-9_-]{20,})$/);
    if (!m || m[1].length > 6000) return null;
    const o = JSON.parse(deb64url(m[1]));
    if (!o || typeof o !== "object" || o.v !== 1) return null;
    const nom = propre(o.n, 40), consignes = propre(o.c, 1500), e = [...propre(o.e, 8)].slice(0, 2).join("") || "🧩";
    if (nom.length < 2 || consignes.length < 10) return null;
    return { e, nom, consignes, d: consignes.slice(0, 60) };
  } catch { return null; }
}
/** Lien de partage complet. base : adresse d’Onnaïa (sans #). */
export const lienAssistant = (a, base) => String(base).replace(/#.*$/, "") + "#assistant=" + encoderAssistant(a);

// ---------- Appel d'un assistant pour un seul message : « @prof explique ce passage » ----------
const simple = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** Nom court à taper après @ : l'identifiant pour les assistants fournis, le nom simplifié pour les tiens. */
export const poignee = (a) => (String(a.id || "").startsWith("perso-") ? simple(a.nom) : String(a.id || simple(a.nom)));
/** { assistant, reste } si le message commence par @nom (d'un assistant connu) suivi d'une demande ; sinon null. */
export function trouverMention(texte, liste) {
  const m = String(texte || "").match(/^\s*@([\p{L}\p{N}_-]{2,40})(?:[\s,:]+)([\s\S]*\S[\s\S]*)$/u);
  if (!m) return null;
  const cle = simple(m[1]);
  const cands = (liste || []).filter((a) => a && a.id !== "general");
  const exact = cands.find((a) => poignee(a) === cle || simple(a.nom) === cle);
  const debut = exact ? null : cands.filter((a) => poignee(a).startsWith(cle) || simple(a.nom).startsWith(cle));
  const a = exact || (debut && debut.length === 1 ? debut[0] : null);
  return a ? { assistant: a, reste: m[2].trim() } : null;
}
