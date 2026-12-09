// notifications.js — Notifications quand une tâche longue se termine, et routines quotidiennes.
import * as ACT from "./actions.js";
import * as JN from "./journal.js";
import { FR } from "./consentement.js";
import { pret } from "./demarrage-ia.js";
import { send } from "./envoi.js";
import { $, S, st } from "./etat.js";
import { newChat } from "./historique.js";
import { cur, cur0, save } from "./sauvegarde-conversations.js";

// ---------- Notifications : une tâche longue est finie alors qu’Onnaïa est en arrière-plan ----------
export function demanderNotifications() {
  try {
    if ("Notification" in window && Notification.permission === "default")
      Notification.requestPermission().catch(() => {});
  } catch {}
}

export function notifier(titre, corps) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted" || !document.hidden) return;
    const o = {
      body: String(corps || "").slice(0, 140),
      icon: "icon-192.png",
      badge: "icon-192.png",
      tag: "onnaia-" + Date.now(),
    };
    if (navigator.serviceWorker && navigator.serviceWorker.controller)
      navigator.serviceWorker.ready
        .then((r) => r.showNotification(titre, o))
        .catch(() => {
          try {
            new Notification(titre, o);
          } catch {}
        });
    else new Notification(titre, o);
  } catch {}
}

// ---------- Routines : chaque jour à l'heure choisie, quand l'utilisateur ouvre Onnaïa (tout reste sur l'appareil) ----------
export const routines = () => {
  const l = S.g("routines", []);
  return Array.isArray(l) ? l : [];
};

async function lancerRoutines() {
  if (st.busy || !navigator.onLine || st.routineEnCours) return;
  const l = routines(),
    due = l.find((r) => ACT.routineDue(r));
  if (!due) return;
  if ($("#in").value.trim() || document.querySelector("#doc,#vocal") || (FR && !FR.hidden)) return;
  st.routineEnCours = 1;
  try {
    due.derniere = ACT.jourCle();
    S.s("routines", l);
    JN.log("routine", { a: "lancement" });
    newChat();
    const c = cur();
    c.t = "Routine · " + due.demande.slice(0, 40);
    save();
    await send(due.demande);
    const m = cur0() && cur0().m[cur0().m.length - 1];
    if (m && m.r === "ai" && !m.err) notifier("Ta routine est prête", due.demande);
  } finally {
    st.routineEnCours = 0;
  }
}

// Branchements faits au démarrage (écouteurs, réglages initiaux), dans l'ordre d'origine.
export function brancherNotifications() {
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) setTimeout(lancerRoutines, 1500);
  });

  pret.then(() => setTimeout(lancerRoutines, 2500)).catch(() => {});
}
