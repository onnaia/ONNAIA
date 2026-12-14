// transparence.js — Transparence : comment une réponse a été faite, noms d'IA, citations, trace du
// routage, « Comment ça marche ».
import { FR } from "./consentement.js";
import { esc, st } from "./etat.js";
import * as AG from "./agents.js";
import { dureeLisible } from "./reunion.js";
import { slugp } from "./reglages.js";

// ---------- Transparence : comment une réponse a été faite, et comment Onnaïa fonctionne ----------
const FOURN = {
  groq: "Groq",
  cf: "Cloudflare",
  openrouter: "OpenRouter",
  or: "OpenRouter",
  puter: "Puter (ton compte)",
  perso: "ta propre IA",
};

export function nomIA(id) {
  let s = String(id || "");
  const pp =
    s.startsWith("perso-") &&
    (st.perso || []).find((p) => p && p.nom && s.startsWith("perso-" + slugp(p.nom) + "-"));
  if (pp) {
    let mo = s
      .slice(("perso-" + slugp(pp.nom)).length + 1)
      .replace(/^(google|nvidia|openai|meta|mistralai|qwen|cohere)-/, "");
    return { modele: mo, editeur: "", fournisseur: "ta clé " + pp.nom };
  }
  const k = Object.keys(FOURN).find((x) => s.startsWith(x + "-"));
  if (!k) return null;
  let mo = s.slice(k.length + 1).replace(/-instruct.*$|-it$|-fp8.*$|-fast$/, "");
  const ed = {
    openai: "OpenAI",
    google: "Google",
    meta: "Meta",
    mistralai: "Mistral AI",
    qwen: "Alibaba",
    ibm: "IBM",
    "zai-org": "Zhipu",
    anthropic: "Anthropic",
    deepseek: "DeepSeek",
    nvidia: "NVIDIA",
    moonshotai: "Moonshot",
    liquid: "Liquid AI",
  };
  const e = Object.keys(ed).find((x) => mo.startsWith(x + "-"));
  if (e) mo = mo.slice(e.length + 1);
  return { modele: mo, editeur: e ? ed[e] : "", fournisseur: FOURN[k] };
}

// Citations [1], [2] dans une réponse sourcée : chaque numéro devient un lien vers sa source (jamais dans le code ni dans un lien)
export function citer(html, src) {
  if (!src || !src.length || !/\[\d/.test(html)) return html;
  const ok = src.map((x) => (x && /^https?:/i.test(x.u) ? x : null));
  return html
    .split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<a\b[\s\S]*?<\/a>)/i)
    .map((p, k) =>
      k % 2
        ? p
        : p.replace(/\[(\d{1,2})\]/g, (x, n) => {
            const s = ok[+n - 1];
            return s
              ? '<a class="cite" href="' +
                  esc(s.u) +
                  '" target="_blank" rel="noopener" title="' +
                  esc(s.t) +
                  '">' +
                  n +
                  "</a>"
              : x;
          }),
    )
    .join("");
}

export const nomCourt = (id) => {
  const n = nomIA(id);
  return n ? n.modele + " (" + n.fournisseur + ")" : String(id || "");
};

const RAISON_ECHEC = {
  quota: "limite atteinte",
  timeout: "trop lente",
  empty: "réponse vide",
  auth: "clé refusée",
  network: "injoignable",
  truncated: "réponse coupée",
  trop_long: "demande trop longue",
};

// Trace du routage : quelle IA a répondu, en combien de temps, et ce qui est arrivé aux autres (mode Expert + fiche d'info)
export function texteTrace(t, court) {
  if (!t || !t.essais) return "";
  const ok = t.essais.find((e) => e.issue === "réponse"),
    autres = t.essais.filter((e) => e !== ok);
  const av = autres
    .map(
      (e) =>
        nomCourt(e.id) +
        " : " +
        (e.issue === "échec" ? RAISON_ECHEC[e.kind] || "échec" : "arrêtée, l'autre a répondu avant"),
    )
    .concat((t.saute || []).slice(0, 3).map((x) => nomCourt(x.id) + " : " + x.pourquoi));
  if (court)
    return (
      (ok
        ? nomCourt(ok.id) + (ok.ms ? " · " + (ok.ms / 1000).toFixed(1).replace(".", ",") + " s" : "")
        : "") +
      (t.niveau ? " · niveau " + t.niveau + "/5" + (t.raison ? " (" + t.raison + ")" : "") : "") +
      (autres.length
        ? " · " +
          autres.length +
          " autre" +
          (autres.length > 1 ? "s" : "") +
          " essayée" +
          (autres.length > 1 ? "s" : "")
        : "")
    );
  return (
    "Niveau de qualité visé : <b>" +
    (t.niveau || "?") +
    "/5</b>" +
    (t.raison ? " (" + esc(t.raison) + ")" : "") +
    "." +
    (ok
      ? " Choisie : <b>" +
        esc(nomCourt(ok.id)) +
        "</b>" +
        (ok.premier ? ", premiers mots en " + (ok.premier / 1000).toFixed(1).replace(".", ",") + " s" : "") +
        "."
      : "") +
    (av.length ? "<br>Autres IA : " + av.map(esc).join(" ; ") + "." : "")
  );
}

export function infoReponse(m) {
  const l = [];
  if (m.imgIA) {
    const q = m.imgIA,
      nm2 = String(q.modele || "").replace(/^@cf\//, ""),
      joli = /flux-1-schnell/.test(nm2)
        ? "FLUX.1 schnell (Black Forest Labs)"
        : /flux-2-klein/.test(nm2)
          ? "FLUX.2 klein (Black Forest Labs)"
          : /stable-diffusion/.test(nm2)
            ? "Stable Diffusion 1.5 (retouche d'image)"
            : nm2;
    l.push([
      q.retouche ? "Qui a retouché l'image" : "Qui a créé l'image",
      (joli
        ? "Le modèle <b>" + esc(joli) + "</b>, via " + esc(q.fournisseur) + "."
        : "Le générateur d'images de " + esc(q.fournisseur) + " (ton compte).") +
        " Une IA crée l'image : Onnaïa ne peut pas le faire sur ton appareil.",
    ]);
    if (q.traduit)
      l.push([
        "Méthode",
        "Ta demande a d'abord été traduite en anglais par une IA rapide (les générateurs d'images la comprennent mieux).",
      ]);
    if (m.ms) l.push(["Temps", (m.ms / 1000).toFixed(1).replace(".", ",") + " s"]);
    FR.hidden = false;
    FR.innerHTML =
      '<div class="frb"><h2>Comment cette image a été faite</h2><dl class="info-rep">' +
      l.map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("") +
      '</dl><button class="b2" data-a="frclose">Fermer</button></div>';
    return;
  }
  if (m.mediaIA) {
    const q = m.mediaIA,
      quoi =
        q.sorte === "monter"
          ? "Qui a monté le film"
          : q.sorte === "son"
            ? "Qui a ajouté le son"
            : m.media === "audio"
              ? "Qui a créé la musique"
              : "Qui a créé la vidéo";
    l.push([
      quoi,
      q.sorte === "monter"
        ? "Tes vidéos ont été assemblées sur le serveur d'Onnaïa (montage, sans IA)."
        : q.via === "Onnaïa"
          ? "Le modèle <b>" + esc(q.modele) + "</b>, exécuté sur le serveur d'Onnaïa (pas sur ton appareil)."
          : "Le modèle <b>" + esc(q.modele) + "</b>, via " + esc(q.via) + " (ta clé).",
    ]);
  } else if (m.p === "local")
    l.push([
      "Qui a répondu",
      "Onnaïa elle-même, directement sur ton appareil (calcul ou outil exact, sans IA, gratuit et instantané).",
    ]);
  else if (m.cache)
    l.push([
      "Qui a répondu",
      "Onnaïa avait déjà la réponse à cette question générale : elle est donnée aussitôt, sans redemander à une IA.",
    ]);
  else {
    const n = nomIA(m.ia || m.via);
    l.push([
      "Qui a répondu",
      n
        ? "Le modèle <b>" +
          esc(n.modele) +
          "</b>" +
          (n.editeur ? " (" + esc(n.editeur) + ")" : "") +
          ", via " +
          esc(n.fournisseur) +
          ". Onnaïa choisit à chaque fois l'IA la plus adaptée parmi plusieurs."
        : "Une IA choisie par Onnaïa parmi plusieurs, selon ta demande.",
    ]);
  }
  if (m.reflexion)
    l.push([
      "Méthode",
      "Réflexion approfondie : deux IA de fournisseurs différents ont rédigé chacune une réponse, puis une troisième en a fait la meilleure synthèse.",
    ]);
  if (m.recherche)
    l.push([
      "Méthode",
      "Recherche approfondie : " +
        (m.nreq || "plusieurs") +
        " recherches sur Internet, lecture des meilleures pages, puis un rapport où chaque information renvoie à sa source.",
    ]);
  if (m.agents && m.agents.length)
    l.push([
      "Méthode",
      "Agents à plusieurs : un chef d'équipe a réparti le travail, " +
        m.agents.length +
        " agents ont travaillé en même temps, puis un rédacteur a assemblé et relu.<br>" +
        m.agents
          .map(
            (a) =>
              "<b>" +
              esc((AG.ROLES[a.r] || AG.ROLES.expert).nom) +
              "</b>" +
              (a.web ? " (avec Internet)" : "") +
              " : " +
              esc(a.t) +
              (a.ok ? "" : " <i>— n'a pas pu finir</i>"),
          )
          .join("<br>"),
    ]);
  if (m.reunion)
    l.push([
      "Méthode",
      "Compte rendu rédigé à partir de la transcription automatique de la réunion (" +
        esc(dureeLisible(m.reunion.duree)) +
        ", " +
        m.reunion.mots +
        " mots). La transcription complète est dans Mes créations.",
    ]);
  if (m.src && m.src.length)
    l.push([
      "Sources",
      m.src.length +
        " source" +
        (m.src.length > 1 ? "s" : "") +
        " consultée" +
        (m.src.length > 1 ? "s" : "") +
        ", listée" +
        (m.src.length > 1 ? "s" : "") +
        " sous la réponse.",
    ]);
  else if (m.p !== "local" && !m.cache)
    l.push(["Sources", "Connaissances de l'IA, sans recherche sur Internet pour cette réponse."]);
  if (m.equipe)
    l.push([
      "Métier et outil",
      (m.equipe.u ? "Ton assistant <b>" : "Le métier <b>") +
        esc(m.equipe.m) +
        "</b>" +
        (m.equipe.u ? "" : ", choisi automatiquement,") +
        " avec l'outil <b>" +
        esc(m.equipe.s) +
        "</b> (une méthode précise pour ce type de demande). Tu peux composer ton équipe dans Réglages → Mon équipe.",
    ]);
  if (m.trace) l.push(["Comment Onnaïa a choisi", texteTrace(m.trace)]);
  if (m.ms)
    l.push([
      "Temps de réponse",
      m.ms < 100 ? "moins de 0,1 s" : (m.ms / 1000).toFixed(1).replace(".", ",") + " s",
    ]);
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Comment cette réponse a été faite</h2><dl class="info-rep">' +
    l.map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>").join("") +
    '</dl><p class="note">Une IA peut se tromper : vérifie les informations importantes. Ta conversation reste sur ton appareil.</p><button class="b2" data-a="frclose">Fermer</button></div>';
}

export function commentCaMarche() {
  FR.hidden = false;
  FR.innerHTML =
    '<div class="frb"><h2>Comment Onnaïa fonctionne</h2>' +
    "<h3>1. Elle choisit la meilleure IA pour chaque demande</h3><p>Onnaïa est un routeur : elle connaît plusieurs intelligences artificielles reconnues (de Google, OpenAI, Meta, Mistral, NVIDIA…) et, à chaque message, elle choisit la plus adaptée : la <b>qualité d'abord</b> (une IA forte en code pour du code, une IA qui raisonne pour un problème), puis la <b>rapidité</b>. Si elle tarde, une deuxième démarre en parallèle ; si elle tombe en panne, une autre prend le relais, sans que tu aies à faire quoi que ce soit.</p>" +
    "<h3>2. Elle donne aux IA des données exactes</h3><p>Pour la météo, les taux de change, les calculs, les dates ou l'heure, Onnaïa obtient elle-même la valeur exacte et la confie à l'IA, qui rédige la réponse sans rien inventer. Tes 👍 et 👎 lui apprennent aussi quelles IA te répondent le mieux, pour chaque type de demande.</p>" +
    "<h3>Mode Local</h3><p>Sans connexion (ou si tu l'actives dans le menu + → Mode Local), Onnaïa répond seule, sur ton appareil : calculs, conversions, dates, heure, minuteurs, mot de passe.</p>" +
    "<h3>3. Elle vérifie sur Internet quand il le faut</h3><p>Pour l'actualité, les prix, les résultats ou les personnes, Onnaïa cherche sur Internet et cite ses sources. Pour un vrai dossier, la recherche approfondie croise plusieurs sources.</p>" +
    "<h3>4. Ton historique reste chez toi</h3><p>Tes conversations, tes projets, tes documents et ta mémoire sont enregistrés <b>uniquement sur ton appareil</b> : l'éditeur d’Onnaïa n'en garde aucune copie. Pour répondre, ta question (et ce que tu joins) est envoyée au service d'IA choisi. Onnaïa est réglée pour que ses fournisseurs d'IA n'utilisent pas tes questions pour entraîner leurs modèles (sauf avec Puter, qui dépend de ton propre compte). <b>N'y mets quand même jamais d'informations personnelles ou sensibles.</b></p>" +
    "<h3>5. Elle peut se tromper</h3><p>Comme toute IA. Pour les sujets importants (santé, argent, droit), vérifie auprès d'une source fiable ou d'un professionnel. Sous chaque réponse, « ⋯ » → « Comment cette réponse a été faite » te dit quelle IA a répondu et avec quelles sources.</p>" +
    '<button class="b2" data-a="frclose">Fermer</button></div>';
}
