// envoi.js — Envoi d'un message : de la barre d'écriture jusqu'à la réponse (décision locale ou IA,
// outils demandés par l'IA, pièces jointes, affichage).
import * as JN from "./journal.js";
import * as ACT from "./actions.js";
import * as MA from "./miniapps.js";
import { restant, compter, infoOffre, peut } from "./droits.js";
import { redresser } from "./fautes.js";
import * as IMG from "./stockage.js";
import { WORKER_URL } from "./config.js";
import { messageQuota, quotaDepuis } from "./compte.js";
import { compresser, texteLisible } from "./compression.js";
import { modeleVideoGoogle, modelesParFonction, comprendreVideoPerso } from "./onnaia-corps.mjs";
import * as MET from "./metiers.js";
import { ASSISTANTS } from "./assistants.js";
import * as EXE from "./execution.js";
import { faireAction } from "./actions-ia.js";
import { fluxRecevoir, render, say } from "./affichage-messages.js";
import { faireAppli, trouverAppli } from "./applis.js";
import { affinerDocs, assistantsPerso, preparerAssistant } from "./assistants-ui.js";
import { audCompte } from "./audience.js";
import { IC_SEND, IC_STOP, finLocalQuota, localQuota, updSb } from "./barre-ecriture.js";
import { smallTalk } from "./bavardage.js";
import { blocsCode, donnees, executerBloc, nomData } from "./blocs-code.js";
import { local } from "./calculs-locaux.js";
import { TL, needTools } from "./chargeur-outils.js";
import { faireComparaison } from "./comparaison.js";
import {
  RETOUCHE_RE,
  ajouterSonVideo,
  demandeSonVideo,
  proposerMedia,
  recreationDispo,
  retoucheDispo,
  retoucheIA,
  sonDispo,
} from "./creation-medias.js";
import { pret } from "./demarrage-ia.js";
import { redessinerCurseur } from "./mise-en-page.js";
import { dicteeEnreg, enreg, micOn, stopMic } from "./dictee.js";
import { $, L, S, definirPf, horsLigne, norm, pf, st, toast } from "./etat.js";
import { FAMILLES_IA, listeIAs, nomIAForcee, resoudreIA } from "./forcer-ia.js";
import { genImage } from "./images.js";
import { estPetitePhrase } from "./onnaia-corps.mjs";
import { estModifImage } from "./style-image.js";
import { apprendre, memRepondre, nm } from "./memoire.js";
import { MINUTEUR_RE, lancerMinuteur } from "./minuteurs.js";
import { majModeTete, majModes } from "./modes.js";
import { LASTVIA, cfCaps, cfV, definirLASTVIA, nx, puterOK, syncRate } from "./moteur-ia.js";
import { demanderNotifications, notifier, routines } from "./notifications.js";
import { artefactApres } from "./panneau-creations.js";
import { cleSpe, pauseActive, pauseSpe, reussiSpe } from "./pauses-ia.js";
import { chip, mkThumb, proposeCard, shrink } from "./pieces-jointes.js";
import { projetDe } from "./projets.js";
import { qrCode } from "./qr.js";
import {
  CREER_IMG,
  VOIR_IMG,
  contexteSujet,
  derniereImage,
  estMission,
  rechercheApprofondie,
} from "./recherche-mission.js";
import { cur, cur0, paires, save, titreAuto } from "./sauvegarde-conversations.js";
import {
  MAX_TACHES,
  MENTION_ATTENTE,
  TACHES,
  arreter,
  definirMENTION_ATTENTE,
  demarrerTache,
  finirTache,
  tacheAffichee,
  vivant,
  wait,
} from "./taches.js";
import { meilleureVoix, nomVoix } from "./voix.js";
import * as AGT from "./agents.js";
import { travailEquipe } from "./agents-mission.js";
import { choisirConnecteurs } from "./connecteurs.js";


// Demandes de vidéo, de musique et d'animation d'une photo (3.9.1 : partagées par le chat sans fichier et le chat avec une photo jointe)
const VIDEO_RE =
    /\b(cr[ée]e[rz]?|g[ée]n[èe]re[rz]?|fais|faire|fabrique[rz]?|r[ée]alise[rz]?|produi[st]|monte[rz]?|anime[rz]?)\b[^.?!,;]{0,40}\b(vid[ée]o|clip|film|court[- ]m[ée]trage|animation)\b/i,
  MUSIQUE_RE =
    /\b(cr[ée]e[rz]?|compose[rz]?|g[ée]n[èe]re[rz]?|fais|faire|produi[st])\b[^.?!,;]{0,40}\b(musique|chanson|morceau|m[ée]lodie|jingle|instrumental|bande[- ]son|beat)\b/i,
  ANIM_RE =
    /\b(fais|fait|faire|rends?|peux tu)\b[^.?!]{0,30}\b(bouger|animer|anime|vivre)\b|\bdonne[rz]? vie\b|\banime[rz]?\b[^.?!]{0,20}\b(photo|image)\b/i,
  // « fais-moi un prompt / un scénario / des idées pour une vidéo », « comment créer une vidéo », « un tuto »… :
  // l'utilisateur veut un TEXTE au sujet du média, pas la création du média. On ne lance alors ni vidéo, ni musique, ni image.
  DEMANDE_TEXTE_MEDIA =
    /(?<![\p{L}])prompts?(?![\p{L}])|(?<![\p{L}])(?:[ée]cri[st]?|[ée]crire|r[ée]dige[rz]?|donne[rz]?(?:[- ]moi)?|propose[rz]?|sugg[èe]re[rz]?|trouve[rz]?|liste[rz]?|cr[ée]e[rz]?|g[ée]n[èe]re[rz]?|fai[st]|faire)(?![\p{L}])[^.?!]{0,20}(?<![\p{L}])(?:sc[ée]narios?|scripts?|synopsis|storyboards?|id[ée]es?|exemples?|textes?)(?![\p{L}])|(?<![\p{L}])comment(?![\p{L}])[^.?!]{0,25}(?<![\p{L}])(?:cr[ée]er|faire|g[ée]n[ée]rer|r[ée]aliser|produire|animer|monter)(?![\p{L}])|(?<![\p{L}])(?:tutoriel|tuto)s?(?![\p{L}])/iu,
  // 3.9.6 (journal du 17/12) : « Je ne peux pas voir la vidéo pourquoi ? » lançait une nouvelle vidéo sur la seule décision
  // du routeur. Une question ou un souci au sujet d'une vidéo ou d'une musique n'est pas une demande de création
  // (testé sur le texte normalisé par nm : minuscules, sans accents, apostrophes et tirets changés en espaces).
  // Une demande explicite (« fais une vidéo… ») passe toujours.
  SOUCI_MEDIA =
    /^(?:et |mais )?(?:comment|pourquoi|est ce que|qu est ce)\b|\bpourquoi\b|\b(?:je|j|on) (?:ne |n )?(?:peux|peut|arrive|vois|sais|parviens)(?: pas| plus)\b|\b(?:marche|fonctionne|s affiche|se lit|se lance|se charge|se telecharge)(?:nt)? (?:pas|plus)\b|\billisibles?\b|\bbug(?:ue|uee)?\b|\bproblemes?\b/;

// ---------- Outils demandés par l'IA (elle comprend, Onnaïa exécute) ----------
async function executerOutils(c, r, raw, tok) {
  const dire = (o) => {
    if (vivant(tok)) say(c, o);
  };
  let fait = false;
  const mins = r.outils
    .filter((o) => o.nom === "minuteur")
    .slice(0, 5)
    .map((o) =>
      lancerMinuteur(+o.args.secondes || (+o.args.minutes || 0) * 60, o.args.libelle || o.args.label || ""),
    )
    .filter(Boolean);
  if (mins.length) {
    JN.log("outil_ia", { nom: "minuteur", n: mins.length });
    dire({ p: "local", c: mins.join("\n\n") + (r.texte ? "\n\n" + r.texte : "") });
    fait = true;
  }
  const o = r.outils.find((x) => x.nom !== "minuteur");
  if (!o) return fait;
  const d = String(o.args.demande || o.args.description || "").trim(),
    q = d.length >= 6 ? d : raw;
  JN.log("outil_ia", { nom: o.nom });
  if (o.nom === "mail" || o.nom === "sms" || o.nom === "agenda") {
    const ac = { ...(ACT.detecterAction(raw) || {}), type: o.nom };
    await faireAction(c, ac, raw + (d && d !== raw ? "\n(" + d + ")" : ""), tok);
    return true;
  }
  if (o.nom === "appli") {
    // Une mini-appli seulement si on en demande une (journal : « Lance un dé » donnait une appli au lieu d'un simple tirage).
    const n0 = nm(raw),
      veut =
        MA.estDemandeAppli(raw) ||
        /\b(appli|application|jeu|quiz+|simulateur|calculatrice|calculateur|outil|generateur|chronometre|compteur|interactif|interactive|amuse|jouer)\b/.test(
          n0,
        ) ||
        (n0.split(" ").length >= 5 && !/^(ok|oui|non|merci|d accord|super|cool|parfait)\b/.test(n0)); // une phrase courte (« Lance un dé ») = une réponse simple
    if (veut) {
      await faireAppli(c, q, tok);
      return true;
    }
    JN.log("outil_ia_ecarte", { nom: "appli" });
    r.outils = [];
    if (!String(r.texte || "").trim()) {
      nx.outilsActifs = false;
      try {
        const r2 = await nx.recevoirAutonome({
          texte: raw,
          enLigne: true,
          sansLocal: true,
          onToken: fluxRecevoir(tok),
        });
        r.texte = r2.texte;
        r.panne = r2.panne;
        r.via = r2.via;
        r.transportId = r2.transportId;
      } catch {
      } finally {
        nx.outilsActifs = true;
      }
    }
    return fait;
  }
  if (o.nom === "image") {
    await genImage(c, q, tok);
    return true;
  }
  return fait;
}

// ---------- Envoi d'un message ----------
const TEXTE_LOCAL_QUOTA =
  "\n\nEn attendant, Onnaïa passe en **mode Local** : elle continue à te répondre, sur ton appareil et sans IA. Repose ta question si tu veux. Le mode IA revient tout seul demain.";

export async function send(t0) {
  if (st.busy) {
    if (typeof t0 === "string") return;
    arreter();
    return;
  }
  finLocalQuota(); // 3.9.1 : nouvelle journée → le mode Local automatique (limite atteinte hier) s'éteint
  // Envoyer pendant la dictée (journal : « Ça fonctionne. … » parti à moitié) : on arrête le micro, on attend le texte final, puis on envoie.
  if (typeof t0 !== "string" && enreg) {
    await dicteeEnreg();
    if (!$("#in").value.trim()) return;
  }
  if (typeof t0 !== "string" && micOn) {
    stopMic();
  }
  if (typeof t0 !== "string") $("#in").value = $("#in").value.replace(/ …$/, "");
  if (TACHES.size >= MAX_TACHES) {
    toast("Déjà " + MAX_TACHES + " tâches en cours : attends qu'une se termine");
    return;
  }
  // Forcer une IA (« /nvidia … », « /auto », « /ia ») : réglé ici, avant toute autre commande « / »
  let forcerIci = null;
  definirMENTION_ATTENTE(null);
  {
    const fm = String(t0 ?? $("#in").value)
      .trim()
      .match(/^\/([a-z0-9][\w-]*)(?:\s+([\s\S]*\S))?\s*$/i);
    if (fm) {
      const nom = fm[1].toLowerCase(),
        reste = fm[2] || "",
        k = resoudreIA(nom),
        c0 = cur(),
        dire0 = (t) => {
          if (!t0) {
            $("#in").value = "";
            S.s("brouillon", "");
          }
          c0.m.push({ r: "user", c: "/" + fm[1] + (reste ? " " + reste : "") });
          if (!c0.t) c0.t = "Choix de l'IA";
          say(c0, { p: "local", c: t });
          majModes();
        };
      if (nom === "ia" || nom === "ias") {
        dire0(
          "**IA que tu peux forcer :**\n" +
            listeIAs() +
            "\n\nÉcris par exemple « /groq ta question » pour un seul message, « /groq » seul pour toute la conversation, et « /auto » pour laisser Onnaïa choisir (recommandé).",
        );
        return;
      }
      if (nom === "auto") {
        c0.ia = undefined;
        save();
        if (!reste) {
          dire0("C'est noté : Onnaïa choisit de nouveau elle-même la meilleure IA pour chaque demande.");
          return;
        }
        t0 = reste;
      } else if (k) {
        if (!reste) {
          c0.ia = k;
          save();
          JN.log("ia_forcee", { ia: k, portee: "conversation" });
          dire0(
            "C'est noté : dans cette conversation, toutes les réponses viendront de **" +
              nomIAForcee(k) +
              "**. Si elle est indisponible, je te le dirai au lieu de changer d'IA. Écris « /auto » pour laisser Onnaïa choisir.",
          );
          return;
        }
        forcerIci = k;
        JN.log("ia_forcee", { ia: k, portee: "message" });
        t0 = reste;
      } else if (FAMILLES_IA.includes(nom)) {
        dire0(
          "L'IA « " +
            fm[1] +
            " » n'est pas disponible ici. " +
            (!["groq", "openrouter", "cloudflare", "puter"].includes(nom)
              ? "Ajoute ta clé dans Réglages → Connexions IA pour l'utiliser.\n\n"
              : "") +
            "**IA disponibles :**\n" +
            listeIAs(),
        );
        return;
      }
    }
  }
  let raw = (t0 ?? $("#in").value).trim();
  const brut = raw;
  if (!raw) {
    if (pf) await proposeCard();
    return;
  }
  stopMic();
  st.card = null;
  $("#in").value = "";
  $("#in").style.height = "auto";
  // 3.9.2 : après l'envoi, la barre rétrécit et le message s'ajoute : l'iPhone peut laisser le curseur dessiné dans la bulle
  for (const d of [60, 400]) setTimeout(() => redessinerCurseur($("#in")), d);
  S.s("brouillon", "");
  let att = pf;
  const c = cur();
  if (!c.m.length && !c.assistant && st.assistantSuivant) c.assistant = st.assistantSuivant;
  if (!c.m.length && !c.mode && st.modeSuivant) {
    c.mode = st.modeSuivant;
    if (c.mode === "comparer") c.cmp = st.cmpSuivant || "ouvert";
    st.modeSuivant = null;
  }
  if (!c.m.length && !c.projet && st.projetSuivant) c.projet = st.projetSuivant;
  if (!horsLigne() && restant("messages") === 0) {
    toast("Limite de messages du jour atteinte pour ton offre (" + infoOffre().nom + ").");
    return;
  }
  nx.instructionsPerso =
    String(S.g("instructions", "") || "") +
    (st.vocal
      ? "\nCONVERSATION VOCALE : ta réponse sera lue à voix haute. Réponds comme à l'oral, en 2 à 4 phrases courtes et naturelles, avec chaleur, comme une vraie personne qui discute : varie tes tournures, réagis à ce qu'on te dit, et évite les formules toutes faites (« je suis là pour t'aider », « dis-moi ce dont tu as besoin », « si tu veux qu'on enchaîne », « n'hésite pas »). Si on te dit juste « ok », « ça marche », « merci », réponds en quelques mots naturels (« Super ! », « Avec plaisir. ») sans relancer. Tutoie, sois spontané, une touche d'humour bienvenue. Pas de liste, pas de titre, pas de tableau, pas d'emoji, pas de mise en forme. Si le sujet demande plus, donne l'essentiel puis propose d'en dire plus. Ta voix est la voix de synthèse de l'appareil" +
        (() => {
          try {
            const v = meilleureVoix();
            return v ? " : « " + nomVoix(v) + " »" : "";
          } catch {
            return "";
          }
        })() +
        " ; tu entends l'utilisateur grâce à une transcription automatique de sa voix (elle peut contenir des erreurs : devine le sens). Si on te demande ta voix, dis-le simplement."
      : "");
  nx.outilsActifs = true;
  const HL = horsLigne();
  if (!HL) compter("messages");
  nx.routeurPur = !HL;
  const avantRed = preparerAssistant(raw);
  await affinerDocs(avantRed); // 3.9.2 : passages des documents de l'assistant mieux choisis (relais v21)
  raw = redresser(avantRed, new Set(S.g("sanscorr", [])));
  // « Compris : … » : la demande a été comprise autrement qu'écrite (fautes, SMS) ; l'utilisateur peut dire « Ce n'est pas ça ».
  const sansPonct = (x) =>
      String(x)
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9%]+/g, " ")
        .trim(),
    compris = sansPonct(avantRed) !== sansPonct(raw) && avantRed === brut ? raw : null;
  nx.forcerIA = forcerIci || c.ia || null;
  if (nx.forcerIA) {
    const tk = tacheAffichee();
    if (tk) TACHES.get(tk).forcer = nx.forcerIA;
  }
  {
    const p = projetDe(cur0());
    nx.projet = p ? { nom: p.nom, notes: p.notes || "" } : null;
  }
  if (att) {
    definirPf(null);
    chip();
  }
  const fm = att ? { name: att.name, size: att.size, kind: att.kind } : null;
  if (fm && att.kind === "video" && att.file) {
    try {
      fm.videoId = await IMG.garder(att.file);
      if (fm.videoId) fm.videoSrc = URL.createObjectURL(att.file);
    } catch {}
  }
  if (fm && (att.kind === "image" || att.kind === "video") && att.img) {
    fm.thumb = await mkThumb(att.img);
    fm.full = att.img;
    fm.fullId = await IMG.garder(att.img);
  }
  if (fm && att.src === "audio") fm.src = "audio";
  c.m.push({ r: "user", c: brut, ...(fm ? { file: fm } : {}), ...(compris ? { compris } : {}) });
  {
    const um = c.m[c.m.length - 1];
    needTools()
      .then((T) => {
        const d = T.demandeDeFichier && T.demandeDeFichier(brut);
        if (d) {
          um.fichier = { ...d, ...(fm && fm.name ? { src: String(fm.name).slice(0, 80) } : {}) };
          save();
          if (cur0() === c) render();
        }
      })
      .catch(() => {});
  }
  audCompte("messages");
  try {
    majModeTete();
  } catch {}
  // 3.5.1 : « qu'est-ce que tu vois sur la photo ? » sans rien joindre → la DERNIÈRE image de la conversation (envoyée depuis le studio,
  // créée par Onnaïa ou jointe avant) est regardée par une IA qui voit. Jamais une nouvelle image créée à la place.
  if (!att && !CREER_IMG.test(raw) && VOIR_IMG.test(raw)) {
    const im = derniereImage(c);
    if (im) {
      let src = im.src;
      {
        try {
          const bl = await (await fetch(src)).blob();
          src = await shrink(new File([bl], "image.png", { type: bl.type || "image/png" }));
        } catch {
          src = null;
        }
      }
      if (src) {
        att = { kind: "image", img: src, name: im.nom, file: null, doc: true };
        JN.log("route", { via: "image_de_la_conversation" });
      }
    }
  }
  if (att && att.kind === "image") audCompte("vision");
  if (!c.t) c.t = titreAuto(brut);
  save();
  const tok = demarrerTache(c, "Onnaïa réfléchit...");
  const debutDemande = Date.now(); // 3.9.0 : pour reconnaître une limite du jour atteinte pendant CETTE demande
  try {
    nx.chargerConversation(paires({ m: c.m.slice(0, -1) }));
  } catch {}
  $("#sb").innerHTML = IC_STOP;
  updSb();
  render();
  const dire = (cc, o) => {
    if (vivant(tok)) say(cc, o);
  };
  JN.log("message_utilisateur", {
    texte: raw,
    fichier: att ? { name: att.name, kind: att.kind, size: att.size, trunc: att.trunc, src: att.src } : null,
    hors_ligne: !navigator.onLine,
  });
  try {
    // 3.7.2 : « Donne-le-moi en PDF », « Mets-le en Word » juste après un document : Onnaïa fabrique le fichier avec ce document,
    // sans redemander à une IA (journal de simulation : une IA a répondu « je ne peux pas créer de fichier PDF »).
    if (!att && nm(raw).split(" ").length <= 9 && /\b(?:le|la|les|l|ca|cela|ce|tout|celui|celle)\b/.test(nm(raw))) {
      const T = await needTools().catch(() => null),
        d = T && T.demandeDeFichier && T.demandeDeFichier(brut),
        prec = [...c.m.slice(0, -1)].reverse().find((x) => x.r === "ai"); /* la réponse juste avant (si elle a échoué : pas de fichier) */
      if (d && d.fmt && !d.inconnu && prec && !prec.err && !prec.cmp && !prec.img && !prec.appli && String(prec.c || "").length >= 150) {
        const um = c.m[c.m.length - 1];
        um.fichier = { ...d };
        JN.log("route", { via: "fichier_direct", fmt: d.fmt });
        dire(c, { p: "local", c: prec.c, ...(prec.equipe ? { equipe: prec.equipe } : {}) });
        try {
          artefactApres(c, c.m.length - 1, raw);
        } catch {}
        return;
      }
    }
    let web = "",
      webInfo = null,
      srcs = null,
      pageUrl = null,
      pageInfo = null,
      l = null,
      minDem = false,
      dec = null;
    await pret;
    if (
      (!st.vocal && c.mode !== "vocal") ||
      /\b(souviens|retiens|n'?oublie pas|note que|m[ée]morise|rappelle[- ]toi)\b/i.test(raw)
    )
      apprendre(raw); // 3.6.2 : en vocal, une phrase entendue au passage n'est pas un souvenir
    if (!att) {
      // Comparaison / duel : la même question à plusieurs IA, l'utilisateur choisit (son vote apprend au routeur)
      // 3.7.2 : « merci », « ok »… ne se comparent pas (3 IA pour une politesse : quota gaspillé)
      if (c.mode === "comparer" && !HL && !st.comparer && !estPetitePhrase(raw))
        st.comparer = c.cmp === "aveugle" ? "aveugle" : "ouvert";
      if (st.comparer && !HL) {
        const av = st.comparer === "aveugle";
        st.comparer = null;
        majModes();
        await faireComparaison(c, raw, tok, av, dec);
        return;
      }
      // Petites phrases et souvenirs : réponses toutes prêtes seulement en mode hors ligne ; sinon c'est l'IA qui répond (elle connaît les souvenirs).
      if (HL) {
        const mr = memRepondre(raw);
        if (mr) {
          JN.log("reponse", { via: "memoire", texte: mr });
          dire(c, { p: "local", c: mr });
          return;
        }
        const stk = smallTalk(raw, c.m.filter((x) => x.r === "ai").length > 0);
        if (stk) {
          JN.log("reponse", { via: "petite-phrase", texte: stk });
          nx.noterEchange(raw, stk);
          dire(c, { p: "local", c: stk });
          return;
        }
      }
      // Routine (« chaque matin, fais-moi… ») : enregistrée sur l'appareil, lancée toute seule chaque jour
      {
        const rt = ACT.analyserRoutine(raw);
        if (rt) {
          const l = routines(),
            r = {
              id: "rt" + Date.now().toString(36),
              ...rt,
              derniere: ACT.routineDue({ ...rt, derniere: "" }) ? ACT.jourCle() : "",
              d: Date.now(),
            };
          S.s("routines", [...l, r]);
          demanderNotifications();
          JN.log("routine", { a: "creation" });
          dire(c, {
            p: "local",
            c:
              "🔁 **Routine créée** : « " +
              rt.demande +
              " »\n\n" +
              ACT.decrireRoutine(r) +
              ". Je la lancerai toute seule quand tu ouvriras Onnaïa (une fois par jour), et je te préviendrai quand elle sera prête. Tu gères tes routines dans Réglages → Personnalisation.",
            routine: r.id,
          });
          return;
        }
      }
      // Action (mail, SMS, agenda, itinéraire, appel) : Onnaïa prépare, l'utilisateur valide dans ses propres applis
      // ROUTEUR PAR LE SENS : une décision (sorte d'IA, niveau, Internet, action) pour ce message ; sans elle, les anciennes règles.
      if (!HL && !st.horsLigne && navigator.onLine && !nx.forcerIA && !/https?:\/\//i.test(raw)) {
        const pr = c.m.filter((x) => x.r === "user").slice(-2, -1)[0];
        try {
          dec = await nx.decider(raw, { precedent: pr ? String(pr.c || "") : "" });
        } catch {
          dec = null;
        }
        if (dec)
          JN.log("decision", {
            cat: dec.cat,
            source: dec.source,
            ms: dec.ms,
            conf: dec.confiance != null ? +(+dec.confiance).toFixed(2) : null,
          });
      }
      const AD = dec && dec.action;
      {
        const a0 = !st.horsLigne && ACT.detecterAction(raw);
        // itinéraire et appel : toujours reconnus tels quels ; mail, SMS, agenda : seulement si le routeur est d'accord (ou absent)
        const ac =
          a0 &&
          (!dec ||
            ["itineraire", "appel"].includes(a0.type) ||
            (AD === "message" && ["mail", "sms"].includes(a0.type)) ||
            (AD === "agenda" && a0.type === "agenda"))
            ? a0
            : AD === "agenda" && ACT.actionExplicite(raw, "agenda")
              ? { type: "agenda" }
              : AD === "message" && ACT.actionExplicite(raw, "message")
                ? /\b(sms|texto)\b/.test(nm(raw))
                  ? { type: "sms", numero: "" }
                  : { type: "mail", destinataire: "" }
                : null; /* 3.6.3 (A-1, A-2) : le routeur seul ne suffit plus, la phrase doit le dire (« Traduis… », « Ok merci », « planning » ne déclenchent rien) */
        // 3.9.1 (grande simulation) : « Comment je fais pour envoyer une photo par mail ? » est une question, pas un mail à préparer
        const commentFaire =
          /^(?:et )?(?:comment|pourquoi|est[- ]ce que (?:je|on) (?:peux|peut|dois)|je (?:sais|vois) pas comment)\b|\bcomment (?:je|on|faire|fait|puis|peut)\b/.test(
            nm(raw),
          );
        if (ac && !(commentFaire && ["mail", "sms", "agenda"].includes(ac.type))) {
          await faireAction(c, ac, raw, tok);
          return;
        }
      }
      // Mini-appli : quiz, jeu, simulateur, outil… créé par l'IA, testé, puis utilisable dans la conversation
      {
        const AP = /^\s*\/(?:appli|app|miniappli)\b\s*/i,
          choisie = st.apBase ? trouverAppli(st.apBase) : null;
        st.apBase = null;
        const recents = c.m
            .slice(0, -1)
            .filter((x) => x.r === "ai" && !x.err)
            .slice(-2),
          derniere = [...recents].reverse().find((x) => x.appli) || null,
          mentionne = /\b(appli|application|jeu|quiz+|simulateur|calculatrice|calculateur|outil)\b/.test(
            nm(raw),
          );
        const baseA =
          choisie ||
          (derniere && MA.estModificationAppli(raw) ? derniere : null) ||
          (!AP.test(raw) && mentionne && MA.estModificationAppli(raw)
            ? [...c.m].reverse().find((x) => x.r === "ai" && x.appli)
            : null);
        if (st.horsLigne) {
        } else if (baseA && !AP.test(raw) && !(MA.estDemandeAppli(raw) && !MA.estModificationAppli(raw))) {
          await faireAppli(c, raw, tok, baseA);
          return;
        }
        // Le routeur seul ne suffit plus (journal : « Ok » et « Lance un dé » créaient une appli) : il faut une vraie demande de création,
        // ou un mot d'appli (jeu, quiz, simulateur…) avec une décision sûre du routeur.
        if (
          st.appli ||
          ((AP.test(raw) ||
            MA.estDemandeAppli(raw) ||
            (dec && AD === "appli" && mentionne && (dec.confiance == null || dec.confiance >= 0.6))) &&
            !DEMANDE_TEXTE_MEDIA.test(raw))
        ) {
          st.appli = false;
          majModes();
          await faireAppli(c, raw.replace(AP, "").trim() || raw, tok);
          return;
        }
      }
      // Vidéo et musique : par une clé perso qui sait le faire, sinon par Onnaïa elle-même (relais v18, 3.8.0)
      {
        const VID = VIDEO_RE,
          MUS = MUSIQUE_RE,
          ANIM = ANIM_RE;
        const imgJ = att && att.kind === "image",
          souci = SOUCI_MEDIA.test(nm(raw)),
          typeM =
            att && att.kind === "video"
              ? null
              : // « écris les paroles », « les paroles de… » : du texte ; « crée une chanson avec des paroles » : une musique (3.9.1)
                !/youtu|https?:\/\/|lyrics|texte d|(?<!\p{L})(?:[ée]cri[st]?|[ée]crire|r[ée]dige[rz]?|donne[rz]?|trouve[rz]?)(?!\p{L})[^.?!]{0,30}\bparoles\b|\bparoles (?:de|du|des)\b/iu.test(raw)
                ? VID.test(raw) || (AD === "video" && !souci) || (imgJ && ANIM.test(raw))
                  ? "video"
                  : !att && (MUS.test(raw) || (AD === "musique" && !souci))
                    ? "musique"
                    : null
                : null;
        if (typeM && !st.horsLigne && !DEMANDE_TEXTE_MEDIA.test(raw)) {
          JN.log("route", { via: typeM, photo: imgJ || undefined });
          let image = null;
          if (imgJ && typeM === "video") {
            try {
              image = att.file || (await (await fetch(att.img)).blob());
            } catch {}
          }
          proposerMedia(c, typeM, raw, image);
          return;
        }
      }
      const T0 = await needTools().catch(() => null);
      // 3.7.2 : « Rends l'image plus réaliste », « ajoute un chapeau » juste après une image : nouvelle version de CETTE image
      // (la modification est fusionnée avec sa description : le sujet n'est jamais perdu)
      if (!st.horsLigne && !att && estModifImage(raw) && !DEMANDE_TEXTE_MEDIA.test(raw)) {
        const derAI = [...c.m.slice(0, -1)].reverse().find((x) => x.r === "ai");
        if (derAI && derAI.img && !derAI.err && derAI.prompt) {
          JN.log("route", { via: "image_modif" });
          await genImage(c, raw, tok, { base: String(derAI.prompt) });
          return;
        }
      }
      const question =
        /\?\s*$/.test(raw) || /^\s*(qu.?est|que |quoi|qui |comment|pourquoi|est.?ce)/i.test(raw);
      if (
        T0 &&
        !st.horsLigne &&
        !att &&
        !DEMANDE_TEXTE_MEDIA.test(raw) &&
        (CREER_IMG.test(raw) ||
          (dec && AD === "image" && (dec.confiance == null || dec.confiance >= 0.5) && !question)) &&
        (dec
          ? AD === "image" || CREER_IMG.test(raw)
          : /image|photo|illustration|dessin|logo|affiche|portrait|paysage|visuel/i.test(raw))
      ) {
        const gp =
          T0.parseImageRequest(raw) ||
          (AD === "image"
            ? raw.replace(/^\s*(?:dessine|crée|cree|fais|génère|genere)(?:[- ]moi)?\s+/i, "").trim()
            : null);
        if (gp) {
          JN.log("route", { via: "image", prompt: gp });
          await genImage(c, gp, tok);
          return;
        }
      }
      const RQ = /^\s*recherche approfondie\s*[:,\-–]?\s*/i;
      const AUTO =
        !st.recherche &&
        !RQ.test(raw) &&
        raw.length < 300 &&
        !/\b(mon|ma|mes|notre|nos)\b/.test(nm(raw)) &&
        (/^(?:peux[- ]tu |pourrais[- ]tu |tu peux )?(?:fais|fait|faire|realise|mene|lance|effectue)(?:[- ]moi)? (?:une |des |un )?(?:recherches? (?:approfondie|complete|detaillee|poussee|sur|concernant)|rapport (?:complet |detaille )?sur|dossier (?:complet |detaille )?sur|etat des lieux|comparatif (?:complet |detaille )?(?:de|des|entre))/.test(
          nm(raw),
        ) ||
          /\brecherches? (?:approfondie|complete|detaillee|poussee)s?\b/.test(nm(raw)));
      // 3.8.0 : agents à plusieurs (mode de la conversation), avant les missions ; un simple échange garde une réponse normale
      if (!st.horsLigne && c.mode === "agents" && !AGT.tropSimple(raw) && navigator.onLine) {
        await travailEquipe(c, raw, tok, T0);
        return;
      }
      // Mission : « organise-moi un week-end à Lyon » → recherche, plan, budget, liste à cocher, en un dossier
      const MI = /^\s*mission\s*[:,\-–]?\s*/i;
      if (!st.horsLigne && (st.mission || MI.test(raw) || estMission(raw)) && !st.recherche) {
        st.mission = false;
        majModes();
        demanderNotifications();
        const qm = raw.replace(MI, "").trim() || raw,
          web =
            /\b(voyage|week[- ]?end|sejour|vacances|sortie|visite|road ?trip|itineraire|demenagement|mariage|evenement|concert|salon|ville|pays|region)\b/.test(
              nm(qm),
            );
        await rechercheApprofondie(c, qm, tok, web ? T0 : null, true);
        return;
      }
      // Journal 3.2 : mode recherche resté activé → « Rien » et « Ok » lançaient une recherche sur Internet. Un simple échange n'en lance pas.
      const banal =
        nm(raw).split(" ").length <= 3 &&
        (!dec ||
          /^(conversation|salutation|remerciement)$/.test(dec.cat || "") ||
          /^(ok|oui|non|rien|merci|d accord|super|cool|top|parfait|bien|ca va|salut|bonjour)\b/.test(
            nm(raw),
          ));
      const appro = (c.mode === "approfondi" || c.mode === "reflexion") && !banal,
        approWeb =
          appro &&
          (!!(dec && (dec.web || /^(actualite|recherche|comparatif)$/.test(dec.cat || ""))) ||
            /\b(actu\w*|aujourd hui|cette annee|20\d\d|champion\w*|vainqueur\w*|gagne\w*|derni\w+|recent\w*|prix|tarif|qui a gagne|resultats?|classement|compar\w+|meilleur\w* \w+ (?:pour|de)|avis|sources?|etude\w*|chiffres?|statistiques?)\b/.test(
              nm(raw),
            ));
      if (!st.horsLigne && ((st.recherche && !banal) || approWeb || RQ.test(raw) || AUTO) && T0) {
        if (AUTO) JN.log("recherche_auto", {}); // le mode reste activé jusqu'à ce qu'on le retire (étiquette ✕ ou menu Outils)
        if (!navigator.onLine) {
          dire(c, { p: "local", err: 1, c: "La recherche approfondie a besoin d'une connexion Internet." });
          return;
        }
        await rechercheApprofondie(c, raw.replace(RQ, "").trim() || raw, tok, T0);
        return;
      }
      // 3.9.5 : équipe d'agents déclenchée AUTOMATIQUEMENT d'après le message, pour une demande vraiment large et à
      // plusieurs facettes. Après les missions et la recherche (prioritaires) ; jamais à l'oral, hors ligne, dans un
      // mode dédié (Réflexion, Comparer…), ni si l'équipe est coupée en mode Expert (réglage « agents »).
      if (
        !st.horsLigne &&
        !st.vocal &&
        !st.recherche &&
        !c.mode &&
        navigator.onLine &&
        S.g("equipe", {}).agents !== false &&
        AGT.demandeEquipe(raw)
      ) {
        JN.log("agents_auto", {});
        await travailEquipe(c, raw, tok, T0);
        return;
      }
      const qr = raw
        .trim()
        .match(
          /^(?:(?:g[ée]n[èe]re|cr[ée]e|cr[ée]er|fais|donne)(?:[- ]moi)?\s+)?(?:un\s+)?(?:qr\s?code|code\s+qr)\s*(?:(?:pour|de|vers|avec|du|d'|de l'|des)\s*)?:?\s*([\s\S]{1,1200})$/i,
        );
      if (
        qr &&
        qr[1].trim() &&
        !/^(c.est quoi|comment|qu.est|[çc]a marche|fonctionne|explique)/i.test(qr[1].trim())
      ) {
        try {
          const url = await qrCode(qr[1].trim());
          const id = await IMG.garder(url);
          JN.log("reponse", { via: "qr" });
          dire(c, {
            p: "local",
            c:
              "🔳 Voici ton QR code pour : **" +
              qr[1].trim().replace(/[*_`]/g, "").slice(0, 200) +
              "**\n\nIl a été créé sur ton appareil. Touche 💾 pour l'enregistrer.",
            img: url,
            imgId: id || undefined,
          });
          return;
        } catch (x) {
          L("qr_error", { msg: String((x && x.message) || x).slice(0, 80) });
        }
      }
      // Ce qu’Onnaïa sait calculer ou trouver elle-même (météo, taux, heure, calcul…) : réponse directe en mode hors ligne ;
      // en mode normal, ces données exactes sont confiées à l'IA, qui rédige la réponse. Un minuteur passe par l'IA (outil),
      // le mot de passe reste créé sur l'appareil (il ne doit jamais transiter par un serveur).
      minDem = !HL && (dec ? AD === "minuteur" : MINUTEUR_RE.test(nm(raw)));
      // Mode IA : les fonctions locales ne répondent pas et ne glissent rien dans la demande (elles ne faussent jamais l'IA).
      // Exception : données EN LIGNE vérifiées (météo Open-Meteo, taux de change du jour) = comme une recherche web, elles aident l'IA.
      l = HL ? await local(raw) : null;
      var enLigneVerifie = null;
      if (!HL && !minDem) {
        const x = await local(raw);
        if (x && /^(🌤️ \*\*Météo|💱 \*\*\d)/.test(x)) enLigneVerifie = x;
      }
      if (l && (HL || /^🔐/.test(l))) {
        JN.log("reponse", { via: "local", texte: l });
        dire(c, { p: "local", c: l });
        return;
      }
      if (l && /^(Bonjour|Bonsoir|Avec plaisir)/.test(l)) l = null;
      if (l && /Source : Open-Meteo/.test(l))
        srcs = [{ t: "Open-Meteo (prévisions météo)", u: "https://open-meteo.com/" }];
      else if (l && /Frankfurter/.test(l))
        srcs = [{ t: "Banque centrale européenne (via Frankfurter)", u: "https://www.frankfurter.app/" }];
      pageUrl = T0 && !HL && cfV >= 3 ? T0.urlDans(raw) : null;
      if (pageUrl) {
        wait(/youtu\.?be/i.test(pageUrl) ? "Onnaïa regarde la vidéo (sous-titres)…" : "Onnaïa lit la page…");
        pageInfo = await T0.readPage(WORKER_URL, pageUrl);
        JN.log("lecture_page", {
          ok: !pageInfo.erreur,
          h: (() => {
            try {
              return new URL(pageUrl).host;
            } catch {
              return "";
            }
          })(),
          msg: pageInfo.erreur || "",
        });
        if (pageInfo.erreur) {
          dire(c, {
            p: "local",
            err: 1,
            c: /youtu\.?be/i.test(pageUrl)
              ? "Je n'ai pas pu lire cette vidéo (" +
                pageInfo.erreur +
                "). Si elle est publique, réessaie dans un instant."
              : "Je n'ai pas pu lire cette page (" +
                pageInfo.erreur +
                "). Vérifie l'adresse ou copie-colle le texte qui t'intéresse.",
          });
          return;
        }
        srcs = [{ t: pageInfo.titre || pageUrl, u: pageInfo.url || pageUrl }];
        if (pageInfo.video && !pageInfo.transcription) {
          JN.log("video_sans_soustitres", {});
          dire(c, {
            p: "local",
            src: srcs,
            c:
              "Je n'ai pas pu lire les sous-titres de la vidéo **« " +
              String(pageInfo.titre || "").replace(/[*_`]/g, "") +
              " »** : soit elle n'en a pas, soit YouTube a refusé de les donner. Je préfère ne pas la résumer plutôt que d'inventer son contenu.\n\nPour un vrai résumé : sur YouTube, touche **⋯** (ou « …plus » sous la description) → **Afficher la transcription**, copie le texte et colle-le ici.",
          });
          return;
        }
      }
      const calc = /(\d\s*[x×*+\/÷-]\s*\d)|combien (font|fait|ca fait)|^calcul/.test(nm(raw));
      const webOk = !!cfCaps.web;
      // Question de suite (« et lui ? », « son âge ? ») : seule l'IA sait de qui on parle ; elle lancera elle-même la bonne recherche.
      const suite =
        c.m.filter((x) => x.r === "ai").length > 0 &&
        (/^(et|mais|alors|du coup|ok et|d accord et)\b/.test(nm(raw)) ||
          (/\b(il|elle|ils|elles|lui|leur|son|sa|ses|ce|cette|ces|ca|cela|celui|celle|le meme|la meme)\b/.test(
            nm(raw),
          ) &&
            nm(raw).split(" ").length <= 9));
      if (
        !pageInfo &&
        !suite &&
        !HL &&
        T0 &&
        !calc &&
        !l &&
        (dec
          ? dec.web || T0.needsWeb(raw)
          : T0.isFactual(raw) || (T0.estFrais && T0.estFrais(raw)) || (webOk && T0.needsWeb(raw)))
      ) {
        wait("Onnaïa cherche sur Internet…");
        try {
          if (webOk) audCompte("web");
          let rq = [];
          if (webOk && dec && dec.web && !st.vocal) {
            try {
              const cx = contexteSujet(c);
              rq = await Promise.race([
                nx.sousRequetes(raw, 2, cx),
                new Promise((r) => setTimeout(() => r([]), 5000)),
              ]);
            } catch {
              rq = [];
            }
            rq = (rq || []).filter((x) => norm(x) !== norm(raw));
          }
          webInfo = await T0.searchWeb(raw, {
            timeout: 6000,
            workerUrl: WORKER_URL,
            workerWebOk: webOk,
            requetes: rq,
            lire: webOk ? 3 : 0,
          });
          if (webInfo.found && webInfo.sources.length) srcs = webInfo.sources;
          JN.log("recherche_web", {
            q: raw,
            wikipedia: !!webInfo.wiki,
            web: webInfo.web.length,
            duckduckgo: !!webInfo.ddg,
            erreurs: webInfo.erreurs,
            wiki: webInfo.wiki && webInfo.wiki.title,
          });
          if (webInfo.found) web = webInfo.context;
        } catch (e) {
          JN.log("recherche_web_erreur", { msg: String((e && e.message) || e) });
        }
      }
    }
    let fichier = null,
      texte = raw;
    if (pageInfo && pageInfo.texte) {
      const cp = compresser({
        name: pageInfo.video ? "video.txt" : "page.txt",
        text: pageInfo.texte,
        question: raw,
        budget: pageInfo.video ? 7000 : 6500,
      });
      fichier = { name: pageInfo.titre || pageUrl, text: cp.text };
      texte = raw.replace(pageUrl, "").trim() || "Résume cette page en points clés.";
      JN.log("compression", { methode: cp.methode, avant: cp.avant, apres: cp.apres });
    }
    // 3.9.1 : photo jointe + « anime cette photo » / « fais-en une vidéo » → vidéo d’Onnaïa qui part de la photo
    // (grande simulation : la règle n'était vérifiée que sans fichier joint, la photo partait en description)
    if (
      att &&
      att.kind === "image" &&
      !st.horsLigne &&
      !/youtu|https?:\/\/|paroles|lyrics/i.test(raw) &&
      (ANIM_RE.test(raw) || VIDEO_RE.test(raw) || /\b(en|une) vid[ée]o\b/i.test(raw))
    ) {
      JN.log("route", { via: "video", photo: true });
      let image = null;
      try {
        image = att.file || (await (await fetch(att.img)).blob());
      } catch {}
      proposerMedia(c, "video", raw, image);
      return;
    }
    if (att && att.kind === "image" && (retoucheDispo() || recreationDispo()) && RETOUCHE_RE.test(nm(raw))) {
      JN.log("route", { via: "retouche" });
      await retoucheIA(c, att, raw, tok);
      return;
    }
    // 3.9.1 : vidéo jointe + « ajoute le bruit de la pluie » → Onnaïa crée la bande son, l'image ne change pas
    if (att && att.kind === "video" && att.file && !st.horsLigne && demandeSonVideo(nm(raw)) && sonDispo()) {
      JN.log("route", { via: "ajout_son" });
      ajouterSonVideo(c, att, raw);
      return;
    }
    if (att && att.kind === "video" && att.file && att.file.size < 18e6 && !st.horsLigne) {
      // Une clé qui sait regarder une vidéo entière (images ET son) : Gemini (Flash/Pro) ou Cosmos Reason. Sinon, méthode des images clés.
      const vv = [];
      for (const p of peut("byok") ? st.perso || [] : []) {
        if (!p || p.actif === false || !p.apiKey) continue;
        const gm = /generativelanguage/.test(p.url || "") ? modeleVideoGoogle(p.ids || []) : null;
        if (gm) vv.push({ p, m: gm });
        for (const m of modelesParFonction(p.ids || []).comprehensionVideo.slice(0, 1)) vv.push({ p, m });
      }
      for (const { p, m } of vv) {
        const k = cleSpe(p, "comprehensionVideo", m);
        if (pauseActive(k)) continue;
        const t0 = Date.now();
        wait("Onnaïa regarde toute la vidéo (images et son) avec ta clé " + p.nom + "…");
        try {
          const rep = await comprendreVideoPerso({
            url: p.url,
            apiKey: p.apiKey,
            model: m,
            fichier: att.file,
            question: raw || "Décris cette vidéo.",
            fetchFn: (...x) => fetch(...x),
          });
          if (!vivant(tok)) return;
          reussiSpe(k);
          JN.log("video_comprise", { nom: p.nom, modele: m, ms: Date.now() - t0 });
          dire(c, {
            p: "local",
            c: rep + "\n\n_Vidéo regardée en entier par ta clé " + p.nom + " (" + m + ")._",
          });
          return;
        } catch (e) {
          pauseSpe(k, e);
          JN.log("video_comprise", {
            nom: p.nom,
            modele: m,
            ok: false,
            msg: String((e && e.message) || e).slice(0, 120),
          });
        }
      }
    }
    if (att && att.kind === "video" && !att.img) {
      // Images de la vidéo illisibles sur l'appareil et aucune clé n'a pu la regarder entière : sans images, on ne « devine » pas.
      // Seule exception : une question sur ce qui est DIT (la bande son suffit).
      const surLeSon =
        /\b(dit|disent|dis|parle|parlent|raconte|paroles?|entend\w*|transcri\w*|son|audio|chant\w*|musique|voix)\b/.test(
          nm(raw),
        );
      if (!(surLeSon && att.text)) {
        dire(c, {
          p: "local",
          err: 1,
          c:
            "Je n'arrive pas à lire les images de cette vidéo sur ton appareil et aucune de tes clés n'a pu la regarder en entier. Sans les images, je préfère ne pas deviner. Essaie une vidéo plus courte (moins de 18 Mo), ou ajoute une clé Google Gemini, qui sait regarder une vidéo entière." +
            (att.text ? " Je peux en revanche te dire ce qui y est dit : demande-le-moi." : ""),
        });
        return;
      }
      texte =
        raw +
        "\n\n[Vidéo « " +
        att.name +
        " » : seule la bande son est disponible. Transcription : « " +
        compresser({ name: "audio.txt", text: att.text, question: raw, budget: 4000 }).text +
        " »]";
      fichier = null;
    } else if (att && att.kind === "video") {
      // Vidéo : la mosaïque d'images clés va à une IA qui voit, avec la transcription de la bande son.
      const dur = att.duree
        ? Math.floor(att.duree / 60) + " min " + String(Math.round(att.duree % 60)).padStart(2, "0") + " s"
        : "";
      texte =
        raw +
        "\n\n[Vidéo « " +
        att.name +
        " »" +
        (dur ? " (" + dur + ")" : "") +
        " : l'image jointe est une mosaïque de 6 images clés, dans l'ordre chronologique (le temps est indiqué sur chacune)." +
        (att.text
          ? " Transcription de la bande son : « " +
            compresser({ name: "audio.txt", text: att.text, question: raw, budget: 3000 }).text +
            " »"
          : " Pas de parole détectée dans la bande son.") +
        "]";
      wait("Onnaïa regarde la vidéo…");
      fichier = { name: att.name, kind: "image", text: "", img: att.img };
    }
    if (att && att.kind !== "image" && att.kind !== "video") {
      const large =
        /\b(resume|synthese|analyse|explique|traduis|corrige|relis|detaille|tout|entier|complet)\w*/.test(
          nm(raw),
        );
      const cp = compresser({
        name: att.name,
        text: String(att.text || ""),
        question: raw,
        budget: large ? 6000 : 3500,
      });
      fichier = { name: att.name, text: cp.text };
      JN.log("compression", { fichier: att.name, avant: cp.avant, apres: cp.apres, methode: cp.methode });
      if (att.donnee) {
        const nd = nomData(att.name);
        donnees(c).set(nd, att.donnee);
        texte =
          raw +
          "\n\n[Le fichier complet est aussi disponible pour Python à l'emplacement /data/" +
          nd +
          ". Pour des calculs, statistiques, tris ou graphiques sur ces données, écris un code Python complet (pandas, matplotlib) qui lit ce fichier : il sera exécuté sur l'appareil de l'utilisateur et le résultat affiché sous le code.]";
      }
    }
    if (att && att.kind === "image") {
      wait("Onnaïa regarde l'image…");
      fichier = { name: att.name, kind: "image", text: "", img: att.img };
    }
    {
      const dF = TL && TL.demandeDeFichier && TL.demandeDeFichier(raw);
      if (dF && dF.fmt)
        texte +=
          "\n\n[Onnaïa crée elle-même le fichier (" +
          dF.fmt +
          ") à partir de ta réponse et le propose au téléchargement : écris directement le contenu complet du document (titres, listes, tableaux en Markdown), sans phrase d'introduction et sans dire que tu ne peux pas créer de fichier.]";
    }
    /* 3.7 : MÉTIER + OUTIL choisis automatiquement (jamais pour une petite phrase, ni à l'oral) ; consignes envoyées seulement ici.
       3.9.5 : rejoués à CHAQUE message d'après ce message ; une relance (« en anglais », « plus court »…) prolonge l'équipe
       du tour précédent au lieu de la perdre. Les connecteurs utiles (vrais liens, sur demande) sont choisis en même temps. */
    {
      let eq = null;
      const regEq = S.g("equipe", {});
      try {
        if (!st.vocal && !HL) {
          const derAi = [...c.m].reverse().find((mm) => mm && mm.r === "ai");
          const precedent =
            derAi && derAi.equipe
              ? { skillId: derAi.equipe.si, metierId: derAi.equipe.mi, parUtilisateur: !!derAi.equipe.u }
              : null;
          eq = MET.choisirEquipe(raw, {
            assistant: st.asChoisi,
            assistants: [...ASSISTANTS, ...assistantsPerso()],
            reglages: regEq,
            image: !!(att && att.kind === "image"),
            precedent,
          });
        }
      } catch {
        eq = null;
      }
      st.equipe = eq;
      nx.skill = eq ? { consignes: MET.consigneSkill(eq.skill), artefact: !!eq.skill.artefact } : null;
      if (eq && !eq.parUtilisateur && !nx.assistant) {
        nx.assistant = eq.metier;
        nx.assistantAuto = true;
      }
      if (eq) JN.log("equipe", { metier: eq.metier.id, skill: eq.skill.id, auto: !eq.parUtilisateur, suite: !!eq.suite });
      // Connecteurs : services externes (vrais liens) proposés uniquement quand la personne en a besoin.
      let liens = [];
      try {
        if (!st.vocal) liens = choisirConnecteurs(raw, { reglages: regEq });
      } catch {
        liens = [];
      }
      st.liens = liens && liens.length ? liens : null;
      if (st.liens) {
        JN.log("connecteurs", { ids: st.liens.map((x) => x.id) });
        texte +=
          "\n\n[ONNAÏA affiche sous ta réponse le lien officiel vérifié vers : " +
          st.liens.map((x) => x.nom).join(", ") +
          ". Si c'est utile tu peux y renvoyer en une courte phrase (« le lien officiel est juste en dessous »), sans jamais recopier ni inventer d'adresse Internet.]";
      }
    }
    const t1 = Date.now();
    definirLASTVIA(null);
    const reflexionOn =
      (!!st.reflexion || c.mode === "approfondi" || c.mode === "reflexion") &&
      !(nm(raw).split(" ").length <= 3 && (!dec || dec.cat === "conversation"));
    if (reflexionOn) wait("Mode Réflexion : plusieurs IA travaillent…");
    st.flux = "";
    let r = await nx.recevoirAutonome({
      texte,
      fichier,
      enLigne: !HL,
      contexteWeb: web,
      indice: enLigneVerifie || "",
      sansLocal: !HL,
      decision: dec || undefined,
      onToken: fluxRecevoir(tok),
      reflexion: reflexionOn,
    });
    st.flux = "";

    // Minuteur demandé et aucune IA joignable : l'appli le lance quand même (c'est une action demandée, pas une réponse inventée).
    if (r.panne && !HL && minDem && vivant(tok)) {
      const l2 = await local(raw);
      if (l2) {
        JN.log("reponse", { via: "local-secours", texte: l2 });
        dire(c, { p: "local", c: l2 });
        return;
      }
    }
    if (att && att.kind === "video" && r.panne && att.text && vivant(tok)) {
      // Aucune IA de vision : on répond à partir de la bande son seule, en le disant.
      r = await nx.recevoirAutonome({
        texte: raw + "\n\n(Seule la bande son de la vidéo est disponible, pas les images.)",
        fichier: {
          name: att.name + " (bande son)",
          text: compresser({ name: "audio.txt", text: att.text, question: raw, budget: 4000 }).text,
        },
        enLigne: navigator.onLine,
        onToken: fluxRecevoir(tok),
      });
      st.flux = "";
    }
    if (att && att.kind === "image" && r.panne && vivant(tok)) {
      // Aucune IA ne peut voir l'image : on lit le texte qu'elle contient (gratuit, local), sans jamais inventer.
      let txt = "";
      try {
        const T = await needTools();
        wait("Lecture du texte de l'image…");
        txt = await T.ocrImage(att.file || att.img, (p) => wait("Lecture du texte… " + p));
      } catch (e) {
        L("ocr_error", { msg: String((e && e.message) || e).slice(0, 120) });
      }
      if (!texteLisible(txt)) {
        dire(c, {
          p: "local",
          err: 1,
          pbtn: !puterOK ? 1 : 0,
          c:
            "Je n'arrive pas à analyser cette image pour le moment : aucune IA capable de voir les images n'est disponible" +
            (puterOK ? "" : " (le bouton ci-dessous en débloque gratuitement)") +
            " et je n'y trouve pas de texte lisible. Réessaie plus tard.",
        });
        return;
      }
      r = await nx.recevoirAutonome({
        texte: raw + "\n\n(Je ne peux pas voir l'image, seulement le texte qu'elle contient.)",
        fichier: {
          name: att.name + " (texte lu)",
          text: compresser({ name: att.name, text: txt, question: raw, budget: 2000 }).text,
        },
        enLigne: navigator.onLine,
      });
    }
    if (r.panne && webInfo && webInfo.found && vivant(tok)) {
      // Plus aucune IA : on répond honnêtement avec ce que Wikipédia / DuckDuckGo ont trouvé, sans rien inventer.
      const p = [];
      if (webInfo.wiki) p.push("**" + webInfo.wiki.title + "** (Wikipédia) : " + webInfo.wiki.text);
      if (webInfo.ddg)
        p.push(
          webInfo.ddg.text +
            (webInfo.ddg.source ? " (Source : " + webInfo.ddg.source + ")" : " (Source : DuckDuckGo)"),
        );
      if (p.length) r = {
        ...r,
        texte:
          "Les IA sont momentanément indisponibles, mais voici ce que j'ai trouvé :\n\n" + p.join("\n\n"),
        panne: false,
        chemin: "web-sources",
      };
      JN.log("reponse", { via: "web-sources" });
    }
    // 3.7.2 : le refus tout fait de certaines IA arrive en anglais (« I'm sorry, but I can't help with that. ») : on le dit en français
    if (r && typeof r.texte === "string" && /^\s*I(?:['’]m| am) sorry,? (?:but )?I (?:can['’]t|cannot|won['’]t) (?:help|assist|comply)[^\n]{0,40}$/i.test(r.texte))
      r = { ...r, texte: "Désolé, je ne peux pas t'aider avec ça." };
    syncRate();
    S.s("memoires", nx.memoires);
    JN.log("resultat_corps", {
      chemin: r.chemin,
      intent: r.intent,
      bloque: r.bloque,
      champs: Object.keys(r),
      ms: Date.now() - t1,
      texte: r.texte,
    });
    if (!vivant(tok)) return;
    if (r.souvenirsGardes > 0) {
      S.s("memoires", nx.memoires);
      JN.log("memoire_ajout", { via: "ia", n: r.souvenirsGardes });
    } else if (r.souvenirs && r.souvenirs.length) JN.log("souvenir_refuse", { n: r.souvenirs.length });
    if (r.outils && r.outils.length && !r.panne) {
      if (await executerOutils(c, r, raw, tok)) return;
    }
    if (!srcs && r.sources && r.sources.length) srcs = r.sources;
    const loc = /^pharmacie-(local|sacoche)$/.test(r.chemin || ""),
      err = !!r.bloque || /panne|quota|hors-ligne|refuse|invalide|nez-|fermee|vide/.test(r.chemin || "");
    // 3.9.0 : limite du jour d’Onnaïa atteinte pendant cette demande : on le dit simplement (et comment continuer)
    const qn = err && !loc ? quotaDepuis(debutDemande) : null;
    // 3.9.1 : limite de messages atteinte → Onnaïa continue en mode Local (sans IA) jusqu'au lendemain, et le dit
    const passeLocal = !!(qn && qn.type === "message" && localQuota());
    dire(c, {
      p: loc ? "local" : "onnaia",
      c: qn ? messageQuota(qn, puterOK) + (passeLocal ? TEXTE_LOCAL_QUOTA : "") : r.texte,
      err: err ? 1 : 0,
      ...(err && !puterOK && !loc ? { pbtn: 1 } : {}),
      ...(qn && qn.compte && !qn.complet ? { cpt: 1 } : {}),
      ...(!loc && !err && (LASTVIA || r.cache) ? { via: LASTVIA || "cache" } : {}),
      ...(r.reflexion ? { reflexion: 1 } : {}),
      ...(r.cache ? { cache: 1 } : {}),
      ...(!err && srcs && srcs.length ? { src: srcs.slice(0, 6) } : {}),
      ...(!loc && !err
        ? {
            ms: Date.now() - t1,
            ia: LASTVIA || undefined,
            fn: (dec && dec.f) || r.fonctionnalite || undefined,
            trace: r.trace || undefined,
            dcat: dec ? dec.cat : undefined,
          }
        : {}),
      ...(!err && r.choix && r.choix.length ? { choix: r.choix } : {}),
      ...(err && (r.chemin === "pharmacie-fermee" || r.kind === "network" || !navigator.onLine)
        ? { reseau: 1 }
        : {}),
    });
    if (!err && !loc && (st.equipe || st.liens)) {
      const m2 = c.m[c.m.length - 1],
        q = st.equipe;
      if (m2 && m2.r === "ai" && !m2.err) {
        if (q)
          m2.equipe = {
            m: q.metier.nom,
            mi: q.metier.id,
            par: MET.parQui(q.metier),
            s: q.skill.nom,
            si: q.skill.id,
            ...(q.parUtilisateur ? { u: 1 } : {}),
          };
        if (st.liens) m2.liens = st.liens; // connecteurs : vrais liens vérifiés (jamais inventés)
        save();
        render();
      }
    }
    if (!err && !loc)
      try {
        artefactApres(c, c.m.length - 1, raw);
      } catch (e) {
        L("artefact_erreur", { msg: String((e && e.message) || e).slice(0, 160) });
      }
    if (!err && !st.routineEnCours)
      notifier(
        "Onnaïa a répondu",
        String(r.texte || "")
          .replace(/[*#_`>|]/g, "")
          .slice(0, 140),
      );
    if (!err && vivant(tok)) {
      const bl = blocsCode(r.texte),
        b = bl.findIndex((x) => EXE.langageExecutable(x.lg) === "python");
      if (
        b >= 0 &&
        ((att && att.donnee) ||
          (donnees(c).size &&
            /\b(analyse|graphique|courbe|diagramme|histogramme|statistique|moyenne|tableau|donnees)\w*/.test(
              nm(raw),
            )) ||
          /\b(execute|lance|fais tourner|teste|simule|trace)\w*|\bcode python\b.*\b(calcul|affiche)/.test(
            nm(raw),
          ))
      )
        executerBloc(c, c.m.length - 1, b);
    }
  } catch (e) {
    L("send_error", { msg: String((e && e.message) || e), pile: String((e && e.stack) || "").slice(0, 600) });
    dire(c, {
      p: "local",
      err: 1,
      c: "Un problème inattendu m'a empêché de répondre. Réessaie ; si cela recommence, signale-le dans Réglages → Aide et contact.",
    });
  } finally {
    const ici = TACHES.has(tok) && TACHES.get(tok).c === st.cur;
    finirTache(tok);
    nx.forcerIA = null;
    if (ici || !tacheAffichee()) {
      $("#sb").innerHTML = st.busy ? IC_STOP : IC_SEND;
      updSb();
      render();
    }
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherEnvoi() {
  $("#sb").onclick = () => send();
}
