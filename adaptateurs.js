// adaptateurs.js — Table des adaptateurs : traduit une demande au format du fournisseur (Anthropic,
// Google…) et sa réponse au format commun.
import { lireErreur } from "./aides-adaptateurs.js";

/** Un appel simple à un modèle perso (direct, ou via le relais si le navigateur est bloqué). -> texte */
// ---------- ADAPTATEURS : les fournisseurs qui ne parlent pas le format commun (OpenAI) ----------
// Un adaptateur se place devant fetch : il traduit la demande au format du fournisseur et sa réponse au format commun.
// Tout le reste d’Onnaïa (examen, flux, pannes, relais) fonctionne donc sans rien changer. Ajouter un fournisseur = un adaptateur.
const ADAPTATEURS = [
  {
    // Anthropic (Claude) : API « Messages » native, en-têtes x-api-key + anthropic-version ; appel direct autorisé depuis le navigateur
    nom: "anthropic",
    repere: (u) => /^https:\/\/api\.anthropic\.com\//.test(u),
    async fetch(ff, u, o = {}) {
      const h = o.headers || {},
        cle = String(h.Authorization || h.authorization || "").replace(/^Bearer\s+/i, "");
      const H = {
        "x-api-key": cle,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      };
      if (/\/models\/?(\?|$)/.test(u))
        return ff(u.replace(/\/models\/?(\?.*)?$/, "/models?limit=1000"), { headers: H, signal: o.signal });
      if (!/\/chat\/completions\/?$/.test(u)) return ff(u, o);
      const b = JSON.parse(o.body || "{}"),
        systeme = [],
        msgs = [];
      const bloc = (p) => {
        if (typeof p === "string") return [{ type: "text", text: p }];
        return (p || []).map((x) =>
          x.type === "image_url"
            ? ((m) =>
                m
                  ? { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }
                  : { type: "image", source: { type: "url", url: x.image_url.url } })(
                String(x.image_url?.url || "").match(/^data:([^;]+);base64,(.+)$/),
              )
            : { type: "text", text: String(x.text || "") },
        );
      };
      for (const m of b.messages || []) {
        if (m.role === "system") {
          systeme.push(
            typeof m.content === "string" ? m.content : (m.content || []).map((x) => x.text || "").join("\n"),
          );
          continue;
        }
        msgs.push({ role: m.role === "assistant" ? "assistant" : "user", content: bloc(m.content) });
      }
      if (!msgs.length || msgs[0].role !== "user")
        msgs.unshift({ role: "user", content: [{ type: "text", text: "…" }] });
      const corps = {
        model: b.model,
        max_tokens: Math.min(b.max_tokens || 4096, 64000),
        messages: msgs,
        ...(systeme.length ? { system: systeme.join("\n\n") } : {}),
        ...(b.stream ? { stream: true } : {}),
        ...(b.temperature != null ? { temperature: b.temperature } : {}),
      };
      const r = await ff(u.replace(/\/chat\/completions\/?$/, "/messages"), {
        method: "POST",
        headers: { ...H, "Content-Type": "application/json" },
        body: JSON.stringify(corps),
        signal: o.signal,
      });
      if (!r.ok || !b.stream) {
        if (!r.ok) return r;
        const j = await r.json();
        const texte = (j.content || [])
          .filter((c) => c.type === "text")
          .map((c) => c.text)
          .join("");
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: { role: "assistant", content: texte },
                finish_reason: j.stop_reason === "max_tokens" ? "length" : "stop",
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      // Flux : événements Anthropic → lignes « data: » au format commun
      const rd = r.body.getReader(),
        dec = new TextDecoder(),
        enc = new TextEncoder();
      let tampon = "";
      const flux = new ReadableStream({
        async pull(c) {
          for (;;) {
            const { done, value } = await rd.read();
            if (done) {
              c.enqueue(enc.encode("data: [DONE]\n\n"));
              c.close();
              return;
            }
            tampon += dec.decode(value, { stream: true });
            const l = tampon.split(/\r?\n/);
            tampon = l.pop();
            let sortie = "";
            for (const x of l) {
              if (!x.startsWith("data:")) continue;
              let j;
              try {
                j = JSON.parse(x.slice(5));
              } catch {
                continue;
              }
              if (j.type === "content_block_delta" && j.delta?.type === "text_delta")
                sortie +=
                  "data: " + JSON.stringify({ choices: [{ delta: { content: j.delta.text } }] }) + "\n\n";
              else if (j.type === "message_delta" && j.delta?.stop_reason)
                sortie +=
                  "data: " +
                  JSON.stringify({
                    choices: [
                      { delta: {}, finish_reason: j.delta.stop_reason === "max_tokens" ? "length" : "stop" },
                    ],
                  }) +
                  "\n\n";
              else if (j.type === "error")
                sortie +=
                  "data: " +
                  JSON.stringify({ error: { message: j.error?.message || "erreur Anthropic" } }) +
                  "\n\n";
            }
            if (sortie) {
              c.enqueue(enc.encode(sortie));
              return;
            }
          }
        },
        cancel() {
          try {
            rd.cancel();
          } catch {}
        },
      });
      return new Response(flux, { status: 200, headers: { "content-type": "text/event-stream" } });
    },
  },
];

/** Le fetch vu par Onnaïa : passe par l'adaptateur du fournisseur s'il en a un, sinon tel quel (format commun). */
export function fetchAdapte(ff) {
  const base = ff || ((...a) => fetch(...a));
  return (u, o) => {
    const a = ADAPTATEURS.find((x) => x.repere(String(u || "")));
    return a ? a.fetch(base, String(u), o) : base(u, o);
  };
}

export const adaptateurDe = (url) =>
  (ADAPTATEURS.find((x) => x.repere(String(url || ""))) || { nom: "commun" }).nom;

export async function appelPersoSimple({
  url,
  apiKey,
  model,
  messages,
  fetchFn,
  workerUrl = "",
  timeoutMs = 25000,
  maxTokens = 600,
}) {
  const ff = fetchAdapte(fetchFn),
    u =
      String(url)
        .replace(/\/chat\/completions\/?$/, "")
        .replace(/\/+$/, "") + "/chat/completions";
  const ctrl = new AbortController(),
    t = setTimeout(() => ctrl.abort(), timeoutMs);
  const lire = async (r) => {
    if (!r.ok) throw await lireErreur(r);
    const d = await r.json().catch(() => ({}));
    return String(d?.choices?.[0]?.message?.content ?? d?.response ?? "");
  };
  try {
    try {
      return await lire(
        await ff(u, {
          method: "POST",
          headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
          body: JSON.stringify({ model, messages, max_tokens: maxTokens }),
          signal: ctrl.signal,
        }),
      );
    } catch (e) {
      if (e && e.status) throw e;
      if (!workerUrl || ctrl.signal.aborted) throw e;
    }
    return await lire(
      await ff(workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "perso",
          url: u,
          key: apiKey,
          model,
          messages,
          max_tokens: maxTokens,
        }),
        signal: ctrl.signal,
      }),
    );
  } finally {
    clearTimeout(t);
  }
}
