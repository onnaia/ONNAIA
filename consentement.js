// consentement.js — Premier lancement : écran d'information et consentement, rapport anonyme,
// Puter, installation.
import { ACCUEIL, LEGAL, PAGES } from "./legal.js";
import * as JN from "./journal.js";
import * as TR from "./transfert.js";
import { render } from "./affichage-messages.js";
import { trouverAppli } from "./applis.js";
import {
  ajouterDocAssistant,
  assistantsPerso,
  documentsAssistant,
  memeAssistant,
  proposerAssistant,
} from "./assistants-ui.js";
import { audDemarrer } from "./audience.js";
import { preremplir } from "./barre-ecriture.js";
import { $, S, V, esc, st, toast } from "./etat.js";
import { changerAssistant } from "./forcer-ia.js";
import { rhist } from "./historique.js";
import { definirPromptInstall, promptInstall } from "./installation.js";
import { majModes } from "./modes.js";
import { copy } from "./navigation.js";
import { nouveauProjet } from "./projets.js";
import { mesPrompts, ouvrirPrompts } from "./prompts-ui.js";
import { pbadge } from "./puter.js";
import { envoyerRapport } from "./rapport.js";
import { rset, slugp } from "./reglages.js";
import { save } from "./sauvegarde-conversations.js";
import {
  transfertDonnerFichier,
  transfertImporter,
  transfertPreparer,
  transfertRecevoir,
} from "./transfert-ui.js";
import { lancerVisite } from "./visite.js";
import { lancerVocalChoisi } from "./vocal-document.js";

// ---------- Premier lancement : consentement, rapport anonyme, Puter, installation ----------
export const FR = $("#fr");

const frShow = (h) => {
  FR.hidden = false;
  FR.innerHTML = '<div class="frb">' + h + "</div>";
};

export function frEtape() {
  if (!FR) return;
  if (!S.g("fr_ok", false)) {
    frShow(
      "<h2>Bienvenue sur ONNAÏA</h2>" +
        ACCUEIL +
        '<label class="frchk"><input type="checkbox" id="fr-tel"><span><b>Facultatif :</b> j\'accepte l\'envoi quotidien d\'un <b>rapport technique anonyme</b> (erreurs, pannes, type d\'appareil) pour aider à corriger Onnaïa. Jamais le contenu de mes messages. Modifiable à tout moment dans les Réglages.</span></label><button class="b2 pri" data-a="frok">Accepter et continuer</button><p class="note">En continuant, tu confirmes avoir <b>15 ans ou plus</b> et accepter les <a href="#" data-a="frleg" data-p="cgu">conditions d\'utilisation</a> et la <a href="#" data-a="frleg" data-p="confidentialite">politique de confidentialité</a>.' +
        (LEGAL.contact
          ? ' Contact : <a href="mailto:' + esc(LEGAL.contact) + '">' + esc(LEGAL.contact) + "</a>"
          : "") +
        "</p>",
    );
    return;
  }
  FR.hidden = true;
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherConsentement() {
  if (FR)
    FR.addEventListener("change", (e) => {
      if (e.target && e.target.id === "tr-f" && e.target.files && e.target.files[0]) {
        FR._recuFichier = e.target.files[0];
        const n = document.getElementById("tr-nom");
        if (n) n.textContent = e.target.files[0].name;
        return;
      }
      if (e.target && e.target.id === "as-docf" && e.target.files && e.target.files[0])
        ajouterDocAssistant(e.target.dataset.id, e.target.files[0]);
    });

  if (FR)
    FR.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      e.preventDefault();
      const k = b.dataset.a;
      if (k === "prpick") {
        FR.hidden = true;
        preremplir(b.dataset.p);
        JN.log("prompt_choisi", {});
        return;
      }
      if (k === "prcat") {
        ouvrirPrompts(b.dataset.c || null, (document.getElementById("pr-q") || {}).value || "");
        return;
      }
      if (k === "prnouv") {
        const p = String(prompt("Texte du prompt (la demande à réutiliser) :", "") || "").trim();
        if (!p) return;
        const t = prompt("Nom de ce prompt :", p.slice(0, 40));
        if (t === null) return;
        const l = mesPrompts();
        l.unshift({ t: (t.trim() || p.slice(0, 40)).slice(0, 60), p: p.slice(0, 4000) });
        S.s("mesprompts", l.slice(0, 100));
        toast("Prompt enregistré");
        ouvrirPrompts("Mes prompts");
        return;
      }
      if (k === "pradd") {
        const p = String($("#in").value || "").trim();
        if (!p) return;
        const t = prompt("Nom de ce prompt :", p.slice(0, 40));
        if (t === null) return;
        const l = mesPrompts();
        l.unshift({ t: (t.trim() || p.slice(0, 40)).slice(0, 60), p: p.slice(0, 4000) });
        S.s("mesprompts", l.slice(0, 100));
        toast("Prompt enregistré");
        ouvrirPrompts("Mes prompts");
        return;
      }
      if (k === "prdel") {
        const l = mesPrompts();
        l.splice(+b.dataset.j, 1);
        S.s("mesprompts", l);
        ouvrirPrompts(l.length ? "Mes prompts" : null);
        return;
      }
      if (k === "pjchoix") {
        const c = st.convs.find((x) => x.id == b.dataset.c);
        if (!c) return;
        let id = b.dataset.id;
        if (id === "+") {
          const p = nouveauProjet();
          if (!p) return;
          id = p.id;
        }
        c.projet = id || undefined;
        save();
        FR.hidden = true;
        rhist();
        majModes();
        toast(id ? "Conversation rangée dans le projet" : "Conversation retirée du projet");
        return;
      }
      if (k === "frok") {
        const t = document.getElementById("fr-tel"),
          tel = !!(t && t.checked);
        S.s("fr_ok", true);
        S.s("fr_t", Date.now());
        S.s("tel", tel);
        S.s("fr_puter", true);
        JN.log("consentement", { ok: true, version: V, telemetrie: tel });
        FR.hidden = true;
        render();
        pbadge();
        audDemarrer();
        if (!S.g("visite", 0)) setTimeout(lancerVisite, 900);
        if (tel) setTimeout(envoyerRapport, 3000);
      }
      if (k === "frok" && st.transfertRecu) {
        const c = st.transfertRecu;
        st.transfertRecu = null;
        setTimeout(() => transfertRecevoir(TR.normaliserCode(c) || ""), 400);
      }
      if (k === "frok" && st.assistantRecu) {
        const r = st.assistantRecu;
        st.assistantRecu = null;
        setTimeout(() => proposerAssistant(r), 400);
      } else if (k === "frleg") {
        const p = PAGES[b.dataset.p];
        FR.innerHTML =
          '<div class="frb"><button class="b2" data-a="frback">← Retour</button><h2>' +
          p[0] +
          "</h2>" +
          p[1]() +
          "</div>";
      } else if (k === "frback") frEtape();
      else if (k === "frclose") FR.hidden = true;
      else if (k === "asrecu") {
        const r = FR._recu;
        if (!r) return;
        const l = assistantsPerso();
        let x = l.find((y) => memeAssistant(y, r));
        if (!x) {
          x = {
            id: "perso-" + slugp(r.nom) + "-" + Date.now().toString(36).slice(-4),
            e: r.e,
            nom: r.nom,
            d: r.d,
            consignes: r.consignes,
            recu: 1,
          };
          l.push(x);
          S.s("assistants", l);
        }
        FR.hidden = true;
        FR._recu = null;
        changerAssistant(x.id);
        JN.log("assistant_ajoute", {});
        try {
          if (document.querySelector("#v-set.on")) rset();
        } catch {}
      } else if (k === "asdocdel") {
        const l = assistantsPerso(),
          a = l.find((x) => x.id === b.dataset.id);
        if (a && a.docs) {
          a.docs.splice(+b.dataset.k, 1);
          S.s("assistants", l);
          toast("Document retiré");
          documentsAssistant(a.id);
          try {
            if (document.querySelector("#v-set.on")) rset();
          } catch {}
        }
      } else if (k === "trprep") transfertPreparer();
      else if (k === "trfichier") transfertDonnerFichier();
      else if (k === "trimport") transfertImporter();
      else if (k === "asrecuuse") {
        FR.hidden = true;
        FR._recu = null;
        changerAssistant(b.dataset.id);
      } else if (k === "apcopier") {
        const m = trouverAppli(b.dataset.app);
        if (m) toast((await copy(m.appli.html)) ? "Code copié" : "Copie impossible");
      } else if (k === "aschoix") {
        FR.hidden = true;
        changerAssistant(b.dataset.id);
      } else if (k === "vocchoix") {
        lancerVocalChoisi(+b.dataset.i);
      } else if (k === "instnow") {
        try {
          promptInstall.prompt();
          const r = await promptInstall.userChoice;
          JN.log("install_choix", { etat: r && r.outcome });
          definirPromptInstall(null);
          FR.hidden = true;
        } catch {}
      } else if (k === "instoff") {
        S.s("inst_off", true);
        frEtape();
      }
    });
}
