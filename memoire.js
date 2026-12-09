// memoire.js — Mémoire d’Onnaïa : apprendre une information, répondre à « que sais-tu de moi »,
// prénom mémorisé.
import { extraireMemoires } from "./onnaia-corps.mjs";
import * as JN from "./journal.js";
import { S } from "./etat.js";
import { nx } from "./moteur-ia.js";

export const nm = (t) =>
  String(t || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function apprendre(t) {
  try {
    const plusieurs = extraireMemoires(t);
    for (const m2 of plusieurs.slice(1))
      if (!nx.memoires.some((k) => nm(k.texte) === nm(m2.texte))) {
        nx.memoires.push(m2);
        JN.log("memoire_ajout", m2);
      }
    let m = plusieurs[0] || null;
    if (!m) {
      const x = String(t).match(
        /\b(?:mon (?:nom|prenom|prénom) (?:est|c'est|c’est)|je me (?:prénomme|prenomme|nomme)|moi c'est|moi c’est)\s+([A-Za-zÀ-ÿ'’-]{2,30})/i,
      );
      if (x)
        m = {
          categorie: "identite",
          texte: "Je m'appelle " + cap1(x[1]) + ".",
          date: new Date().toISOString(),
        };
    }
    if (m && !nx.memoires.some((k) => nm(k.texte) === nm(m.texte))) {
      nx.memoires.push(m);
      S.s("memoires", nx.memoires);
      JN.log("memoire_ajout", m);
    }
  } catch (e) {
    JN.log("memoire_erreur", { msg: String((e && e.message) || e) });
  }
}

export function memRepondre(t) {
  const n = nm(t),
    nom = () => {
      const k = nx.memoires.find((x) => /m'appelle/i.test(x.texte || ""));
      return k
        ? String(k.texte)
            .replace(/^Je m'appelle\s*/i, "")
            .replace(/\.$/, "")
        : null;
    };
  if (
    /(comment je m appelle|quel est mon (prenom|nom)|tu connais mon (prenom|nom)|tu sais comment je m appelle|tu te souviens de mon (prenom|nom))/.test(
      n,
    )
  ) {
    const p = nom();
    return p
      ? "Tu t'appelles " + p + "."
      : "Je ne sais pas encore comment tu t'appelles. Dis-moi : « Je m'appelle … ».";
  }
  if (
    /(que sais tu de moi|qu est ce que tu sais de moi|ce que tu sais sur moi|dis moi ce que tu sais de moi)/.test(
      n,
    )
  ) {
    return nx.memoires.length
      ? "Voici ce que je retiens de toi :\n" + nx.memoires.map((x) => "• " + x.texte).join("\n")
      : "Je ne sais encore rien sur toi. Dis-moi par exemple : « Je m'appelle … » ou « J'aime … ».";
  }
  return null;
}

export const prenomMem = () => {
  const k = nx.memoires.find((x) => /m'appelle/i.test(x.texte || ""));
  return k
    ? String(k.texte)
        .replace(/^Je m'appelle\s*/i, "")
        .replace(/\.$/, "")
        .trim()
    : "";
};
