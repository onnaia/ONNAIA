// puter.js — Puter (IA gratuites connectées au compte de l'utilisateur) : silence des erreurs,
// appels, crédit restant, connexion voulue.
import * as JN from "./journal.js";
import { centrerAccueil, puterVisible } from "./accueil.js";
import { $, S, st, toast } from "./etat.js";
import { puterOK } from "./moteur-ia.js";

// ---------- Puter : aucune fenêtre d'erreur, aucune attente ----------
// Toute erreur Puter est écrite dans le journal, jamais montrée. Un appel Puter ne dure jamais plus de 15 s,
// et dès que Puter n'a plus de crédit ou de connexion, Onnaïa l'écarte (voir annuaire.signalerEchec) au lieu de le réessayer.
const WO = window.open.bind(window);

let puterBg = 0,
  puterSignIn = false;

export const limite = (p, ms) => {
  let t;
  return Promise.race([
    p,
    new Promise((_, ko) => {
      t = setTimeout(
        () => ko(Object.assign(new Error("délai dépassé"), { status: 408, kind: "timeout" })),
        ms,
      );
    }),
  ]).finally(() => clearTimeout(t));
};

const puterCaches = new Set();

function puterSilence() {
  const cache = (n) => {
    if (puterSignIn || !n || n.nodeType !== 1) return;
    const tag = (n.tagName || "").toLowerCase(),
      cls = String(
        n.className && n.className.baseVal !== undefined ? n.className.baseVal : n.className || "",
      ),
      id = n.id || "",
      src = n.src || "";
    if (
      /^puter-/.test(tag) ||
      /puter/i.test(cls) ||
      /^puter/i.test(id) ||
      (tag === "iframe" && /puter\.(com|site)/i.test(src))
    ) {
      n.style.setProperty("display", "none", "important");
      puterCaches.add(n);
      JN.log("puter_popup_masque", { tag });
    }
  };
  const ob = new MutationObserver((ms) => {
    for (const m of ms) m.addedNodes.forEach(cache);
  });
  const go = () => {
    ob.observe(document.documentElement, { childList: true });
    document.body && ob.observe(document.body, { childList: true });
  };
  document.body ? go() : addEventListener("DOMContentLoaded", go);
}

const erreurPuter = (kind, msg) =>
  Object.assign(new Error(msg || "Puter " + kind), {
    kind,
    status: kind === "auth" ? 401 : kind === "quota" ? 429 : kind === "timeout" ? 408 : 500,
  });

export async function puterChat(...args) {
  if (!puterOK || !window.puter) throw erreurPuter("auth", "Puter non connecté");
  try {
    if (!window.puter.auth.isSignedIn()) throw erreurPuter("auth", "Puter déconnecté");
  } catch (e) {
    if (e.kind) throw e;
  }
  puterBg++;
  if (puterBg === 1)
    window.open = function (...a) {
      if (puterSignIn) return WO(...a);
      JN.log("puter_fenetre_bloquee", {});
      return null;
    };
  try {
    // 3.9.2 : réflexion des modèles seulement en mode « Approfondi » (choisi par l'utilisateur) ; sinon effort minimal.
    // Un modèle qui refuse l'option est rappelé une fois sans elle.
    const o = args[1];
    if (!st.reflexion && o && typeof o === "object" && o.model && o.reasoning_effort === undefined) {
      try {
        const pr0 = window.puter.ai.chat(args[0], { ...o, reasoning_effort: "low" });
        pr0.catch && pr0.catch(() => {});
        return await limite(pr0, 15000);
      } catch (e0) {
        if (!/reason|effort|thinking|bad.?request|400|unsupported|invalid/i.test(String((e0 && (e0.message || e0.error?.message || e0.error)) || e0) + JSON.stringify(e0 || {})))
          throw e0;
      }
    }
    const pr = window.puter.ai.chat(...args);
    pr.catch && pr.catch(() => {});
    return await limite(pr, 15000);
  } catch (e) {
    if (e && e.kind && e.status) throw e;
    const m = String((e && (e.message || e.error?.message || e.error)) || e) + JSON.stringify(e || {});
    const er = new Error(m.slice(0, 200));
    if (
      /credit|crédit|insufficient|quota|limit|402|429|balance|funds|allowance|payment|upgrade|usage/i.test(m)
    ) {
      er.status = 429;
      er.kind = "quota";
    } else if (/auth|sign.?in|login|401|token/i.test(m)) {
      er.status = 401;
      er.kind = "auth";
    } else er.status = 500;
    JN.log("puter_erreur", { msg: m.slice(0, 200), kind: er.kind });
    throw er;
  } finally {
    puterBg--;
    if (!puterBg) window.open = WO;
  }
}

// Crédit restant du compte Puter (si Puter le dit) : on évite d'appeler Puter quand il est vide.
export async function puterCredit() {
  try {
    if (!puterOK || !window.puter.auth.getMonthlyUsage) return null;
    const u = await limite(Promise.resolve(window.puter.auth.getMonthlyUsage()), 4000),
      r = u && u.allowanceInfo && u.allowanceInfo.remaining;
    JN.log("puter_credit", { ok: typeof r === "number" ? r > 0 : null });
    return typeof r === "number" ? r > 0 : null;
  } catch (e) {
    JN.log("puter_credit", { ok: null, msg: String((e && e.message) || e).slice(0, 80) });
    return null;
  }
}

// 3.9.2 : TOUS les modèles de conversation de Puter (liste gratuite, avec les prix), lus à la connexion puis une fois
// par mois. -> [{ id, a: [alias], p: prix en $ par million de jetons (entrée + sortie) }] ou null
export async function puterModeles() {
  try {
    if (!puterOK || !window.puter || !window.puter.ai || !window.puter.ai.listModels) return null;
    const l = await limite(Promise.resolve(window.puter.ai.listModels()), 10000);
    if (!Array.isArray(l) || !l.length) return null;
    const out = [],
      vus = new Set();
    for (const m of l) {
      const id = String((m && m.id) || "");
      if (!id || vus.has(id) || /:(flex|priority)$/i.test(id)) continue;
      const sortie = m.modalities && Array.isArray(m.modalities.output) ? m.modalities.output : null;
      if (sortie && !sortie.includes("text")) continue;
      const c = m.costs || {},
        par = +c.tokens || 1e6,
        pin = +c[m.input_cost_key || "input_tokens"],
        pout = +c[m.output_cost_key || "output_tokens"],
        cents = /cent/i.test(String(m.costs_currency || "usd-cents"));
      const p =
        Number.isFinite(pin) && Number.isFinite(pout)
          ? Math.round(((pin + pout) / (cents ? 100 : 1)) * (1e6 / par) * 1000) / 1000
          : null;
      vus.add(id);
      out.push({ id, a: (Array.isArray(m.aliases) ? m.aliases : []).slice(0, 4).map(String), p });
      if (out.length >= 600) break;
    }
    return out.length ? out : null;
  } catch (e) {
    JN.log("puter_modeles", { ok: false, msg: String((e && e.message) || e).slice(0, 80) });
    return null;
  }
}

// 3.9.2 : réserve Puter du mois (1 000 = réserve gratuite) -> { reste, total } en crédits, ou null
export async function puterReserve() {
  try {
    if (!puterOK || !window.puter || !window.puter.auth || !window.puter.auth.getMonthlyUsage) return null;
    const u = await limite(Promise.resolve(window.puter.auth.getMonthlyUsage()), 4000),
      a = u && u.allowanceInfo;
    if (!a || typeof a.remaining !== "number" || !(a.monthUsageAllowance > 0)) return null;
    return { reste: Math.max(0, a.remaining), total: a.monthUsageAllowance };
  } catch {
    return null;
  }
}

export function pbadge() {
  const b = $("#pbadge");
  if (!b) return;
  const v = puterVisible();
  if ((b.style.display !== "none") === v) return;
  b.style.display = v ? "inline-flex" : "none";
  // 3.9.1 : la rangée de la pastille se masque avec elle (les suggestions descendent), et l'accueil se recentre
  if (b.parentElement) b.parentElement.hidden = !v;
  requestAnimationFrame(centrerAccueil);
}

// Connexion voulue par l'utilisateur : les fenêtres de Puter redeviennent visibles le temps de la connexion.
function puterMontrer(on) {
  try {
    document.documentElement.classList.toggle("puter-connexion", on);
    if (on) {
      for (const n of puterCaches) {
        try {
          n.style.removeProperty("display");
        } catch {}
      }
      puterCaches.clear();
    }
  } catch {}
}

export async function puterConnexion() {
  if (puterSignIn) return;
  puterSignIn = true;
  puterMontrer(true);
  try {
    if (!window.puter) throw new Error("Puter n'a pas pu se charger (réseau ?)");
    JN.log("puter_connexion", { etat: "demande" });
    await window.puter.auth.signIn();
    JN.log("puter_connexion", { etat: "ok" });
    const pn = S.g("pannes", {});
    delete pn.puter;
    S.s("pannes", pn);
    location.reload();
  } catch (x) {
    JN.log("puter_connexion", { etat: "echec", msg: String((x && x.message) || x) });
    toast("Puter : " + ((x && x.message) || "connexion annulée"));
  } finally {
    puterSignIn = false;
    puterMontrer(false);
  }
}

export async function puterGuardImg(prompt) {
  if (!puterOK || !window.puter) throw new Error("Puter non connecté");
  puterBg++;
  if (puterBg === 1)
    window.open = function (...a) {
      if (puterSignIn) return WO(...a);
      return null;
    };
  try {
    const pr = window.puter.ai.txt2img(prompt);
    pr.catch && pr.catch(() => {});
    return await limite(pr, 45000);
  } finally {
    puterBg--;
    if (!puterBg) window.open = WO;
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherPuter() {
  puterSilence();
}
