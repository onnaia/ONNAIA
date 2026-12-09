// ONNAÏA — correcteur PRUDENT des fautes fréquentes (langage SMS, fautes phonétiques, accents oubliés), appliqué à la demande
// avant de choisir l'outil. Il ne corrige que des mots sans ambiguïté ; le message affiché reste celui de l'utilisateur.
const MOTS = {
  // questions
  kel: "quel", kelle: "quelle", kels: "quels", koi: "quoi", quoa: "quoi", pk: "pourquoi", pq: "pourquoi", pkoi: "pourquoi", pourkoi: "pourquoi",
  cb: "combien", cmb: "combien", cbien: "combien", combein: "combien", conbien: "combien", komben: "combien", kombien: "combien", koment: "comment", komment: "comment", cmt: "comment",
  // temps
  ajd: "aujourd'hui", auj: "aujourd'hui", aujourdhui: "aujourd'hui", aujourdui: "aujourd'hui", ojourdhui: "aujourd'hui", daujourdhui: "d'aujourd'hui", daujourdui: "d'aujourd'hui",
  demin: "demain", dmain: "demain", "2main": "demain",
  // verbes de demande (impératif)
  ecri: "écris", ecrie: "écris", ecrit: "écris", écri: "écris", écrit: "écris", redige: "rédige", rediges: "rédige",
  envoi: "envoie", envoit: "envoie", envoye: "envoie", envoies: "envoie",
  fé: "fais", fè: "fais", fai: "fais", fait: "fais", fe: "fais",
  mé: "mets", mai: "mets", mait: "mets", mais: "mets", met: "mets",
  cré: "crée", cree: "crée", crer: "créer", cre: "crée",
  rapelle: "rappelle", rapel: "rappelle", rappel: "rappelle", rappele: "rappelle",
  calcul: "calcule", calcule: "calcule",
  // mots fréquents
  stp: "s'il te plaît", svp: "s'il te plaît", pcq: "parce que", psk: "parce que", tjr: "toujours", tjrs: "toujours", bcp: "beaucoup",
  pourcent: "%", pourcents: "%", quizz: "quiz", kiz: "quiz", minutteur: "minuteur", minuteru: "minuteur",
  fon: "font", fo: "faut", jarrive: "j'arrive", jai: "j'ai", jsuis: "je suis", chui: "je suis"
};
// Remplacements qui dépendent du mot suivant (pour ne pas abîmer une phrase normale)
const AVANT = {
  mais: /^(?:un|une|moi|le|la|les)\b/,           // « mais un minuteur » → « mets un minuteur », mais « mais pourquoi » reste
  mai: /^(?:un|une|moi)\b/, met: /^(?:un|une|moi|le|la)\b/, mé: /^(?:un|une|moi|le|la)\b/, mait: /^(?:un|une|moi)\b/,
  fait: /^(?:[- ]?moi|un|une|des|le|la)\b/, fai: /^(?:[- ]?moi|un|une|des)\b/, fe: /^(?:[- ]?moi)\b/,
  ecrit: /^(?:[- ]?moi|un|une|a|à)\b/, écrit: /^(?:[- ]?moi|un|une|a|à)\b/,
  envoi: /^(?:[- ]?moi|un|une|a|à)\b/, envoye: /^(?:[- ]?moi|un|une|a|à)\b/, envoies: /^(?:[- ]?moi|un|une|a|à)\b/,
  rappel: /^(?:[- ]?moi)\b/, calcul: /^\s*\d/, fon: /^\s*\d/, fo: /^\s*(?:que|qu|combien)\b/,
  cre: /^(?:[- ]?moi|un|une)\b/,
};
// Seulement en début de phrase (impératifs ambigus ailleurs)
const DEBUT = new Set(["mais", "mai", "met", "mé", "mait", "fait", "fai", "fe", "ecrit", "écrit", "envoi", "envoye", "envoies", "rappel", "cre", "calcul"]);

/** Demande redressée (mêmes mots sauf les fautes sûres). */
export function redresser(texte, sauf = null) {
  let t = String(texte || "");
  if (t.length > 600) return t;                               // un long texte collé : on n'y touche pas
  t = t.replace(/\bc\s?(?:koi|quoi|koa)\b/gi, "c'est quoi").replace(/\bc ki\b/gi, "c'est qui").replace(/\bya\b/gi, "il y a").replace(/\bqd\b/gi, "quand");
  t = t.replace(/\bpour cent\b/gi, "%").replace(/\bpour-cent\b/gi, "%");
  const garde = (o, r) => (/^\p{Lu}/u.test(o) ? r[0].toUpperCase() + r.slice(1) : r);
  t = t.replace(/\b(?:fait|fai|fé|fè|fe)-(moi|nous|le|la)\b/giu, (x, p) => garde(x, "fais-" + p)).replace(/\b(?:ecrit|écrit|ecri|écri|ecrie)-(moi|nous)\b/giu, (x, p) => garde(x, "écris-" + p))
    .replace(/\b(?:envoi|envoye|envoit)-(moi|nous|lui)\b/giu, (x, p) => garde(x, "envoie-" + p)).replace(/\b(?:rapelle|rapel|rappel|rappele)-(moi|nous)\b/giu, (x, p) => garde(x, "rappelle-" + p))
    .replace(/^(?:mais|mai|met|mé|mait)-(moi)\b/iu, (x, p) => garde(x, "mets-" + p));
  const mots = t.split(/(\s+)/);
  let premier = true;
  for (let i = 0; i < mots.length; i++) {
    const w = mots[i]; if (!w.trim()) continue;
    const m = w.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}]+)([^\p{L}\p{N}]*)$/u);
    if (m) {
      const bas = m[2].toLowerCase(), rempl = MOTS[bas];
      if (rempl && rempl !== bas && !(sauf && sauf.has(bas))) {
        const suite = mots.slice(i + 1).join("").trim().toLowerCase(), cond = AVANT[bas];
        const ok = (!DEBUT.has(bas) || premier) && (!cond || cond.test(suite.replace(/^-/, "")));
        if (ok) { const r = m[2][0] === m[2][0].toUpperCase() && m[2][0] !== m[2][0].toLowerCase() ? rempl[0].toUpperCase() + rempl.slice(1) : rempl; mots[i] = m[1] + r + m[3]; }
      }
    }
    premier = false;
  }
  t = mots.join("");
  // « combien de mètres dans 3 kilomètres » → « 3 kilomètres en mètres » (tournure comprise par les conversions)
  { const c = t.match(/^\s*combien (?:de |d'|d’)(\p{L}+) (?:dans|en|font|fait|ça fait|ca fait|pour|y a-t-il dans|il y a dans) (\d+(?:[.,]\d+)?) ?(\p{L}+)\s*\??\s*$/iu);
    if (c && !/^(jours?|heures?|minutes?|secondes?|semaines?|mois|ans?|fois)$/i.test(c[1])) t = c[2] + " " + c[3] + " en " + c[1]; }
  t = t.replace(/(\d)\s*%/g, "$1 %").replace(/\s+%/g, " %").replace(/(\d) % (?=de\b)/g, "$1 % ");
  return t;
}
