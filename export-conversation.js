// export-conversation.js — Export d'une conversation entière (Markdown, PDF, Word, texte, JSON).
import * as JN from "./journal.js";
import { texteConv } from "./affichage-messages.js";
import { g, st, toast } from "./etat.js";

// ---------- Exporter une conversation entière (Markdown, PDF, Word, texte, JSON structuré) ----------
export async function exporterConversation(c) {
  if (!c || !c.m.length) return toast("Conversation vide");
  st.dlm = { c: texteConv(c), conv: c };
  g("dlbox").innerHTML =
    '<div class="set-title" style="margin-bottom:8px">Exporter la conversation</div>' +
    [
      ["md", "Markdown (.md)"],
      ["pdf", "PDF (.pdf)"],
      ["docx", "Word (.docx)"],
      ["txt", "Texte (.txt)"],
      ["convjson", "Données (.json)"],
    ]
      .map(([f, t]) => '<button class="b2" data-fmt="' + f + '">' + t + "</button>")
      .join("") +
    '<button class="b2" data-fmt="">Fermer</button>';
  g("dlmenu").style.display = "flex";
  JN.log("export_conv", { n: c.m.length });
}
