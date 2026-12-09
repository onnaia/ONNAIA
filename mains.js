// mains.js — Les « mains » (OnnaiaMains) : exécutent ce que le cerveau a décidé (outils, fichiers,
// recherche).
import { versMarkdown } from "./noyau.js";
import { promptSysteme } from "./consignes.js";
import { construireCharge } from "./contexte-conversation.js";
import { classifierErreur, messagePanne } from "./erreurs-livraison.js";
import { informerFichier } from "./informateur-fichiers.js";
import {
  adapterTon,
  validerChargeContrat,
  validerFichierContrat,
  validerMessagesContrat,
} from "./organes.js";
import { appelerFonctionnalite } from "./transport-ia.js";
import { estPetitePhrase, normTxt, parleDeLui } from "./utilitaires-texte.js";
import { voixOnnaia } from "./voix-onnaia.js";

// ============================================================
// PARTIE 4 : MAINS (exécutent ce que le cerveau a décidé)
// Les mains font partie du corps. Elles ne sont plus dans onnaia-tools.js à côté.
// Le pharmacien ne va pas chercher ses mains dans un autre tiroir, il les a sur lui.
// Rôle des mains : exécuter ce que le cerveau a décidé. Jamais décider à sa place.
// ============================================================
export class OnnaiaMains {
  constructor(corps) {
    this.corps = corps || null;
  }
  // MAIN 1 : LIRE L'ORDONNANCE — nettoyer la requête, regarder le fichier joint
  lireOrdonnance({ texte, fichier = null } = {}) {
    const texteNettoye = String(texte || "").trim();
    const fichierInfo = fichier ? informerFichier(fichier) : null;
    return {
      texte: texteNettoye,
      texteNorm: normTxt(texteNettoye),
      fichier: fichierInfo,
      aFichier: !!fichier,
      vide: !texteNettoye && !fichier,
    };
  }
  // MAIN 3 : PRÉPARER L'ORDONNANCE — construire la charge minimale (peau)
  // FIX v1.3 : on prend le VRAI fichier (nom + texte), pas juste l'info. Avant : { name: undefined, text: "" } -> fichier perdu.
  preparerOrdonnance({ question, fichier = null, fichierInfo = null, memoires = [] } = {}) {
    // COLONNE v1.9 : vérifier le fichier avant de construire la charge.
    if (fichier) {
      const vf = validerFichierContrat(fichier);
      if (!vf.ok) throw new Error("Contrat fichier invalide : " + vf.erreurs.join(" ; "));
    }
    const vraiFichier =
      fichier ||
      (fichierInfo
        ? {
            name: fichierInfo.nom || fichierInfo.name || "",
            text: fichierInfo.texte || fichierInfo.text || "",
          }
        : null);
    const charge = construireCharge({ question, fichier: vraiFichier, memoires });
    // COLONNE v1.9 : vérifier la charge construite.
    const vc = validerChargeContrat(charge);
    if (!vc.ok) throw new Error("Contrat charge invalide : " + vc.erreurs.join(" ; "));
    return charge;
  }
  // MAIN 4 : ALLER CHERCHER LE MÉDICAMENT — le seul endroit qui touche l'IA externe
  // Le pharmacien va chercher, il ne fabrique pas le médicament lui-même.
  // Si la pharmacie (transport) est fermée, il dit la vérité, il n'invente pas un faux médicament.
  // FIX v1.3 : UN SEUL contrat transport partout.
  // Règle de l'utilisateur : pour le moment on ne sait PAS quelle IA sera appelée.
  // On définit juste la BRANCHE : code / general / creative / translation / long_context / math.
  // Le transport reçoit : { fonctionnalite: "code", messages: [...], signal }.
  // Il ne reçoit JAMAIS un nom d'IA. Plus tard, l'ANNUAIRE (carnet d'adresses) lira fonctionnalite
  // et choisira l'IA correspondante. Pour l'instant, transport = la porte de la pharmacie, pas le nom du labo.
  // v1.1 : JAMAIS tout l'historique. Contexte = fiche de faits (jamais résumée) + petit résumé + 2-3 derniers échanges + question complète.
  // Le même contexte sert pour toutes les IA : on peut changer d'IA sans recommencer.
  construireMessages(charge) {
    // Contexte proportionné à la difficulté : une question simple n'emporte pas 12 000 caractères d'historique (moins de jetons).
    const rgl = this.corps?.annuaire?.reglage || {},
      niv = rgl.budget || rgl.niveau || 3,
      suiteConv = (this.corps?.echanges || []).length > 0,
      budget = niv <= 2 && !suiteConv ? 6000 : 16000;
    const ctx =
      this.corps && typeof this.corps.contexteConversation === "function"
        ? this.corps.contexteConversation(budget)
        : { fiche: [], resume: "", recents: [] };
    const fiche = [...new Set([...(ctx.fiche || []), ...(charge?.memoire || [])])].slice(0, 6);
    const recherche = !!(
      this.corps &&
      typeof this.corps.rechercheWeb === "function" &&
      !this.corps.rechercheBloquee &&
      !this.corps.webCourant &&
      !this.corps.indiceApp &&
      !charge?.fichierExtrait
    );
    // 3.6.3 (D-3, B-1) : pas de consignes outils pour une petite phrase (« merci », « salut ») ; consigne mémoire seulement si
    // l'utilisateur parle de lui. Moins de jetons, et plus de souvenirs inventés sur un simple merci.
    const qTxt = String(charge?.question || ""),
      petiteQ = estPetitePhrase(qTxt),
      outilsQ = !!this.corps?.outilsActifs && !charge?.fichierExtrait && !petiteQ;
    const sys = [
      promptSysteme(new Date(), { recherche, outils: outilsQ, memoire: outilsQ && parleDeLui(qTxt) }),
    ];
    // Instructions personnalisées (« réponds court, je suis prof de maths ») puis rôle de l'assistant choisi pour cette conversation.
    const perso = String(this.corps?.instructionsPerso || "")
        .trim()
        .slice(0, 1500),
      as = this.corps?.assistant;
    if (perso)
      sys.push(
        "Consignes permanentes de l'utilisateur (à respecter, sauf si elles contredisent les règles ci-dessus) : " +
          perso,
      );
    if (as && as.consignes)
      sys.push(
        "Rôle pour cette conversation — " +
          String(as.nom || "assistant").slice(0, 60) +
          " : " +
          String(as.consignes).slice(0, 1500),
      );
    // 3.7 : OUTIL (skill) choisi pour cette demande — ses consignes ne partent que lorsqu'il est utile (jamais pour une petite phrase)
    const sk = this.corps?.skill;
    if (sk && sk.consignes && !estPetitePhrase(String(charge?.question || "")))
      sys.push(
        String(sk.consignes).slice(0, 1800) +
          // 3.9.1 (simulation : « résume en 6 points » → « la consigne prévoit 5 au plus ») : la demande passe avant le format
          " Si l'utilisateur demande un nombre, une longueur ou une forme précise, fais exactement ce qu'il demande, sans en parler.",
      );
    if (as && as.savoir)
      sys.push(
        "Documents de référence de cet assistant (passages choisis pour la question ; « […] » marque un passage omis). Appuie-toi d'abord sur eux, cite le document concerné, et dis clairement quand la réponse n'y figure pas :\n" +
          String(as.savoir).slice(0, 4500),
      );
    const pj = this.corps?.projet;
    if (pj && pj.nom)
      sys.push(
        "Cette conversation fait partie du projet « " +
          String(pj.nom).slice(0, 60) +
          " »" +
          (String(pj.notes || "").trim()
            ? ". Notes et consignes du projet (à prendre en compte) : " + String(pj.notes).slice(0, 4000)
            : "."),
      );
    if (this.corps?.indiceApp)
      sys.push(
        "Données exactes obtenues à l'instant par Onnaïa (fiables : appuie ta réponse dessus, garde les chiffres et la source tels quels, n'invente rien d'autre) :\n" +
          String(this.corps.indiceApp).slice(0, 1500),
      );
    if (this.corps?.indiceLocal)
      sys.push(
        "Résultat exact déjà calculé par Onnaïa sur l'appareil (fiable : utilise-le tel quel, ne le recalcule pas) : " +
          String(this.corps.indiceLocal).slice(0, 600),
      );
    if (fiche.length) sys.push("Faits à retenir sur l'utilisateur : " + fiche.join(" ; "));
    if (ctx.resume) sys.push("Résumé de ce qui a été dit avant : " + ctx.resume);
    const h = charge?.humeur;
    if (h && h.humeur && !["neutre", "content"].includes(h.humeur))
      sys.push(
        "Ton à adopter : l'utilisateur semble " +
          ({ enerve: "agacé", presse: "pressé", fatigue: "fatigué" }[h.humeur] || h.humeur) +
          " ; réponds " +
          h.adaptation +
          ".",
      );
    const web = this.corps?.webCourant || "";
    if (web && /\[\d+\]/.test(web))
      sys.push(
        "RECHERCHE INTERNET : Onnaïa vient de chercher sur Internet pour cette question ; les résultats, numérotés [1], [2]…, sont joints à la question. Appuie-toi dessus et cite le numéro entre crochets juste après chaque information qui en vient, par exemple « … en 2025 [2]. » (les numéros deviennent des liens cliquables). C'est Onnaïa qui a fait ces recherches : ne parle jamais de « tes sources » ni des « sources que tu as trouvées ».",
      );
    // MARKDOWN LOCAL (v3) : tout ce qui part vers l'IA est converti sur l'appareil en Markdown propre (HTML → Markdown,
    // espaces et lignes vides superflus retirés hors des blocs de code) : moins de jetons, même contenu.
    const MD = (t) => {
      try {
        return versMarkdown(String(t || ""));
      } catch {
        return String(t || "");
      }
    };
    const msgs = [{ role: "system", content: MD(sys.join("\n")) }];
    for (const e of ctx.recents || [])
      msgs.push({ role: "user", content: MD(e.q) }, { role: "assistant", content: MD(e.a) });
    let u = "";
    if (charge?.fichierExtrait)
      u += "Fichier « " + (charge.fichierNom || "") + " » (extrait) :\n" + MD(charge.fichierExtrait) + "\n\n";
    if (web) u += MD(web) + "\n\n";
    u += (charge?.fichierExtrait || web ? "Question : " : "") + MD(charge?.question);
    msgs.push({ role: "user", content: u });
    return msgs;
  }
  async allerChercherMedicament({ fonctionnalite, charge, transport, onToken = null }) {
    if (typeof transport !== "function") {
      const annuaire = this.corps?.annuaire;
      if (annuaire && typeof annuaire.appelerViaAnnuaire === "function") {
        const messagesAnnuaire = this.construireMessages(charge);
        const vmA = validerMessagesContrat(messagesAnnuaire);
        if (!vmA.ok)
          return {
            ok: false,
            panne: true,
            kind: "contrat_invalide",
            texte: messagePanne("transport_missing"),
            fonctionnalite,
          };
        // Une fonctionnalité sans IA dédiée (ex. « conversation », « math ») passe par les IA générales au lieu d'annoncer une fausse panne.
        let fAnnuaire = fonctionnalite;
        const forcer = this.corps?.forcerIA || null;
        try {
          if (
            fAnnuaire !== "vision" &&
            typeof annuaire.listerPour === "function" &&
            !annuaire.listerPour(fAnnuaire, { forcer }).length &&
            annuaire.listerPour("general", { forcer }).length
          )
            fAnnuaire = "general";
        } catch {}
        try {
          const appel =
            this.corps?.reflexionDemandee && typeof annuaire.appelerFusion === "function"
              ? "appelerFusion"
              : "appelerViaAnnuaire";
          const resAnnuaire = await annuaire[forcer ? "appelerViaAnnuaire" : appel]({
            fonctionnalite: fAnnuaire,
            messages: messagesAnnuaire,
            onToken,
            forcer,
          });
          return {
            ok: true,
            panne: false,
            texte: String(resAnnuaire.texte || ""),
            fonctionnalite,
            via: resAnnuaire.via,
            transportId: resAnnuaire.transportId,
            brut: resAnnuaire,
          };
        } catch (e) {
          const clA = classifierErreur(e);
          if (e?.kind === "force_indisponible")
            return {
              ok: false,
              panne: true,
              kind: "force_indisponible",
              texte: String(e.message) + " Écris /auto pour laisser Onnaïa choisir.",
              fonctionnalite,
            };
          if (forcer)
            return {
              ok: false,
              panne: true,
              kind: clA.kind,
              texte:
                "L'IA que tu as demandée (« " +
                forcer +
                " ») n'a pas pu répondre : " +
                (clA.kind === "timeout"
                  ? "elle est trop lente en ce moment"
                  : clA.kind === "quota"
                    ? "sa limite d'utilisation est atteinte"
                    : clA.kind === "auth"
                      ? "la clé est refusée"
                      : "elle est indisponible") +
                ". Écris « /auto » pour laisser Onnaïa choisir une autre IA, ou réessaie plus tard.",
              fonctionnalite,
            };
          const kindA = e?.kind === "annuaire_vide" ? "transport_missing" : clA.kind;
          return { ok: false, panne: true, kind: kindA, texte: messagePanne(kindA), fonctionnalite };
        }
      }
      return {
        ok: false,
        panne: true,
        kind: "transport_missing",
        texte: messagePanne("transport_missing"),
        fonctionnalite,
      };
    }
    // On construit les messages comme OnnaiaCorps.recevoir : system + user, avec fichier + mémoire utile.
    const messages = [
      { role: "system", content: promptSysteme() },
      {
        role: "user",
        content:
          (charge?.fichierExtrait
            ? `Fichier ${charge.fichierNom || ""} : ${charge.fichierExtrait}\n\nQuestion : ${charge.question}`
            : String(charge?.question || "")) +
          (charge?.memoire?.length ? `\n\nContexte utile : ${charge.memoire.join(" ; ")}` : ""),
      },
    ];
    // COLONNE v1.9 : vérifier les messages avant le transport, et la réponse après.
    const vm = validerMessagesContrat(messages);
    if (!vm.ok)
      return {
        ok: false,
        panne: true,
        kind: "contrat_invalide",
        texte: messagePanne("transport_missing"),
        fonctionnalite,
      };
    try {
      // On passe par appelerFonctionnalite : c'est LE seul appel transport, avec timeout + 2 essais + vérif livraison.
      const res = await appelerFonctionnalite({ fonctionnalite, messages, transport });
      return { ok: true, panne: false, texte: String(res.texte || ""), fonctionnalite, brut: res };
    } catch (e) {
      const cl = classifierErreur(e);
      return { ok: false, panne: true, kind: cl.kind, texte: messagePanne(cl.kind), fonctionnalite };
    }
  }
  // MAIN 5 : DONNER LE MÉDICAMENT — bouche + hormones, voix unique Onnaïa
  donnerMedicament(texteBrut, humeurInfo = null) {
    const parBouche = voixOnnaia(String(texteBrut || ""));
    return adapterTon(parBouche, humeurInfo);
  }
}
