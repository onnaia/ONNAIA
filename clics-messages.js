// clics-messages.js — Clics dans la conversation (boutons sous les messages, historique, stockage)
// et regénération d'image.
import { ic } from "./icones.js";
import * as JN from "./journal.js";
import { ajouterAgenda, avisIA, basculerCoche, reask, reessayer } from "./actions-message.js";
import { openLb, partager, render } from "./affichage-messages.js";
import { gererAppli } from "./applis.js";
import { choisirAssistant, preremplir, updSb } from "./barre-ecriture.js";
import { executerBloc } from "./blocs-code.js";
import { needTools } from "./chargeur-outils.js";
import { voteComparaison } from "./comparaison.js";
import { cleCrea, noterAvisCrea } from "./creation-medias.js";
import { send } from "./envoi.js";
import { $, L, S, definirPf, g, pf, st, toast } from "./etat.js";
import { exporterConversation } from "./export-conversation.js";
import { actionFichier, exportMsg, showDl } from "./fichiers.js";
import { newChat, rhist } from "./historique.js";
import { genImage } from "./images.js";
import { basculerMenu, fermerMenus } from "./menus.js";
import { majModes } from "./modes.js";
import { nx } from "./moteur-ia.js";
import { copy, view } from "./navigation.js";
import { routines } from "./notifications.js";
import { ouvrirPanneau } from "./panneau-creations.js";
import { cardOk, cardPick, chip } from "./pieces-jointes.js";
import { rangerDansProjet } from "./projets.js";
import { puterConnexion } from "./puter.js";
import { LARGE, cur, cur0, idsImages, paires, rehydrater, save, supprimerFichiers } from "./sauvegarde-conversations.js";
import { ouvrirStudio } from "./studio-integration.js";
import { demarrerTache, finirTache } from "./taches.js";
import { infoReponse } from "./transparence.js";
import { ouvrirDocument } from "./vocal-document.js";
import { lire } from "./voix.js";

async function regenImage(q) {
  if (st.busy) return;
  const c = cur();
  const tok = demarrerTache(c, "Génération…");
  updSb();
  render();
  try {
    await genImage(c, q, tok);
  } finally {
    finirTache(tok);
    updSb();
    render();
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherClicsMessages() {
  $("#msgs").onclick = async (e) => {
    {
      const ch = e.target.closest("[data-choix]");
      if (ch) {
        if (!st.busy) send(ch.dataset.choix);
        return;
      }
      const pr = e.target.closest("[data-pre]");
      if (pr) {
        preremplir(pr.dataset.pre);
        return;
      }
    }
    const co = e.target.closest("[data-coche]");
    if (co) {
      const c = cur0(),
        m = c && c.m[+co.dataset.i];
      if (m) {
        m.c = basculerCoche(m.c, +co.dataset.coche);
        save();
        render();
      }
      return;
    }
    const rn = e.target.closest("[data-run]");
    if (rn) {
      const cd = rn.closest(".code");
      if (cd && !st.busy) executerBloc(cur0(), +cd.dataset.i, +cd.dataset.b);
      return;
    }
    const ip2 = e.target.closest('[data-a="interp"]');
    if (ip2) {
      if (st.busy) return;
      const cc = cur0(),
        m = cc && cc.m[+ip2.dataset.i],
        r = m && m.exe && m.exe[+ip2.dataset.b];
      if (!r) return;
      send(
        r.ok
          ? "Voici le résultat de l'exécution du code. Interprète-le clairement (chiffres clés, tendances, conclusion) :\n```\n" +
              (r.sortie || "(pas de sortie texte)").slice(0, 3000) +
              "\n```" +
              (r.imgs && r.imgs.length ? "\n(" + r.imgs.length + " graphique(s) produit(s).)" : "")
          : "Le code a échoué avec cette erreur. Corrige-le et redonne le code complet :\n```\n" +
              String(r.erreur).slice(0, 2000) +
              "\n```",
      );
      return;
    }
    const cpy = e.target.closest("[data-cpy]");
    if (cpy) {
      const cd = cpy.closest(".code"),
        code = cd && cd.querySelector("code");
      if (code) {
        const ok = await copy(code.innerText);
        cpy.innerHTML = ok ? ic("ok", 13) + "<span>Copié</span>" : "<span>Échec</span>";
        setTimeout(() => {
          cpy.innerHTML = ic("copier", 13) + "<span>Copier</span>";
        }, 1600);
      }
      return;
    }
    const lbi = e.target.closest("img[data-lb]");
    if (lbi) {
      openLb(lbi.dataset.lb);
      return;
    }
    const so = e.target.closest('[data-a="studio"]');
    if (so) {
      const cc = cur0(),
        m = cc && cc.m[+so.dataset.i];
      if (m) {
        const base = m.studio || {
          type: m.media === "video" ? "video" : m.media === "audio" ? "musique" : "image",
          prompt: m.prompt || "",
          R: {},
        };
        ouvrirStudio({
          ...base,
          media: {
            src: m.img || m.mediaSrc,
            mime: m.media === "video" ? "video/mp4" : m.media === "audio" ? "audio/mpeg" : "image/png",
            mediaId: m.imgId || m.mediaId,
          },
        });
      }
      return;
    }
    const pc = e.target.closest('[data-a="pcn"]');
    if (pc) {
      puterConnexion();
      return;
    }
    const am = e.target.closest('[data-a="asmenu"]');
    if (am) {
      choisirAssistant();
      return;
    }
    const sg = e.target.closest(".carte");
    if (sg) {
      if (sg.dataset.q) send(sg.dataset.q);
      else if (/Fichiers/.test(sg.textContent)) $("#attfile").click();
      else $("#mic").click();
      return;
    }
    const b = e.target.closest("button");
    if (!b) return;
    const a = b.dataset.a;
    if (a && /^ap/.test(a) && b.dataset.app) {
      gererAppli(a, b.dataset.app, b);
      return;
    }
    if (a === "plus") {
      basculerMenu(b);
      return;
    }
    fermerMenus();
    if (a === "cardok") {
      await cardOk();
      return;
    }
    if (a === "cardalt") {
      if (st.card) {
        st.card.open = !st.card.open;
        render();
      }
      return;
    }
    if (a === "cardpick") {
      cardPick(b.dataset.id);
      return;
    }
    if (a === "cardno") {
      st.card = null;
      render();
      return;
    }
    const c = cur0(),
      m = c && c.m[b.dataset.i];
    if (!m) return;
    if (a === "tts") lire(m.c);
    else if (a === "gd") {
      if (m.imgIA && !m.err)
        noterAvisCrea(
          cleCrea(m.imgIA.fournisseur, m.imgIA.modele),
          m.good ? 0 : 1,
          m.good ? 1 : m.bad ? -1 : 0,
        );
      avisIA(m, !m.good, false);
      if (!m.good && m.dcat && nx.routeurSens) {
        const u = c.m[+b.dataset.i - 1];
        if (u && u.r === "user" && !u.file) nx.routeurSens.apprendre(u.c, m.dcat);
      }
      m.good = !m.good;
      if (m.good) m.bad = false;
      L("feedback", {
        bon: m.good,
        via: m.via || m.p,
        qtxt: (c.m[b.dataset.i - 1] || {}).c?.slice(0, 200),
        atxt: m.c.slice(0, 300),
      });
      save();
      render();
    } else if (a === "re") {
      await reask(+b.dataset.i);
    } else if (a === "cp") toast((await copy(m.c)) ? "Copié" : "Copie impossible");
    else if (a === "sv") {
      const ex = (st.saved || []).find((s) => s.c === m.c && s.conv === c.id);
      if (ex) {
        toast("Déjà dans « Sauvegardés » (historique)");
        return;
      }
      st.saved = [
        ...(st.saved || []),
        { id: Date.now(), d: Date.now(), t: c.t || m.c.slice(0, 40), c: m.c, p: m.p, conv: c.id },
      ];
      S.s("saved", st.saved);
      toast("Sauvegardé : retrouve-le dans l'historique");
    } else if (a === "dl") showDl(+b.dataset.i);
    else if (a === "creation") {
      if (m.creation) ouvrirPanneau(m.creation);
    } else if (a === "fdl" || a === "fpart") actionFichier(a, c, +b.dataset.i, b.dataset.f || "");
    else if (a === "fcop") {
      const T = await needTools().catch(() => null);
      toast((await copy(T ? T.nettoyerPourFichier(m.c) : m.c)) ? "Contenu copié" : "Copie impossible");
    } else if (a === "doc") ouvrirDocument(m.c);
    else if (a === "ics") ajouterAgenda(m);
    else if (a === "routinego") {
      const r = routines().find((x) => x.id === m.routine);
      if (r && !st.busy) {
        view("chat");
        newChat();
        const c2 = cur();
        c2.t = "Routine · " + r.demande.slice(0, 40);
        save();
        send(r.demande);
      }
    } else if (a === "retry") {
      if (!st.busy) reessayer(c, +b.dataset.i);
    } else if (a === "info") infoReponse(m);
    else if (a === "imgsave") {
      const T = await needTools();
      toast("Enregistrement…");
      await T.saveRemoteImage(m.img, "onnaia-image.jpg");
    } else if (a === "imgnew") {
      if (m.prompt && !st.busy) await regenImage(m.prompt);
    } else if (a === "cmpvote") {
      voteComparaison(c, m, +b.dataset.k);
      return;
    } else if (a === "pascompris") {
      if (st.busy) return;
      const i = +b.dataset.i,
        u = c.m[i];
      if (!u || u.r !== "user") return;
      // Les mots « corrigés » à tort ne le seront plus jamais ; la demande est renvoyée telle qu'écrite.
      const mots = (x) =>
          String(x)
            .toLowerCase()
            .split(/[^\p{L}\p{N}]+/u)
            .filter(Boolean),
        avant = mots(u.c),
        apres = new Set(mots(u.compris || ""));
      const l = new Set(S.g("sanscorr", []));
      for (const w of avant) if (!apres.has(w)) l.add(w);
      S.s("sanscorr", [...l].slice(-300));
      JN.log("pas_compris", { mots: [...l].slice(-5) });
      supprimerFichiers(idsImages({ m: c.m.slice(i) }));
      const t = u.c;
      c.m.splice(i);
      nx.chargerConversation(paires(c));
      save();
      render();
      send(t);
      return;
    } else if (a === "edit") {
      if (st.busy) return;
      const i = +b.dataset.i,
        apres = c.m.length - i - 1;
      if (
        apres > 1 &&
        !confirm("Modifier ce message efface les " + apres + " messages qui suivent. Continuer ?")
      )
        return;
      supprimerFichiers(idsImages({ m: c.m.slice(i) }));
      c.m.splice(i);
      nx.chargerConversation(paires(c));
      save();
      render();
      const inp = $("#in");
      inp.value = m.c;
      inp.dispatchEvent(new Event("input"));
      inp.focus();
      try {
        inp.setSelectionRange(inp.value.length, inp.value.length);
      } catch {}
      JN.log("message_modifie", {});
    } else {
      if (m.imgIA && !m.err)
        noterAvisCrea(
          cleCrea(m.imgIA.fournisseur, m.imgIA.modele),
          m.bad ? 0 : -1,
          m.bad ? -1 : m.good ? 1 : 0,
        );
      avisIA(m, false, !m.bad);
      m.bad = !m.bad;
      if (m.bad) m.good = false;
      L("feedback", {
        bad: m.bad,
        p: m.p,
        via: m.via,
        qtxt: (c.m[b.dataset.i - 1] || {}).c?.slice(0, 200),
        atxt: m.c.slice(0, 300),
      });
      save();
      render();
    }
  };

  g("dlmenu").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (e.target.id === "dlmenu" || (b && !b.dataset.fmt)) {
      g("dlmenu").style.display = "none";
      return;
    }
    if (b && b.dataset.fmt) {
      g("dlmenu").style.display = "none";
      await exportMsg(b.dataset.fmt);
    }
  });

  $("#hl").onclick = (e) => {
    const pm = e.target.closest("[data-pjmove]");
    if (pm) {
      fermerMenus();
      rangerDansProjet(st.convs.find((x) => x.id == pm.dataset.pjmove));
      return;
    }
    const pl = e.target.closest('[data-a="plus"]');
    if (pl) {
      e.stopPropagation();
      basculerMenu(pl);
      return;
    }
    fermerMenus();
    if (LARGE.matches) setTimeout(rhist, 0);
    const pn = e.target.closest("[data-pin]");
    if (pn) {
      const c = st.convs.find((x) => x.id == pn.dataset.pin);
      if (c) {
        c.pin = !c.pin || undefined;
        save();
        rhist();
        toast(c.pin ? "📌 Conversation épinglée" : "Conversation désépinglée");
      }
      return;
    }
    const rn = e.target.closest("[data-ren]");
    if (rn) {
      const c = st.convs.find((x) => x.id == rn.dataset.ren);
      if (c) {
        const t = prompt("Nouveau nom de la conversation :", c.t || "");
        if (t !== null && t.trim()) {
          c.t = t.trim().slice(0, 80);
          save();
          rhist();
        }
      }
      return;
    }
    const sh = e.target.closest("[data-sh]");
    if (sh) {
      partager(st.convs.find((c) => c.id == sh.dataset.sh));
      return;
    }
    const ex = e.target.closest("[data-exp]");
    if (ex) {
      exporterConversation(st.convs.find((c) => c.id == ex.dataset.exp));
      return;
    }
    const d = e.target.closest("[data-del]");
    if (d) {
      if (!confirm("Supprimer cette conversation ? Elle sera effacée de cet appareil.")) return;
      const gone = st.convs.find((c) => c.id == d.dataset.del);
      if (gone) supprimerFichiers(idsImages(gone));
      st.convs = st.convs.filter((c) => c.id != d.dataset.del);
      if (st.cur == d.dataset.del) st.cur = null;
      save();
      rhist();
      return;
    }
    const o = e.target.closest("[data-o]");
    if (o) {
      definirPf(null);
      chip();
      st.cur = +o.dataset.o;
      {
        const c0 = cur0();
        if (c0 && c0.nonLu) {
          delete c0.nonLu;
        }
      }
      nx.chargerConversation(paires(cur0()));
      setTimeout(majModes, 0);
      save();
      render();
      view("chat");
      rehydrater(cur0());
    }
  };

  $("#stock").onclick = async (e) => {
    const del = e.target.closest("[data-svdel]");
    if (del) {
      st.saved = (st.saved || []).filter((s) => s.id != del.dataset.svdel);
      S.s("saved", st.saved);
      rhist();
      toast("Supprimé");
      return;
    }
    const cp = e.target.closest("[data-svcp]");
    if (cp) {
      const s = (st.saved || []).find((x) => x.id == cp.dataset.svcp);
      if (s) toast((await copy(s.c)) ? "Copié" : "Copie impossible");
    }
  };
}
