// comparaison.js — Comparaison de plusieurs IA sur une même question et vote de la meilleure.
import * as JN from "./journal.js";
import { ic } from "./icones.js";
import { render, say } from "./affichage-messages.js";
import { esc, toast } from "./etat.js";
import { nx } from "./moteur-ia.js";
import { md } from "./rendu-markdown.js";
import { save } from "./sauvegarde-conversations.js";
import { genreTache, vivant, wait } from "./taches.js";
import { nomCourt } from "./transparence.js";

export async function faireComparaison(c, q, tok, aveugle, dec = null) {
  const dire = (o) => {
    if (vivant(tok)) say(c, o);
  };
  JN.log("comparaison", { aveugle });
  genreTache(tok, aveugle ? "battle" : "comparaison"); // 3.9.3 : coûte autant de messages que d'IA interrogées (réglable dans /admin)
  wait(aveugle ? "Deux IA anonymes répondent…" : "Les IA répondent en même temps…", tok);
  let res;
  try {
    if (!dec) {
      try {
        dec = await Promise.race([nx.decider(q, {}), new Promise((r) => setTimeout(() => r(null), 4000))]);
      } catch {
        dec = null;
      }
    }
    res = await nx.comparerIA(q, { n: aveugle ? 2 : 3, decision: dec || undefined });
  } catch (e) {
    dire({
      p: "local",
      err: 1,
      c:
        e && e.kind === "pas_assez"
          ? e.message
          : "Je n'ai pas pu lancer la comparaison pour le moment. Réessaie dans un instant.",
    });
    return;
  }
  if (!vivant(tok)) return;
  let reps = res.reps.map((r) => ({
    id: r.id,
    c: r.texte,
    ms: r.ms,
    ...(r.erreur ? { err: r.erreur } : {}),
  }));
  if (aveugle)
    for (let i = reps.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [reps[i], reps[j]] = [reps[j], reps[i]];
    }
  const ok = reps.filter((r) => !r.err);
  if (!ok.length) {
    dire({
      p: "local",
      err: 1,
      c: "Aucune des IA n'a pu répondre pour le moment. Réessaie dans un instant.",
    });
    return;
  }
  JN.log("comparaison_ok", { ids: reps.map((r) => r.id), erreurs: reps.filter((r) => r.err).length });
  dire({ p: "onnaia", c: ok[0].c, cmp: { aveugle, f: res.fonctionnalite, reps, gagnant: null } });
}

// Vote dans une comparaison : la gagnante gagne un point pour ce type de demande, les autres perdent un demi-point.
export function voteComparaison(c, m, k) {
  const x = m.cmp;
  if (!x || x.gagnant != null || !x.reps[k] || x.reps[k].err) return;
  x.gagnant = k;
  const A = nx.annuaire;
  x.reps.forEach((r, j) => {
    if (r.err) return;
    if (j === k) A.noterAvis(r.id, x.f, 1, 0);
    else A.noterAvis(r.id, x.f, 0, 0.5);
  });
  m.c = x.reps[k].c;
  {
    const e = nx.echanges && nx.echanges[nx.echanges.length - 1];
    if (e) e.a = String(m.c).slice(0, 6000);
  }
  JN.log("comparaison_vote", {
    aveugle: x.aveugle,
    gagnant: x.reps[k].id,
    autres: x.reps.filter((r, j) => j !== k).map((r) => r.id),
  });
  save();
  render();
  if (x.aveugle)
    toast("🏆 Tu as préféré " + nomCourt(x.reps[k].id) + ". Onnaïa s'en souviendra pour choisir ses IA.");
  else toast("Merci ! Onnaïa s'en souviendra pour choisir ses IA.");
}

export function htmlComparaison(m, i) {
  const x = m.cmp,
    fini = x.gagnant != null;
  return (
    '<div class="cmp">' +
    x.reps
      .map(
        (r, k) =>
          '<div class="cmp-carte' +
          (x.gagnant === k ? " gagne" : "") +
          '"><div class="cmp-tete">' +
          (x.aveugle && !fini ? "IA " + "ABCD"[k] : esc(nomCourt(r.id))) +
          (r.ms && !r.err ? " · " + (r.ms / 1000).toFixed(1).replace(".", ",") + " s" : "") +
          '</div><div class="cmp-corps">' +
          (r.err ? '<p class="cmp-err">' + esc(r.err) + "</p>" : md(r.c)) +
          "</div>" +
          (!fini && !r.err
            ? '<button type="button" class="b2 act pri" data-a="cmpvote" data-i="' +
              i +
              '" data-k="' +
              k +
              '">' +
              ic("ok", 15) +
              " La meilleure</button>"
            : x.gagnant === k
              ? '<div class="cmp-gagne">🏆 Ton choix</div>'
              : "") +
          "</div>",
      )
      .join("") +
    "</div>" +
    (!fini
      ? '<p class="cmp-note">' +
        (x.aveugle
          ? "Lis les deux réponses sans savoir qui les a écrites, puis choisis : les noms apparaîtront après ton vote."
          : "Choisis la meilleure : ton vote aide Onnaïa à mieux choisir ses IA.") +
        "</p>"
      : "")
  );
}
