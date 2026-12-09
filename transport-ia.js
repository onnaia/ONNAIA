// transport-ia.js — Les « jambes » : transport générique vers une IA (délais, streaming, taille
// maximale d'une demande, recollage d'une réponse coupée).
import { classifierErreur, classifierLivraison, texteErreur } from "./erreurs-livraison.js";

// ---------- 8. JAMBES — transport générique vers une fonctionnalité ----------
// Délais : une IA qui diffuse sa réponse (streaming) doit envoyer son premier mot avant « timeoutMs », puis ne jamais rester muette
// plus de 30 s. Une IA sans streaming a jusqu'à 60 s pour répondre en entier (les longues réponses ne sont plus coupées).
// Recolle une réponse et sa suite : sans espace si le mot était coupé, avec un espace sinon.
export function recoller(a, b) {
  a = String(a || "");
  b = String(b || "");
  if (!a) return b;
  if (!b) return a;
  if (/\s$/.test(a) || /^\s/.test(b)) return a + b;
  if (/[\p{L}\p{N}]$/u.test(a) && /^[\p{Ll}\p{N}]/u.test(b)) return a + b; // mot coupé en plein milieu
  return a + (/^[.,;:!?)\]»]/.test(b) ? "" : " ") + b;
}

/** Nombre approximatif de jetons du texte d'une liste de messages (les images ne comptent pas). */
export function estimerJetons(messages) {
  let n = 0;
  for (const m of messages || []) {
    const c = m && m.content;
    if (typeof c === "string") n += c.length;
    else if (Array.isArray(c))
      for (const p of c) if (p && p.type === "text") n += String(p.text || "").length;
  }
  return Math.ceil(n / 3.3);
}

// Fournisseurs dont l'offre gratuite limite la taille d'une demande (jetons par minute) : Groq, 8 000 jetons, marge comprise.
export const limiteEntree = (urlOuFournisseur) =>
  /groq/i.test(String(urlOuFournisseur || "")) ? 7000 : null;

export async function appelerFonctionnalite({
  fonctionnalite,
  messages,
  transport,
  timeoutMs = 15000,
  maxEssais = 2,
  onToken = null,
  signal = null,
  genre = null, // 3.9.3 : « fond » pour une petite tâche interne (comptée à part par le relais)
}) {
  if (typeof transport !== "function") {
    const e = new Error("Transport non configuré : branchement vers les IA externes manquant");
    e.status = 0;
    e.kind = "transport_missing";
    throw e;
  }
  let lastErr = null;
  for (let essai = 1; essai <= maxEssais; essai++) {
    const debut = Date.now();
    const ctrl = new AbortController();
    if (genre) ctrl.signal.onnaiaGenre = genre; // lu par l'en-tête du relais (compte.js)
    let annuleExt = false;
    if (signal) {
      if (signal.aborted) {
        const e = new Error("Arrêtée : une autre IA a répondu");
        e.kind = "annule";
        e.status = 0;
        throw e;
      }
      signal.addEventListener(
        "abort",
        () => {
          annuleExt = true;
          ctrl.abort();
        },
        { once: true },
      );
    }
    let recu = false,
      timer = setTimeout(
        () => ctrl.abort(),
        transport.stream && onToken ? timeoutMs : Math.max(timeoutMs, 60000),
      );
    const relancer = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => ctrl.abort(), ms);
    };
    try {
      const tok = onToken
        ? (t) => {
            if (ctrl.signal.aborted) return;
            recu = true;
            relancer(30000);
            try {
              onToken(t);
            } catch {}
          }
        : null;
      const res = await transport({
        fonctionnalite,
        messages,
        signal: ctrl.signal,
        ...(tok ? { onToken: tok } : {}),
      });
      if (ctrl.signal.aborted) throw Object.assign(new Error("Délai dépassé"), { name: "AbortError" });
      let texte = res?.texte ?? res?.text ?? res?.content ?? "";
      let finish = res?.finishReason ?? res?.finish_reason ?? "";
      // Une longue réponse coupée par la limite de longueur : Onnaïa demande elle-même la suite (une fois) et recolle les morceaux.
      // Si la suite échoue ou est encore coupée, la réponse est gardée avec la façon d'obtenir la suite.
      if ((finish === "length" || finish === "max_tokens") && String(texte).trim().length > 200) {
        const debutTexte = String(texte);
        try {
          relancer(60000);
          const tok2 = onToken
            ? (t) => {
                if (ctrl.signal.aborted) return;
                relancer(30000);
                try {
                  onToken(recoller(debutTexte, t));
                } catch {}
              }
            : null;
          const suite = await transport({
            fonctionnalite,
            messages: [
              ...messages,
              { role: "assistant", content: debutTexte },
              {
                role: "user",
                content: "Continue exactement là où tu t'es arrêté, sans rien répéter et sans introduction.",
              },
            ],
            signal: ctrl.signal,
            ...(tok2 ? { onToken: tok2 } : {}),
          });
          const t2 = String(suite?.texte ?? suite?.text ?? "");
          if (!t2.trim()) throw new Error("suite vide");
          texte = recoller(debutTexte, t2);
          finish = suite?.finishReason ?? suite?.finish_reason ?? "stop";
        } catch {
          texte = debutTexte;
        }
        if (finish === "length" || finish === "max_tokens" || texte === debutTexte) {
          texte =
            String(texte).trimEnd() +
            "\n\n_(Réponse interrompue car trop longue : écris « continue » pour la suite.)_";
        }
        finish = "stop";
      }
      const liv = classifierLivraison({ texte, finishReason: finish });
      if (!liv.ok) {
        const e = new Error(
          liv.kind === "empty"
            ? "Réponse vide"
            : liv.kind === "truncated"
              ? "Réponse coupée"
              : liv.message
                ? "crédit épuisé : " + liv.message
                : "Livraison invalide",
        );
        e.status = 0;
        e.kind = liv.kind;
        throw e;
      }
      return { ok: true, texte, essais: essai, dureeMs: Date.now() - debut, fonctionnalite };
    } catch (e) {
      if (annuleExt) {
        const ae = new Error("Arrêtée : une autre IA a répondu");
        ae.kind = "annule";
        ae.status = 0;
        throw ae;
      }
      if (e?.name === "AbortError") {
        const te = new Error("Délai dépassé");
        te.status = 408;
        te.kind = "timeout";
        e = te;
      }
      const cls = classifierErreur(e);
      lastErr = { ...cls, message: texteErreur(e) || String(e), status: cls.status };
      // On ne réessaie que réseau / délai, jamais auth / quota / vide / coupé, ni une réponse déjà commencée
      if (recu || !["network", "timeout"].includes(cls.kind) || essai === maxEssais) break;
    } finally {
      clearTimeout(timer);
    }
  }
  const e = new Error(lastErr?.message || "Échec appel");
  e.status = lastErr?.status || 0;
  e.kind = lastErr?.kind || "unknown";
  throw e;
}
