// rendu-markdown.js — Transforme le texte d'une réponse (Markdown) en HTML sûr : titres, listes,
// tableaux, code, liens, citations.
import * as EXE from "./execution.js";
import { ic } from "./icones.js";
import { sortieHtml } from "./blocs-code.js";

export function md(t, i = -1, exe = null) {
  let nc = 0;
  const sp = [],
    k = (h) => {
      sp.push(h);
      return "\u0001" + (sp.length - 1) + "\u0001";
    },
    kb = (h) => {
      sp.push(h);
      return "\u0003" + (sp.length - 1) + "\u0003";
    };
  // 3.7.2 : « ****Mot** » (faute de certaines IA) → « **Mot** »
  let src = String(t).replace(/\*{4}(?=[^\s*])/g, "**");
  if ((src.match(/```/g) || []).length % 2) src += "\n```"; // bloc de code encore ouvert (réponse en cours) : on le ferme pour l'affichage
  let h = src.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let nb = 0;
  h = h
    .replace(/```([\w#+.-]*)[^\n]*\n?([\s\S]*?)```/g, (m, lg, c) => {
      const b = nb++,
        lx = i >= 0 && EXE.langageExecutable(lg);
      return kb(
        '<div class="code" data-b="' +
          b +
          '"' +
          (i >= 0 ? ' data-i="' + i + '"' : "") +
          '><div class="code-h"><span>' +
          (lg || "code") +
          '</span><span class="code-a">' +
          (lx
            ? '<button type="button" class="run" data-run="' +
              lx +
              '" aria-label="Exécuter ce code sur l\'appareil">' +
              ic("lecture", 12) +
              "<span>Exécuter</span></button>"
            : "") +
          '<button type="button" class="cpy" data-cpy="1" aria-label="Copier le code">' +
          ic("copier", 13) +
          "<span>Copier</span></button></span></div><pre><code" +
          (lg ? ' class="language-' + lg.toLowerCase().replace(/[^a-z0-9#+-]/g, "") + '"' : "") +
          ">" +
          c.replace(/\n$/, "") +
          "</code></pre>" +
          (exe && exe[b] ? sortieHtml(exe[b], i, b) : "") +
          "</div>",
      );
    })
    .replace(/`([^`\n]+)`/g, (m, c) => k("<code>" + c + "</code>"));
  h = h
    .replace(/\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$/g, (m, a, b) =>
      kb('<span class="math d">' + (a || b) + "</span>"),
    )
    .replace(/\\\(([\s\S]+?)\\\)/g, (m, a) => k('<span class="math">' + a + "</span>"));
  const inl = (x) =>
    x
      .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>")
      .replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,;:!?)]|$)/g, "$1<i>$2</i>")
      .replace(/\[([^\]]+)\]\((https?:[^)"\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const ls = h.split("\n"),
    o = [],
    isR = (x) => /^\s*\|.*\|\s*$/.test(x);
  for (let i = 0; i < ls.length; ) {
    if (isR(ls[i])) {
      let j = i;
      while (j < ls.length && isR(ls[j])) j++;
      const rows = ls
        .slice(i, j)
        .filter((r) => !/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(r))
        .map((r) =>
          r
            .trim()
            .replace(/^\||\|$/g, "")
            .split("|")
            .map((x) => x.trim()),
        );
      if (j - i >= 2 && rows.length) {
        o.push(
          kb(
            /* 3.7.2 : en-tête distinct (thead), lignes alternées, chiffres alignés à droite, défilement horizontal propre */
            '<div class="tb" tabindex="0" role="region" aria-label="Tableau"><table>' +
              rows
                .map((r, ri) => {
                  const lg =
                    "<tr>" +
                    r
                      .map((x) => {
                        const num = ri > 0 && /^[-+−]?\s*[\d\s  .,]+\s*(?:€|%|\$|£|k€|m€|h|min|s|kg|g|km|m|l|ans?|pts?)?$/i.test(x) && /\d/.test(x);
                        return (ri === 0 ? "<th>" : num ? '<td class="num">' : "<td>") + inl(x) + (ri === 0 ? "</th>" : "</td>");
                      })
                      .join("") +
                    "</tr>";
                  return ri === 0 ? "<thead>" + lg + "</thead><tbody>" : lg;
                })
                .join("") +
              "</tbody></table></div>",
          ),
        );
        i = j;
        continue;
      }
    }
    o.push(ls[i]);
    i++;
  }
  h = o.join("\n");
  h = h
    .replace(
      /^(#{1,6})\s*(.+)$/gm,
      (m, n, x) => '<b class="mh mh' + Math.min(n.length, 3) + '">' + x + "</b>",
    )
    .replace(/^ {2,}[-*+]\s+/gm, "&nbsp;&nbsp;&nbsp;◦ ")
    .replace(/^[ \t]*[-*+][ \t]+\[( |x|X)\][ \t]+/gm, (x, v) => {
      const on = v !== " ",
        k = nc++;
      return (
        '<button type="button" class="coche' +
        (on ? " on" : "") +
        '" data-coche="' +
        k +
        '" data-i="' +
        i +
        '" role="checkbox" aria-checked="' +
        on +
        '" aria-label="' +
        (on ? "Fait" : "À faire") +
        '"' +
        (i < 0 ? " disabled" : "") +
        ">" +
        (on ? "✓" : "") +
        "</button> "
      );
    })
    .replace(/^[ \t]*[-*+][ \t]+/gm, "• ")
    .replace(/^&gt;\s?(.+)$/gm, '<span class="bq">$1</span>')
    .replace(/^[ \t]*(?:-{3,}|\*{3,})[ \t]*$/gm, "<hr>");
  h = inl(h).replace(
    /(^|[\s(])(https?:\/\/[^\s<"']+[^\s<"'.,;:!?)])/g,
    '$1<a href="$2" target="_blank" rel="noopener">$2</a>',
  );
  // Paragraphes : une ligne vide = petit espace ; jamais de vide autour des blocs (code, tableau, formule, titre, séparateur)
  h = h
    .trim()
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\n\n/g, "\u0002")
    .replace(/\n/g, "<br>")
    .replace(/\u0002/g, '<span class="pp"></span>');
  const SEP = '(?:<br>|<span class="pp"></span>)+';
  h = h
    .replace(new RegExp(SEP + '(?=\u0003\\d+\u0003|<b class="mh|<hr>)', "g"), "")
    .replace(new RegExp("(\u0003\\d+\u0003|<hr>)" + SEP, "g"), "$1")
    .replace(new RegExp('(<b class="mh[^>]*>(?:(?!</b>)[\\s\\S])*</b>)' + SEP, "g"), "$1");
  return h.replace(/\u0003(\d+)\u0003/g, (m, n) => sp[n]).replace(/\u0001(\d+)\u0001/g, (m, n) => sp[n]);
}
