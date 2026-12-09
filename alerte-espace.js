// alerte-espace.js — Bandeau « espace presque plein » (3.9.0).
// Affiché quand un enregistrement échoue ou quand l'espace dépasse 85 % (espace.js). Rien n'est effacé :
// l'utilisateur va lui-même dans « Mes créations » ou l'historique pour enregistrer ou supprimer ce qu'il veut.
import * as JN from "./journal.js";
import { MESSAGE_PLEIN, proteger, quandPlein, verifier } from "./espace.js";
import { esc } from "./etat.js";

function afficher(raison) {
  JN.log("espace_plein", { raison: String(raison || "").slice(0, 40) });
  let b = document.getElementById("alerte-espace");
  if (!b) {
    b = document.createElement("div");
    b.id = "alerte-espace";
    b.setAttribute("role", "alert");
    document.body.appendChild(b);
    b.addEventListener("click", async (e) => {
      const a = e.target.closest("[data-ae]");
      if (!a) return;
      b.hidden = true;
      if (a.dataset.ae === "creations") {
        const { ouvrirCreations } = await import("./panneau-creations.js");
        ouvrirCreations();
      } else if (a.dataset.ae === "hist") {
        const { view } = await import("./navigation.js");
        view("hist");
      }
    });
  }
  b.innerHTML =
    "<p><b>Espace presque plein</b>" +
    esc(MESSAGE_PLEIN) +
    '</p><div><button type="button" class="b2" data-ae="creations">Mes créations</button>' +
    '<button type="button" class="b2" data-ae="hist">Conversations</button>' +
    '<button type="button" class="b2" data-ae="plus-tard">Plus tard</button></div>';
  b.hidden = false;
}

/** Au démarrage : stockage protégé, abonnement au signal, puis un premier contrôle discret. */
export function brancherAlerteEspace() {
  quandPlein((d) => afficher(d.raison));
  proteger();
  setTimeout(() => verifier().catch(() => {}), 5000);
}
