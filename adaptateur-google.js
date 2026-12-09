// adaptateur-google.js — Adaptateur Google natif : Imagen et Gemini qui dessine ou retouche.
import { lireErreur } from "./aides-adaptateurs.js";

export const estGoogle = (url) => /generativelanguage\.googleapis\.com/.test(String(url || ""));

// Google natif : Imagen (:predict) ou Gemini qui dessine (:generateContent avec une image en sortie, et une photo en entrée pour retoucher)
export async function imageGoogle({ ff, apiKey, model, prompt, image = null, R: RG = {}, signal }) {
  const R =
      "https://generativelanguage.googleapis.com/v1beta/models/" + String(model).replace(/^models\//, ""),
    H = { "x-goog-api-key": apiKey, "Content-Type": "application/json" };
  if (/imagen/i.test(model) && !image) {
    const r = await ff(R + ":predict", {
      method: "POST",
      headers: H,
      body: JSON.stringify({
        instances: [{ prompt: String(prompt).slice(0, 2000) }],
        parameters: {
          sampleCount: 1,
          ...(RG.format && ["1:1", "3:4", "4:3", "9:16", "16:9"].includes(RG.format)
            ? { aspectRatio: RG.format }
            : {}),
        },
      }),
      signal,
    });
    if (!r.ok) throw await lireErreur(r);
    const d = await r.json(),
      p = (d.predictions || [])[0];
    if (!p || !p.bytesBase64Encoded)
      throw Object.assign(new Error("image vide (refusée par le filtre du fournisseur ?)"), { status: 502 });
    return "data:" + (p.mimeType || "image/png") + ";base64," + p.bytesBase64Encoded;
  }
  const parts = [{ text: String(prompt).slice(0, 2000) }];
  if (image) {
    const b = new Uint8Array(await image.arrayBuffer());
    let s = "";
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    parts.push({ inlineData: { mimeType: image.type || "image/png", data: btoa(s) } });
  }
  const r = await ff(R + ":generateContent", {
    method: "POST",
    headers: H,
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
    }),
    signal,
  });
  if (!r.ok) throw await lireErreur(r);
  const d = await r.json(),
    part = (d.candidates?.[0]?.content?.parts || []).find(
      (x) => x.inlineData && /image/.test(x.inlineData.mimeType || ""),
    );
  if (!part)
    throw Object.assign(new Error("image vide (refusée par le filtre du fournisseur ?)"), { status: 502 });
  return "data:" + part.inlineData.mimeType + ";base64," + part.inlineData.data;
}

export const racineGoogle = (url) => "https://generativelanguage.googleapis.com/v1beta";
