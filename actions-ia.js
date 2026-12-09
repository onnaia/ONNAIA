// actions-ia.js — Actions préparées par Onnaïa (agenda, e-mail…) que l'utilisateur valide dans ses
// propres applis.
import * as JN from "./journal.js";
import * as ACT from "./actions.js";
import { say } from "./affichage-messages.js";
import { L } from "./etat.js";
import { LASTVIA, definirLASTVIA, nx } from "./moteur-ia.js";
import { paires } from "./sauvegarde-conversations.js";
import { vivant, wait } from "./taches.js";

// ---------- Actions : Onnaïa prépare, l'utilisateur valide dans SES applis (aucun accès à ses comptes) ----------
export async function faireAction(c, ac, raw, tok) {
  const dire = (o) => {
    if (vivant(tok)) say(c, o);
  };
  JN.log("action", { type: ac.type });
  if (ac.type === "itineraire") {
    dire({
      p: "local",
      c:
        "Itinéraire vers **" +
        ac.destination.replace(/[*_`]/g, "") +
        "**" +
        (ac.mode
          ? " (" +
            { marche: "à pied", velo: "à vélo", voiture: "en voiture", transports: "en transports" }[
              ac.mode
            ] +
            ")"
          : "") +
        ". Choisis ton appli de cartes :",
      action: { type: "itineraire", destination: ac.destination, mode: ac.mode || "" },
    });
    return;
  }
  if (ac.type === "appel") {
    dire({
      p: "local",
      c: "📞 Appeler le **" + ac.numero + "** ?",
      action: { type: "appel", numero: ac.numero },
    });
    return;
  }
  if (!navigator.onLine) {
    dire({
      p: "local",
      err: 1,
      reseau: 1,
      c:
        "Il me faut une connexion pour préparer ce " +
        { mail: "mail", sms: "SMS", agenda: "rendez-vous" }[ac.type] +
        ".",
    });
    return;
  }
  wait(
    { mail: "Onnaïa rédige ton mail…", sms: "Onnaïa rédige ton SMS…", agenda: "Onnaïa prépare l'événement…" }[
      ac.type
    ],
  );
  definirLASTVIA(null);
  const ctx = paires(c)
    .slice(-2)
    .map((p) => p.q + " → " + p.a)
    .join("\n");
  let r;
  try {
    r = await nx.genererAction(ac.type, raw, { contexte: ctx });
  } catch (e) {
    L("action_erreur", { type: ac.type, msg: String((e && e.message) || e).slice(0, 100) });
    dire({
      p: "local",
      err: 1,
      c:
        "Je n'ai pas réussi à préparer " +
        { mail: "ce mail", sms: "ce SMS", agenda: "cet événement" }[ac.type] +
        " pour le moment. Réessaie dans un instant.",
    });
    return;
  }
  if (!vivant(tok)) return;
  const ia = r.transportId || LASTVIA || undefined;
  if (ac.type === "mail") {
    const dest =
      ac.destinataire ||
      (String(r.destinataire || "").match(/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i) &&
      !/(example|exemple|domaine|domain|adresse|address|email|mail@|test@|xxx|proprietaire|nom\.prenom|prenom\.nom)/i.test(
        r.destinataire,
      )
        ? r.destinataire
        : "");
    dire({
      p: "onnaia",
      c:
        "**Objet :** " +
        String(r.objet || "").replace(/\n/g, " ") +
        (dest ? "\n**À :** " + dest : "") +
        "\n\n" +
        String(r.corps || "").trim(),
      action: {
        type: "mail",
        destinataire: dest,
        objet: String(r.objet || ""),
        corps: String(r.corps || ""),
      },
      ia,
    });
    return;
  }
  if (ac.type === "sms") {
    dire({
      p: "onnaia",
      c: "💬 " + String(r.texte || "").trim(),
      action: { type: "sms", numero: ac.numero || "", texte: String(r.texte || "") },
      ia,
    });
    return;
  }
  const ev = ACT.normaliserEvenement(r);
  if (!ev) {
    dire({
      p: "local",
      err: 1,
      c: "Je n'ai pas compris la date ou l'heure de ce rendez-vous. Précise-les, par exemple : « Ajoute dentiste mardi 3 décembre à 14 h à mon agenda ».",
    });
    return;
  }
  const fmt = (d) =>
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0") +
    (ev.journee
      ? ""
      : "T" + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"));
  dire({
    p: "onnaia",
    c:
      "📅 **" +
      ev.titre.replace(/[*_`]/g, "") +
      "**\n🕒 " +
      ACT.decrireEvenement(ev) +
      (ev.lieu ? "\n📍 " + ev.lieu : "") +
      (ev.notes ? "\n📝 " + ev.notes : "") +
      (ev.rappelMinutes !== null ? "\n🔔 Rappel " + ev.rappelMinutes + " min avant" : ""),
    action: {
      type: "agenda",
      titre: ev.titre,
      debut: fmt(ev.debut),
      fin: fmt(ev.fin),
      journee: ev.journee,
      lieu: ev.lieu,
      notes: ev.notes,
      rappelMinutes: ev.rappelMinutes,
    },
    ia,
  });
}
