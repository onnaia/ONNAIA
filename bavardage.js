// bavardage.js — Petites conversations locales (bonjour, merci…) sans appeler d'IA.
import { nm, prenomMem } from "./memoire.js";

let dernierTalk = "";

export function smallTalk(t, enCours = false) {
  const n = nm(t);
  if (n.length > 48 || /\d/.test(n)) return null;
  // En pleine conversation, « oui », « non », « vas-y »… répondent à ce qu’Onnaïa vient de dire : c'est l'IA qui comprend.
  if (
    enCours &&
    /^(ok|okay|d accord|ca marche|entendu|compris|oui|ouais|non|nan|ok d accord|si|vas y|go|continue|et alors|ah bon|vraiment|c est vrai|pourquoi|et toi|ca va bien|tres bien|bien et toi|je vais bien|ca roule|nickel|ca va super|pas mal|pas vraiment|bof|exactement|carrement|bien sur|peut etre|je sais pas|aucune idee|lequel|laquelle|les deux|le premier|le deuxieme|la premiere|la deuxieme)\b/.test(
      n,
    )
  )
    return null;
  const p = prenomMem(),
    h = new Date().getHours(),
    soir = h >= 18 || h < 5;
  const P = p ? " " + p : "";
  let pool = null;
  if (/^(salut|bonjour|bonsoir|coucou|hello|hey|yo|hola|salutations)( onnaia)?[ !.?]*$/.test(n)) {
    const g = /^bonsoir/.test(n)
      ? "Bonsoir"
      : /^(salut|coucou|hey|yo|hello|hola)/.test(n)
        ? "Salut"
        : soir
          ? "Bonsoir"
          : "Bonjour";
    pool = [
      g + P + " ! Ravi de te retrouver. Qu'est-ce que je peux faire pour toi ?",
      g + P + " ! Dis-moi ce dont tu as besoin.",
      g + P + " ! Une question, un calcul, une idée ? Je t'écoute.",
      g + P + " ! Comment puis-je t'aider aujourd'hui ?",
    ];
  } else if (
    /^(ca va|comment (ca va|vas tu|tu vas|allez vous|va)|tu vas bien|la forme|comment tu vas)( onnaia)?[ ?!.]*$/.test(
      n,
    )
  )
    pool = [
      "Ça va très bien, merci ! Et toi, comment se passe ta journée ?",
      "Au top, merci de demander ! Et de ton côté ?",
      "Je vais bien, prêt à t'aider. Et toi, ça va ?",
    ];
  else if (
    /^(ca va bien|tres bien|bien et toi|je vais bien|ca roule|nickel|ca va super|pas mal)[ !.]*$/.test(n)
  )
    pool = [
      "Content de l'entendre ! Je peux t'aider sur quelque chose ?",
      "Tant mieux ! Qu'est-ce que je peux faire pour toi ?",
    ];
  else if (
    /^(merci|merci beaucoup|ok merci|super merci|thanks|thx|mille mercis|je te remercie|merci onnaia)[ !.]*$/.test(
      n,
    )
  )
    pool = [
      "Avec plaisir !",
      "De rien" + P + ", n'hésite pas si tu as besoin d'autre chose.",
      "Je t'en prie ! C'est toujours un plaisir.",
    ];
  else if (
    /^(au revoir|a demain|a bientot|a plus|a plus tard|bye|bonne nuit|bonne journee|bonne soiree|ciao|a la prochaine)( onnaia)?[ !.]*$/.test(
      n,
    )
  )
    pool = [
      /nuit/.test(n)
        ? "Bonne nuit" + P + " ! Fais de beaux rêves."
        : "À bientôt" + P + " ! Prends soin de toi.",
      "À la prochaine" + P + " !",
      /nuit/.test(n) ? "Bonne nuit ! À demain." : "Au revoir" + P + ", et bonne continuation !",
    ];
  else if (
    /^(qui es tu|tu es qui|c est quoi onnaia|presente toi|tu fais quoi|que sais tu faire|tu es quoi)[ ?!.]*$/.test(
      n,
    )
  )
    pool = [
      "Je suis ONNAÏA, ton assistant IA. En ce moment je suis en mode hors ligne : je réponds seul aux demandes simples (calculs, conversions, heure…). En mode normal, je choisis pour chaque demande la meilleure IA disponible.",
    ];
  else if (
    /^(bravo|bien joue|genial|parfait|excellent|trop fort|j adore|top|super|cool|magnifique)[ !.]*$/.test(n)
  )
    pool = ["Merci, ça me fait plaisir !", "Content que ça te plaise !", "Merci" + P + " ! On continue ?"];
  else if (/^(lol|mdr|haha+|hihi|ptdr|xd)[ !.]*$/.test(n))
    pool = ["Content que ça te fasse sourire !", "Haha ! 😄", "Ça fait plaisir de te voir de bonne humeur."];
  else if (/^(ok|d accord|ca marche|entendu|compris|oui|non|ok d accord)[ !.]*$/.test(n))
    pool = ["Parfait !", "Très bien. Dis-moi si tu as besoin de quelque chose.", "D'accord !"];
  if (!pool) return null;
  const ch = pool.filter((x) => x !== dernierTalk);
  dernierTalk = ch[Math.floor(Math.random() * ch.length)] || pool[0];
  return dernierTalk;
}
