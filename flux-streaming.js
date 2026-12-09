// flux-streaming.js — Lecture d'une réponse diffusée mot à mot (format du relais Onnaïa ou format
// OpenAI).
import { sansPensee } from "./consignes.js";

export async function lireFlux(r, onToken) {
  const ct = (r.headers && r.headers.get && r.headers.get("content-type")) || "";
  if (!/event-stream/i.test(ct) || !r.body) {
    const j = await r.json();
    const texte = sansPensee(String(j?.response ?? j?.choices?.[0]?.message?.content ?? "")).trim();
    if (texte && onToken) onToken(texte);
    return { texte, finishReason: j?.choices?.[0]?.finish_reason || "stop" };
  }
  const rd = r.body.getReader(),
    dec = new TextDecoder();
  let tampon = "",
    brut = "",
    fin = "stop",
    montre = "",
    pensee = false;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    tampon += dec.decode(value, { stream: true });
    const lignes = tampon.split(/\r?\n/);
    tampon = lignes.pop();
    for (const l of lignes) {
      if (!l.startsWith("data:")) continue;
      const d = l.slice(5).trim();
      if (!d || d === "[DONE]") continue;
      let j;
      try {
        j = JSON.parse(d);
      } catch {
        continue;
      }
      if (j.erreur || j.error)
        throw Object.assign(new Error(String(j.erreur || j.error?.message || j.error)), {
          kind: "unknown",
          status: 502,
        });
      if (j.fin) {
        fin = j.fin;
        continue;
      }
      const c = j.choices?.[0];
      // Formats lus : relais Onnaïa ({ t }), OpenAI ({ choices[0].delta.content }), Cloudflare AI ({ response }, parfois un nombre)
      const m =
        typeof j.t === "string"
          ? j.t
          : j.response != null && typeof j.response !== "object"
            ? String(j.response)
            : (c?.delta?.content ?? c?.text ?? "");
      if (c?.finish_reason) fin = c.finish_reason;
      if (typeof m !== "string" || !m) continue;
      // Coût constant par morceau (une mini-appli = des milliers de morceaux) : on ne relit tout le texte que s'il contient une réflexion <think>.
      if (!pensee && (brut.slice(-8) + m).includes("think>")) pensee = true;
      brut += m;
      const v = pensee ? sansPensee(brut) : /^\s/.test(brut) ? brut.replace(/^\s+/, "") : brut;
      if (v !== montre) {
        montre = v;
        if (onToken) onToken(v);
      }
    }
  }
  return { texte: sansPensee(brut).trim(), finishReason: fin };
}
