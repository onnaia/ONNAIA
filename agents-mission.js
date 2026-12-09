// agents-mission.js — Agents à plusieurs (3.8.0) : déroulé dans la conversation.
// 1) Le chef d'équipe répartit la demande (2 à 4 agents). 2) Les agents travaillent en même temps, le Chercheur
// avec Internet si besoin ; l'avancement de chacun est affiché. 3) Le rédacteur assemble et relit, réponse en direct.
// Un agent qui échoue n'arrête pas l'équipe : le rédacteur fait avec les autres (et le dit si une partie manque).
import * as JN from "./journal.js";
import * as AG from "./agents.js";
import { WORKER_URL } from "./config.js";
import { compresser } from "./compression.js";
import { fluxRecevoir, say } from "./affichage-messages.js";
import { st } from "./etat.js";
import { LASTVIA, cfCaps, definirLASTVIA, nx, syncRate } from "./moteur-ia.js";
import { contexteSujet } from "./recherche-mission.js";
import { notifier } from "./notifications.js";
import { genreTache, vivant, wait } from "./taches.js";

const ok = (r) => r && !r.bloque && !r.panne && String(r.texte || "").trim();

export async function travailEquipe(c, demande, tok, T) {
  const dire = (o) => vivant(tok) && say(c, o);
  JN.log("agents", { debut: true });
  genreTache(tok, "mission"); // 3.9.3 : toute l'équipe compte comme une seule demande, au coût réglé dans /admin
  wait("Équipe : le chef d'équipe répartit le travail…");
  // 1) Plan
  let plan;
  try {
    const r = await nx.recevoirAutonome({ texte: AG.consignePlan(demande, contexteSujet(c)), enLigne: navigator.onLine, sansCache: true });
    plan = AG.lirePlan(ok(r) ? r.texte : "", demande);
  } catch {
    plan = AG.planParDefaut(demande);
  }
  if (!vivant(tok)) return;
  const webOk = !!(T && cfCaps.web && navigator.onLine);
  for (const a of plan) a.web = a.web && webOk;
  JN.log("agents_plan", { agents: plan.map((a) => a.role + (a.web ? "+web" : "")) });

  // 2) Agents en même temps, avancement visible
  const etats = plan.map(() => "en cours");
  const montrer = () =>
    wait("Équipe : " + plan.map((a, i) => (AG.ROLES[a.role] || AG.ROLES.expert).nom + " " + etats[i]).join(" · "));
  montrer();
  const sources = [];
  const travail = async (a, i) => {
    let ctx = "";
    if (a.web) {
      try {
        const w = await T.searchWeb(a.tache, { timeout: 9000, workerUrl: WORKER_URL, workerWebOk: true });
        const l = [];
        if (w && w.wiki) l.push({ t: "Wikipédia — " + w.wiki.title, u: w.wiki.url, x: w.wiki.text });
        for (const x of (w && w.web) || []) l.push({ t: x.titre, u: x.url, x: x.extrait });
        for (const s of l.filter((s) => /^https?:/i.test(s.u || "")).slice(0, 5)) {
          sources.push({ t: s.t || s.u, u: s.u });
          ctx +=
            "[" + sources.length + "] " + (s.t || s.u) + " (" + s.u + ")\n" +
            compresser({ name: "page.txt", text: String(s.x || ""), question: a.tache, budget: 700 }).text + "\n\n";
        }
      } catch {}
    }
    try {
      const r = await nx.recevoirAutonome({ texte: AG.consigneAgent(a, demande, ctx), enLigne: navigator.onLine, sansCache: true });
      etats[i] = ok(r) ? "fini" : "indisponible";
      return { role: a.role, ok: !!ok(r), texte: ok(r) ? r.texte : "" };
    } catch {
      etats[i] = "indisponible";
      return { role: a.role, ok: false, texte: "" };
    } finally {
      if (vivant(tok)) montrer();
    }
  };
  const resultats = await Promise.all(plan.map(travail));
  if (!vivant(tok)) return;
  if (!resultats.some((r) => r.ok)) {
    JN.log("agents_echec", {});
    dire({ p: "local", err: 1, c: "L'équipe n'a pas pu travailler : les IA sont indisponibles pour le moment. Réessaie dans un instant." });
    return;
  }

  // 3) Rédaction finale, en direct
  wait("Équipe : le rédacteur assemble et relit…");
  st.flux = "";
  definirLASTVIA(null);
  const r = await nx.recevoirAutonome({
    texte: AG.consigneSynthese(demande, resultats),
    enLigne: navigator.onLine,
    onToken: fluxRecevoir(tok),
    sansCache: true,
  });
  st.flux = "";
  syncRate();
  if (!vivant(tok)) return;
  const err = !ok(r);
  JN.log("agents", { fin: true, ok: !err, agents: resultats.map((x) => x.role + (x.ok ? "" : ":echec")), sources: sources.length });
  dire({
    p: "onnaia",
    c: err ? "Le rédacteur de l'équipe est indisponible pour le moment. Réessaie dans un instant." : r.texte,
    err: err ? 1 : 0,
    ...(err
      ? {}
      : {
          agents: plan.map((a, i) => ({ r: a.role, t: a.tache, ok: resultats[i].ok, web: !!a.web })),
          ...(sources.length ? { src: sources } : {}),
          ia: LASTVIA || undefined,
          nreq: plan.length + 2,
        }),
  });
  if (!err) notifier("Ton équipe a terminé", demande.slice(0, 90));
}
