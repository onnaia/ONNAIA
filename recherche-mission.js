// recherche-mission.js — Recherche approfondie et missions complètes (plan, budget, conseils),
// demandes d'image, contexte de suite de conversation.
import * as JN from "./journal.js";
import { WORKER_URL } from "./config.js";
import { compresser } from "./compression.js";
import { fluxRecevoir, say } from "./affichage-messages.js";
import { audCompte } from "./audience.js";
import { st } from "./etat.js";
import { nm } from "./memoire.js";
import { LASTVIA, cfCaps, cfV, definirLASTVIA, nx, syncRate } from "./moteur-ia.js";
import { notifier } from "./notifications.js";
import { genreTache, vivant, wait } from "./taches.js";

// Recherche approfondie : plusieurs recherches complémentaires, lecture des meilleures pages, puis un rapport structuré et sourcé.
// Demande de CRÉATION d'image (verbe de création) / question SUR une image (voir, décrire…)
export const CREER_IMG =
  /\b(dessine[rz]?|g[ée]n[èe]re[rz]?|cr[ée]e[rz]?|fabrique[rz]?|imagine[rz]?|produi[st]|r[ée]alise[rz]?|illustre[rz]?)\b|^\s*\/image\b|\b(fais|fait|faire)(?:[- ]moi)?\s+(?:une?|des|un autre|une autre)\s+(?:image|photo|dessin|illustration|logo|affiche|portrait|visuel)/i;

export const VOIR_IMG =
  /\b(tu vois|vois[- ]tu|que vois|ce que tu vois|qu.?est.?ce que tu vois|d[ée]cri[st]|d[ée]crire|que repr[ée]sente|qu.?y a.?t.?il|analyse|regarde|qui est|c.?est quoi)\b[^.?!]{0,60}\b(photo|image|illustration|dessin|cr[ée]ation|visuel|tableau|capture)\b|\b(sur|dans|de)\s+(cette|la|l.|ton|ta)\s*(photo|image|illustration|dessin|cr[ée]ation|capture)\b|^\s*(qu.?est.?ce que tu vois|tu vois quoi|d[ée]cris(?:[- ]la)?|que vois[- ]tu)\b/i;

export function derniereImage(c) {
  const l = ((c && c.m) || []).slice(0, -1).slice(-8);
  for (let i = l.length - 1; i >= 0; i--) {
    const m = l[i];
    if (m.r === "ai" && m.img && !m.err)
      return {
        src: m.img,
        nom: m.prompt ? "image « " + String(m.prompt).slice(0, 40) + " »" : "image de la conversation",
      };
    if (m.r === "user" && m.file && m.file.kind === "image" && (m.file.full || m.file.thumb))
      return { src: m.file.full || m.file.thumb, nom: m.file.name || "photo" };
  }
  return null;
}

// Fin de la conversation (avant le message en cours), pour comprendre une question de suite : « et en 2025 ? »
export function contexteSujet(c) {
  const l = ((c && c.m) || [])
    .slice(0, -1)
    .filter((m) => !m.err && typeof m.c === "string" && m.c.trim())
    .slice(-4);
  return l
    .map(
      (m) =>
        (m.r === "user" ? "Utilisateur : " : "Onnaïa : ") +
        m.c.replace(/\s+/g, " ").slice(0, m.r === "user" ? 300 : 350),
    )
    .join("\n");
}

export async function rechercheApprofondie(c, q, tok, T, mission = false) {
  const dire = (o) => {
    if (vivant(tok)) say(c, o);
  };
  JN.log(mission ? "mission" : "recherche_approfondie", {});
  genreTache(tok, mission ? "mission" : "recherche"); // 3.9.3 : comptée une fois pour toute la recherche, au coût réglé dans /admin
  const E = (k, t) => wait(mission ? "Mission · étape " + k + "/3 : " + t : t);
  if (mission && (!T || !navigator.onLine)) {
    E(3, "je rédige ton dossier…");
    return missionFinale(c, q, tok, "", [], 0);
  }
  E(1, mission ? "je prépare les recherches…" : "🔎 Recherche approfondie : je prépare les recherches…");
  // recherches inventées hors sujet (journal : « relativité générale » pour « Rien ») : écartées si elles n'ont aucun mot de la demande
  const cles = nm(q)
    .split(" ")
    .filter(
      (w) =>
        w.length >= 4 &&
        !/^(quel|quelle|quels|comment|pourquoi|faire|fais|peux|moi|dans|avec|pour|sont|est|cette|recherche)$/.test(
          w,
        ),
    );
  // Question de suite : la question est d'abord rendue complète grâce à la conversation (sujet repris, ou nouveau sujet gardé tel quel)
  const ctxS = contexteSujet(c),
    sr = await nx.sousRequetes(q, mission ? 3 : 4, ctxS);
  if (!vivant(tok)) return;
  const n0 = mission ? 3 : 4,
    avecQ = !!ctxS && sr.length > n0 && sr[0].split(" ").length >= 4,
    q2 = avecQ ? sr[0] : q,
    subs = avecQ ? sr.slice(1) : sr;
  /* la question réécrite n'est prise que si l'IA a bien suivi le format */ if (q2 !== q)
    JN.log("recherche_question", { complete: q2 });
  const cles2 =
    q2 !== q
      ? nm(q2)
          .split(" ")
          .filter((w) => w.length >= 4)
      : cles;
  const qs = [
    q2,
    ...subs.filter(
      (x) =>
        nm(x) !== nm(q2) &&
        (!cles2.length ||
          nm(q2).split(" ").length > 3 ||
          cles2.some((k) => nm(x).includes(k.slice(0, Math.max(4, k.length - 2))))),
    ),
  ].slice(0, mission ? 4 : 5);
  const webOk = !!cfCaps.web;
  E(1, qs.length + " recherches sur Internet…");
  if (webOk) audCompte("web");
  const res = await Promise.all(
    qs.map((x) =>
      T.searchWeb(x, { timeout: 9000, workerUrl: WORKER_URL, workerWebOk: webOk }).catch(() => null),
    ),
  );
  if (!vivant(tok)) return;
  const src = [],
    extrait = new Map();
  const ajoute = (t, u, x) => {
    if (!/^https?:/i.test(u || "")) return;
    if (!extrait.has(u)) {
      src.push({ t: t || u, u });
      extrait.set(u, "");
    }
    if (x && extrait.get(u).length < 1200) extrait.set(u, (extrait.get(u) + " " + x).trim());
  };
  for (const r of res) {
    if (!r) continue;
    if (r.wiki) ajoute("Wikipédia — " + r.wiki.title, r.wiki.url, r.wiki.text);
    for (const w of r.web || []) ajoute(w.titre, w.url, w.extrait);
    if (r.ddg && r.ddg.url) ajoute(r.ddg.source || "DuckDuckGo", r.ddg.url, r.ddg.text);
  }
  if (!src.length) {
    if (mission) {
      E(3, "je rédige ton dossier…");
      return missionFinale(c, q, tok, "", [], qs.length);
    }
    dire({
      p: "local",
      err: 1,
      c: "Je n'ai rien trouvé d'exploitable sur Internet pour cette recherche. Essaie de reformuler ou de préciser le sujet.",
    });
    return;
  }
  const S10 = src.slice(0, 10);
  if (cfV >= 3) {
    const cible = S10.filter((s) => !/duckduckgo\.com/i.test(s.u)).slice(0, mission ? 3 : 5);
    E(
      2,
      (mission ? "je lis " : "📖 Lecture de ") + cible.length + " page" + (cible.length > 1 ? "s" : "") + "…",
    );
    const pages = await Promise.all(cible.map((s) => T.readPage(WORKER_URL, s.u, 10000).catch(() => null)));
    if (!vivant(tok)) return;
    pages.forEach((p, n) => {
      if (p && !p.erreur && p.texte)
        extrait.set(
          cible[n].u,
          compresser({ name: "page.html", text: p.texte, question: q, budget: 1500 }).text,
        );
    });
  }
  const ctx =
    "Sources trouvées (recherche approfondie) — numérotées :\n" +
    S10.map(
      (s, n) =>
        "[" +
        (n + 1) +
        "] " +
        s.t +
        " (" +
        s.u +
        ")\n" +
        (extrait.get(s.u) || "(pas d'extrait)").slice(0, 1600),
    ).join("\n\n");
  if (mission) {
    E(3, "je rédige ton dossier…");
    return missionFinale(c, q, tok, ctx, S10, qs.length);
  }
  wait("✍️ Rédaction du rapport…");
  st.flux = "";
  definirLASTVIA(null);
  const r = await nx.recevoirAutonome({
    texte:
      q +
      (q2 !== q ? "\n(Question complète : " + q2 + ")" : "") +
      "\n\n(Recherche approfondie : rédige un rapport complet et structuré en Markdown : une synthèse de 3 lignes, puis des sections avec titres, les chiffres clés, les points de vue divergents s'il y en a, et une conclusion. Appuie chaque affirmation importante sur les sources en citant leur numéro entre crochets, comme [2]. N'invente rien : si les sources ne disent pas quelque chose, dis-le.)",
    contexteWeb: ctx,
    budgetWeb: 11000,
    enLigne: true,
    onToken: fluxRecevoir(tok),
    sansCache: true,
  });
  st.flux = "";
  syncRate();
  if (!vivant(tok)) return;
  const err = !!r.bloque || !!r.panne;
  JN.log("resultat_corps", { chemin: r.chemin, recherche: true, sources: S10.length, texte: r.texte });
  dire({
    p: "onnaia",
    c: r.texte,
    err: err ? 1 : 0,
    ...(err ? {} : { recherche: 1, src: S10, ia: LASTVIA || undefined, nreq: qs.length }),
  });
}

// Fin d'une mission : un dossier complet et directement utilisable (plan, budget, cases à cocher, conseils)
async function missionFinale(c, q, tok, ctx, S10, nreq) {
  const dire = (o) => {
    if (vivant(tok)) say(c, o);
  };
  st.flux = "";
  definirLASTVIA(null);
  const consigne =
    "\n\n(Mission : réalise entièrement cette demande pour l'utilisateur et remets-lui un dossier complet et directement utilisable, en Markdown : 1) un résumé en 2 lignes ; 2) le plan d'action étape par étape (ou jour par jour), avec horaires si utile ; 3) un budget estimé dans un tableau si c'est pertinent ; 4) une liste de choses à faire ou à prévoir sous forme de cases à cocher « - [ ] … » ; 5) des conseils pratiques. " +
    (ctx
      ? "Appuie-toi sur les sources numérotées pour les informations factuelles (prix, horaires, lieux) en citant leur numéro comme [2], et signale ce qui doit être vérifié."
      : "Signale ce qui doit être vérifié (prix, horaires, disponibilités).") +
    " Pose au plus une question à la fin si une information importante manque.)";
  const r = await nx.recevoirAutonome({
    texte: q + consigne,
    contexteWeb: ctx,
    budgetWeb: ctx ? 9000 : 0,
    enLigne: navigator.onLine,
    onToken: fluxRecevoir(tok),
    sansCache: true,
  });
  st.flux = "";
  syncRate();
  if (!vivant(tok)) return;
  const err = !!r.bloque || !!r.panne;
  JN.log("resultat_corps", { chemin: r.chemin, mission: true, sources: S10.length, texte: r.texte });
  dire({
    p: "onnaia",
    c: r.texte,
    err: err ? 1 : 0,
    ...(err ? {} : { mission: 1, ...(S10.length ? { src: S10 } : {}), ia: LASTVIA || undefined, nreq }),
  });
  if (!err) notifier("Ta mission est prête", q.slice(0, 90));
}

export const estMission = (t) => {
  const n = nm(t);
  return (
    n.length < 400 &&
    /^(?:peux[- ]tu |pourrais[- ]tu )?(?:organise|planifie|prepare|monte|concocte|programme|elabore)(?:[- ]moi| nous)? (?:un|une|mon|ma|mes|le|la|les|notre|nos|des)\b/.test(
      n,
    ) &&
    /\b(voyage|week[- ]?end|sejour|vacances|fete|anniversaire|soiree|mariage|demenagement|diner|repas|menu|semaine|programme|planning|projet|evenement|sortie|visite|road ?trip|itineraire|journee|rentree|budget|entrainement|revisions?|examen|potluck|bapteme|pique[- ]nique|apero)\b/.test(
      n,
    ) &&
    !/\b(mail|sms|texto|agenda|calendrier)\b/.test(n)
  );
};
