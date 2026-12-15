// ONNAÏA_ROUTEUR — le modèle maison tourne DANS le navigateur.
// Il comprend la demande (et le message précédent) et choisit la catégorie de routage, sans appeler le relais.
// Découpeur : Transformers.js (format Unigram multilingue). Calcul : onnxruntime-web en mono-thread
// (GitHub Pages ne fournit pas les en-têtes COOP/COEP, donc pas de threads partagés).
//
// Tout est PARESSEUX et NON BLOQUANT : le modèle se charge en tâche de fond au premier besoin ; tant qu'il
// n'est pas prêt, classer() renvoie null et l'appli garde son routeur habituel (embeddings + arbitre). Si le
// chargement échoue (vieil appareil, hors ligne, fichier manquant), on retombe proprement sur l'ancien système.

const PAD = 1n; // identifiant du jeton <pad>
// Emplacements par défaut (modifiables) : fichiers embarqués dans l'appli, donc hors ligne une fois en cache.
const DEFAUTS = {
  tjs: "./routeur/transformers.min.js",
  dossier: "./routeur/",            // onnaia-routeur.onnx + onnaia-routeur.json + decoupeur/
  wasm: "./routeur/",               // ort-wasm-*.wasm
};

function dispo() {
  try {
    if (typeof WebAssembly === "undefined") return false;
    // Interrupteur de secours : localStorage.onnaia_routeur_local = "0" désactive le modèle local.
    if (typeof localStorage !== "undefined" && localStorage.getItem("onnaia_routeur_local") === "0") return false;
    return true;
  } catch { return false; }
}

/** Crée un classeur local. `classer` renvoie { cat, conf } quand le modèle est prêt, sinon null (sans jamais lever). */
export function creerClasseurLocal(opt = {}) {
  const C = { ...DEFAUTS, ...opt };
  const base = (p) => new URL(p, (typeof location !== "undefined" ? location.href : "./")).href;
  let etat = null;          // { tok, ort, sess, cats, lmax }
  let chargement = null;    // Promise en cours
  let casse = false;        // chargement définitivement raté : on n'insiste pas

  async function charger() {
    const tjs = await import(/* @vite-ignore */ base(C.tjs));
    const { AutoTokenizer, env } = tjs;
    env.allowRemoteModels = false; env.allowLocalModels = true;
    env.localModelPath = base(C.dossier); env.useBrowserCache = true;
    const tok = await AutoTokenizer.from_pretrained("decoupeur");
    const ort = await import(/* @vite-ignore */ base(C.dossier + "ort.wasm.min.mjs"));
    ort.env.wasm.wasmPaths = base(C.wasm);
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.simd = true;
    const cfg = await (await fetch(base(C.dossier + "onnaia-routeur.json"))).json();
    const sess = await ort.InferenceSession.create(base(C.dossier + "onnaia-routeur.onnx"), { executionProviders: ["wasm"] });
    return { tok, ort, sess, cats: cfg.categories, lmax: cfg.longueur_max || 64 };
  }

  function amorcer() {
    if (etat || casse || !dispo()) return;
    chargement ||= charger().then((e) => { etat = e; chargement = null; })
      .catch(() => { casse = true; chargement = null; }); // un échec = on reste sur l'ancien routeur
  }

  async function un(texte, contexte) { // contexte = "cat_avant : message_avant" ou ""
    const { tok, ort, sess, cats, lmax } = etat;
    const r = contexte
      ? await tok(contexte, { text_pair: texte, truncation: true, max_length: lmax, add_special_tokens: true })
      : await tok(texte, { truncation: true, max_length: lmax, add_special_tokens: true });
    const row = Array.from(r.input_ids.data, Number), n = row.length;
    const ids = new BigInt64Array(n), masque = new BigInt64Array(n);
    for (let j = 0; j < n; j++) { const v = BigInt(row[j]); ids[j] = v; masque[j] = v !== PAD ? 1n : 0n; }
    const out = await sess.run({ ids: new ort.Tensor("int64", ids, [1, n]), masque: new ort.Tensor("int64", masque, [1, n]) });
    const P = out.probas.data; let bp = 0, bc = 0; for (let c = 0; c < cats.length; c++) { if (P[c] > bp) { bp = P[c]; bc = c; } }
    return { cat: cats[bc], conf: bp };
  }

  return {
    pret: () => !!etat,
    /** -> { cat, conf } ou null (tant que pas prêt / en cas de souci). Déclenche le chargement en tâche de fond. */
    async classer(texte, { precedent = "", catAvant = "" } = {}) {
      const t = String(texte || "").trim(); if (!t) return null;
      if (!etat) { amorcer(); return null; }
      try {
        const ctx = precedent && catAvant ? `${catAvant} : ${String(precedent).slice(0, 200)}` : "";
        return await un(t.slice(0, 400), ctx);
      } catch { return null; }
    },
    amorcer,
  };
}
