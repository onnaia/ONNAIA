// erreurs-livraison.js — Le système « immunitaire » : lit et classe les erreurs et les réponses
// fausses (surcharge, crédit épuisé, panne) et écrit le message honnête pour l'utilisateur.

// ---------- 5. IMMUNITAIRE — livraison seulement ----------
// Texte d'une erreur, quel que soit son format (Error, chaîne, ou objet Puter {error:{code,message}}).
export function texteErreur(err) {
  if (err == null) return "";
  if (typeof err === "string") return err;
  const parts = [
    err.message,
    err.error && err.error.message,
    err.error && err.error.code,
    typeof err.error === "string" ? err.error : "",
    err.code,
    err.reason,
  ].filter((x) => typeof x === "string" && x);
  return parts.length ? parts.join(" ") : "";
}

// Modèle momentanément saturé (pas une panne du fournisseur) : 503 / 529 ou message explicite.
export function estSurcharge(cls, msg) {
  if (cls && (cls.kind === "quota" || cls.kind === "auth" || cls.status === 429)) return false;
  return (
    /high demand|overloaded|over capacity|currently unavailable|temporarily unavailable/i.test(
      String(msg || ""),
    ) ||
    (!!cls && (cls.status === 503 || cls.status === 529))
  );
}

export function classifierErreur(err) {
  if (
    err?.kind &&
    // 3.9.0 : « quota_onnaia » (limite du jour d’Onnaïa) et « compte_bloque » viennent du relais : gardés tels quels
    [
      "auth",
      "quota",
      "timeout",
      "network",
      "transport_missing",
      "empty",
      "truncated",
      "unknown",
      "quota_onnaia",
      "compte_bloque",
    ].includes(
      err.kind,
    )
  )
    return { kind: err.kind, status: err.status || 0 };
  const msg = texteErreur(err);
  const status = err?.status || err?.error?.status || 0;
  const low = msg.toLowerCase();
  if (/transport|non configure|not configured|pas configure/.test(low))
    return { kind: "transport_missing", status };
  if (status === 401 || status === 403 || /unauthorized|non autoris|api key|cle/i.test(msg))
    return { kind: "auth", status };
  if (
    status === 429 ||
    status === 402 ||
    /quota|rate limit|trop de requetes|insufficient|credit|crédit|funds|balance|allowance|usage.?limit/i.test(
      msg,
    )
  )
    return { kind: "quota", status };
  if (status === 408 || /timeout|delai depasse|delai|timed out|trop long/i.test(low))
    return { kind: "timeout", status };
  if (status === 0 || /failed to fetch|network|reseau|injoignable|load failed/i.test(low))
    return { kind: "network", status };
  return { kind: "unknown", status };
}

// Certains fournisseurs renvoient « recharge ton solde » COMME UNE RÉPONSE normale : c'est une panne de crédit, jamais une réponse.
export const FACTURATION =
  /(needs? a paid balance|top[- ]?up|insufficient (?:balance|credits?|funds)|add (?:usage )?credits|purchase pre-?paid credits|payment method is required|out of credits|no credits? (?:left|remaining)|quota (?:exceeded|épuisé)|recharge(?:z|r)? (?:ton|votre) (?:solde|compte))/i;

export const estFacturation = (t) => {
  const s = String(t || "");
  return s.length < 600 && FACTURATION.test(s);
};

export function classifierLivraison({ texte, finishReason, error }) {
  if (error) {
    const c = classifierErreur(error);
    return { ok: false, kind: c.kind, status: c.status };
  }
  if (!texte || !String(texte).trim()) return { ok: false, kind: "empty", status: 0 };
  if (estFacturation(texte))
    return { ok: false, kind: "quota", status: 402, message: String(texte).slice(0, 200) };
  if (finishReason === "length" || finishReason === "max_tokens")
    return { ok: false, kind: "truncated", status: 0 };
  return { ok: true, kind: "ok", status: 200 };
}

export function messagePanne(kind) {
  const map = {
    transport_missing:
      "Je ne peux pas répondre pour le moment : le service est momentanément indisponible. Réessaie dans un instant.",
    auth: "Je ne peux pas utiliser cette IA pour le moment (clé refusée ou expirée). Vérifie ta clé dans Réglages, ou réessaie plus tard.",
    quota: "Beaucoup de monde utilise Onnaïa en ce moment. Réessaie dans quelques minutes.",
    timeout: "La réponse met trop de temps à arriver. Réessaie : je tenterai une autre IA.",
    network: "Je n'arrive pas à joindre le service. Vérifie ta connexion Internet, puis réessaie.",
    empty: "Je n'ai pas obtenu de réponse cette fois-ci. Réessaie : je tenterai une autre IA.",
    truncated: "La réponse a été coupée en plein milieu. Réessaie, je redemanderai en entier.",
    unknown: "Je n'ai pas pu répondre cette fois-ci. Réessaie dans un instant.",
  };
  return map[kind] || map.unknown;
}
