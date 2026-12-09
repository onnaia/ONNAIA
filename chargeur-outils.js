// chargeur-outils.js — Chargement à la demande du gros module onnaia-tools.js (fichiers, exports,
// images) : n'est téléchargé qu'au premier besoin.
import { L } from "./etat.js";

export let TL = null;

const TP = import("./onnaia-tools.js")
  .then((m) => {
    TL = m;
    return m;
  })
  .catch((e) => {
    L("tools_error", { msg: String((e && e.message) || e).slice(0, 160) });
    return null;
  });

export const needTools = async () => {
  const m = TL || (await TP);
  if (!m) throw new Error("Module outils indisponible");
  return m;
};
