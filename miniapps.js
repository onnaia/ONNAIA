// ONNAÏA — MINI-APPLIS : l'IA écrit une petite application interactive (quiz, jeu, simulateur, outil…) qui s'affiche
// et se joue directement dans la conversation.
// SÉCURITÉ ET VIE PRIVÉE : l'appli tourne dans un cadre isolé (iframe « sandbox » sans allow-same-origin = origine opaque) :
// elle n'a accès ni à Onnaïa, ni aux conversations, ni au stockage du navigateur, et une règle CSP lui interdit TOUT accès
// réseau (aucune donnée ne peut sortir, aucune ressource externe ne peut être chargée). Les liens et les fenêtres sont bloqués.
// QUALITÉ : avant d'être montrée, chaque appli est testée automatiquement dans un cadre caché (chargement, page vide,
// erreurs JavaScript, clic sur chaque bouton, débordement horizontal) ; si un problème est trouvé, Onnaïa la fait corriger une fois.

// ---------- 1. Reconnaître une demande de mini-appli (fonctions pures, testées sans navigateur) ----------
const sansAccents = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'");
const OBJETS = "(?:mini[- ]?)?(?:appli(?:cation)?s?|app|quiz+|quizz|q\\.?c\\.?m|jeu(?:x)?(?! de mots?\\b| de role\\b| de societe\\b| video\\b| de cartes\\b)|simulateurs?|simulation interactive|calculatrices?|calculateurs?|convertisseurs?|compteurs? (?:de|des) (?:points|score|clics|tours|jours)|compteur|chronometres?|chrono|minuteurs? (?:interactif|visuel|pomodoro)|pomodoro|tableau de bord interactif|generateurs? (?:de|d') ?(?:mots? de passe|nombres?|equipes?|couleurs?|citations?|excuses?)|flash ?cards?|cartes? memoire|memory|pendu|morpion|tic[- ]?tac[- ]?toe|puissance ?4|sudoku|snake|serpent|casse[- ]?briques?|2048|demineur|motus|wordle|mots meles|labyrinthe|roue (?:de la fortune|aleatoire|a tourner)|test interactif|exercices? interactifs?|entrainement interactif|planning interactif|tableau de suivi|suivi (?:de|des) (?:habitudes|depenses|budget|poids|sommeil)|tracker|metronome|accordeur|piano|xylophone|boite a rythmes|ardoise|tableau a dessin|outil de dessin|page interactive|carte interactive|frise interactive|visualisation interactive|graphique interactif|horloge|compte a rebours|calendrier interactif|formulaire interactif|configurateur|comparateur interactif)";
// Verbes de création seulement (« je veux », « donne », « propose »… ne suffisent pas : « je veux un piano pour Noël »)
const VERBES = "(?:fai[st]|faire|cree[sz]?|creer|genere[sz]?|generer|construi[st]|construire|code[sz]?|coder|programme[sz]?|programmer|developpe[sz]?|developper|invente[sz]?|inventer|realise[sz]?|realiser|fabrique[sz]?|fabriquer|concoi[st]|concevoir)";
// Le verbe porte directement sur l'objet : « fais-moi un petit quiz », « tu peux me créer un jeu »
const RE_DEMANDE = new RegExp("(?:^|[\\s,.!;:'])(?:(?:me|nous|lui) )?" + VERBES + "(?:[- ](?:moi|nous|lui|leur))?\\s+(?:(?:un|une|des|mon|ma|mes|le|la|les|l'|notre|du|de la|d')\\s*)?(?:(?:petit|petite|petits|mini|vrai|vraie|super|nouvel|nouvelle|nouveau|joli|jolie|beau|belle|simple|chouette|grand|grande|rapide)\\s+){0,2}" + OBJETS, "i");
const APPLI = /\b(?:mini[- ]?appli|appli(?:cation)?s?|app)\b/;
const VERBE_SEUL = new RegExp("(?:^|[\\s,.!;:'])" + VERBES + "\\b|\\b(?:veux|voudrais|aimerais|faut|prepare[sz]?|imagine[sz]?)\\b");
const INTERACTIF = /\b(interacti(?:f|ve|fs|ves)|cliquable|jouable|qu'on peut (?:jouer|cliquer|utiliser))\b/;
// Demandes de conseil, d'idées, de résumé, de jeu oral… : ce ne sont pas des applis
const PAS_APPLI = /\b(conseils?|conseille[sz]?|recommande[sz]?|idees?|lequel|laquelle|lesquel(?:le)?s|quelle marque|tu connais|connais[- ]tu|resume|resumer|avec moi|avec toi|pose[- ]moi|oral(?:e|ement)?|en texte|par ecrit|acheter|offrir|cadeau)\b/;
const LANGAGE = /\b(python|java(?!script)|c\+\+|php|rust|golang|kotlin|swift|sql|bash|en langage|algorithme|pseudo-?code)\b/;
const QUESTION = /^(?:comment|pourquoi|qu'est[- ]ce|c'est quoi|quel(?:le)?s?|quand|combien|est[- ]ce que|explique|definis|que veut dire|ou )\b/;

/** Vrai si le message demande une mini-appli interactive. */
export function estDemandeAppli(texte) {
  const t = sansAccents(texte).trim();
  if (t.length < 6 || t.length > 1500) return false;
  if (/^\/(appli|app|miniappli)\b/.test(t)) return true;
  if (QUESTION.test(t) && !/^(?:comment|est[- ]ce que) (?:tu )?(?:peux|pourrais|pourrai[st]?)\b/.test(t)) return false;
  if (/\?\s*$/.test(t) && !/\b(peux|pourrais|veux)[- ]tu\b|\btu (?:peux|pourrais)\b/.test(t)) return false;
  if (LANGAGE.test(t)) return false;                                  // un programme dans un langage précis : c'est du code
  const inter = INTERACTIF.test(t);
  if (PAS_APPLI.test(t) && !inter) return false;
  if ((/\bjeu de mots?\b|\bjeu de role\b/.test(t) || (/\bdevinettes?\b/.test(t) && !/\bjeux?\b/.test(t))) && !inter) return false;
  if (/\b(?:image|photo|logo|illustration|dessin)\b/.test(t) && !/\b(appli|jeu|quiz|interacti|outil de dessin|tableau a dessin|ardoise)\b/.test(t)) return false;
  if (RE_DEMANDE.test(t)) return true;                                 // « fais-moi un quiz », « crée un simulateur de prêt »
  if ((APPLI.test(t) || inter) && VERBE_SEUL.test(t)) return true;    // « je voudrais une appli pour… », « un questionnaire interactif »
  return false;
}

/** Vrai si, juste après une mini-appli, le message demande de la modifier (« ajoute un chrono », « plus difficile »…). */
export function estModificationAppli(texte) {
  const t = sansAccents(texte).trim();
  if (!t || t.length > 600) return false;
  if (QUESTION.test(t) || /\?\s*$/.test(t)) return /\b(peux|pourrais)[- ]tu\b|\btu (?:peux|pourrais)\b/.test(t) && /\b(ajout|enlev|retir|supprim|chang|modifi|met|rend|corrig|amelior|agrandi|ajust|remplac|traduis|repar)/.test(t);
  if (/^(?:merci|super|genial|top|parfait|ok|d'accord|bravo|cool|nickel|trop bien|c'est bien|j'adore)\b[\s!.]*$/.test(t)) return false;
  return /^(?:(?:et |alors |maintenant |stp |s'il te plait |peux-tu |tu peux )?(?:ajoute|rajoute|enleve|retire|supprime|change|modifie|mets|met|rends|rend|corrige|repare|ameliore|agrandis|retrecis|ajuste|remplace|traduis|transforme|garde|utilise|affiche|cache|fais en sorte|fais que|fais-le|fais la|fais le|ajouter|rajouter|plus |moins |en (?:mode )?(?:sombre|clair|anglais|plein ecran)|avec |sans |il faudrait|j'aimerais|je voudrais|le bouton|les boutons|la couleur|les couleurs|le score|le chrono|le niveau|la difficulte|les questions|ca ne marche|ca marche pas|il y a un bug|bug|marche pas|ne fonctionne))/.test(t);
}

// ---------- 2. Lire la réponse de l'IA ----------
/** Extrait le document HTML de la réponse de l'IA (bloc ```html, même non refermé, ou HTML brut). null si introuvable. */
export function extraireHtml(texte) {
  const s = String(texte || "");
  const blocs = [...s.matchAll(/```[ \t]*(html?|xhtml)?[^\n]*\n([\s\S]*?)(?:```|$)/gi)].map((m) => ({ lang: (m[1] || "").toLowerCase(), code: m[2] }));
  let html = null;
  const candidats = blocs.filter((b) => /<(?:!doctype|html|body|div|main|canvas|button|section|script|style)\b/i.test(b.code));
  if (candidats.length) html = candidats.sort((a, b) => (b.lang ? 1 : 0) - (a.lang ? 1 : 0) || b.code.length - a.code.length)[0].code;
  else { const i = s.search(/<!doctype html|<html[\s>]/i); if (i >= 0) html = s.slice(i); }
  if (!html) return null;
  html = html.replace(/```\s*$/, "").trim();
  const fin = html.search(/<\/html>/i); if (fin >= 0) html = html.slice(0, fin + 7);
  if (html.length < 120 || !/<(?:body|div|main|canvas|button|section|form|h1|svg)\b/i.test(html)) return null;
  return html;
}

// ---------- Retouches ciblées : l'IA renvoie seulement les passages à changer (plus rapide et plus sûr qu'un fichier entier) ----------
// Format :  <<<<<<< CHERCHER  /  lignes exactes actuelles  /  =======  /  nouvelles lignes  /  >>>>>>> REMPLACER
const RE_RETOUCHE = /<{5,9}[ \t]*CHERCHER[^\n]*\n([\s\S]*?)\n?={5,9}[^\n]*\n([\s\S]*?)\n?>{5,9}[ \t]*REMPLACER[^\n]*/g;
export function contientRetouches(texte) { RE_RETOUCHE.lastIndex = 0; const ok = RE_RETOUCHE.test(String(texte || "")); RE_RETOUCHE.lastIndex = 0; return ok; }
/** Applique les retouches au document. -> { html, n } si TOUTES s'appliquent sans ambiguïté, sinon null. */
export function appliquerRetouches(html, texte) {
  let out = String(html || ""), n = 0; const src = String(texte || ""); RE_RETOUCHE.lastIndex = 0; let m;
  while ((m = RE_RETOUCHE.exec(src))) {
    const avant = m[1], apres = m[2];
    if (!avant.trim()) return null;
    const i = out.indexOf(avant);
    if (i >= 0 && out.indexOf(avant, i + 1) < 0) { out = out.slice(0, i) + apres + out.slice(i + avant.length); n++; continue; }
    // Tolérance : mêmes lignes à l'indentation près, à un seul endroit du document
    const L = out.split("\n"), A = avant.split("\n").map((x) => x.trim()); while (A.length && !A[0]) A.shift(); while (A.length && !A[A.length - 1]) A.pop();
    if (!A.length) return null;
    const pos = [];
    for (let k = 0; k + A.length <= L.length && pos.length < 2; k++) { let ok = true; for (let j = 0; j < A.length; j++) if (L[k + j].trim() !== A[j]) { ok = false; break; } if (ok) pos.push(k); }
    if (pos.length !== 1) return null;
    L.splice(pos[0], A.length, ...apres.replace(/\n$/, "").split("\n")); out = L.join("\n"); n++;
  }
  return n ? { html: out, n } : null;
}

const texteBrut = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
/** Titre de l'appli : <title>, sinon premier <h1>, sinon tiré de la demande. */
export function titreAppli(html, demande = "") {
  const t = texteBrut((String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]) || texteBrut((String(html).match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1]);
  if (t && t.length <= 70) return t;
  if (t) return t.slice(0, 67).replace(/\s+\S*$/, "") + "…";
  const d = String(demande).replace(/^\s*\/\w+\s*/, "").replace(/^(?:(?:peux|pourrais)[- ]tu\s+|tu (?:peux|pourrais)\s+)?(?:me |nous )?(?:fais|fait|faire|crée|créer|cree|génère|genere|construis|code|programme|prépare|prepare|réalise|realise|invente|propose|donne)(?:[- ](?:moi|nous))?\s+/i, "").replace(/[.!?]+$/, "").replace(/^(?:un|une|des|le|la|les|l'|mon|ma|mes)\s*/i, "").replace(/^(?:petit|petite|mini)\s+/i, "").trim();
  return d ? (d[0].toUpperCase() + d.slice(1)).slice(0, 60) : "Mini-appli";
}

/** Problèmes visibles sans exécuter le code (ressources externes, fenêtres bloquantes, réseau). */
export function problemesStatiques(html) {
  const h = String(html || ""), p = [];
  if (/<script[^>]+src\s*=\s*["']?(?:https?:)?\/\//i.test(h)) p.push("Une bibliothèque externe est chargée (<script src=\"http…\">) : tout accès réseau est bloqué, l'appli doit fonctionner sans aucune bibliothèque.");
  if (/<link[^>]+href\s*=\s*["']?(?:https?:)?\/\//i.test(h) && /stylesheet/i.test(h)) p.push("Une feuille de style ou une police externe est chargée : elle sera bloquée, mets tout le CSS dans la page.");
  if (/\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(h) || /\bnew\s+(XMLHttpRequest|WebSocket|EventSource)\b/.test(h)) p.push("L'appli essaie d'utiliser Internet (fetch, XMLHttpRequest…) : c'est bloqué, toutes les données doivent être dans la page.");
  if (/<img[^>]+src\s*=\s*["']?(?:https?:)?\/\//i.test(h)) p.push("Des images sont chargées depuis Internet : elles seront bloquées ; utilise du SVG, des émojis ou un dessin canvas.");
  if (/\b(?:alert|confirm|prompt)\s*\(/.test(h.replace(/\/\/.*$/gm, ""))) p.push("L'appli utilise alert/confirm/prompt : affiche plutôt les messages et les questions dans la page.");
  if (h.length > 90000) p.push("Le code est trop long (" + h.length + " caractères) : simplifie-le (moins de 45 000 caractères).");
  return p;
}

// ---------- 3. Préparer le document exécuté dans le cadre isolé ----------
const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'";
/** Couleurs du thème d’Onnaïa, transmises à l'appli (variables --nx-…). */
export function couleursTheme(lire) {
  const v = (n, d) => { try { const x = String(lire(n) || "").trim(); return x || d; } catch { return d; } };
  const accent = v("--brand", "#7c5cff");
  const lum = (c) => { const m = String(c).match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i); if (!m) return 0.3; let h = m[1]; if (h.length === 3) h = h.replace(/./g, "$&$&"); const [r, g, b] = [0, 2, 4].map((i) => { const x = parseInt(h.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const fond = v("--card", "#ffffff");
  return { fond, surface: v("--chip2", "#f1efff"), texte: v("--tx", "#1a1a2e"), doux: v("--dm", "#55637a"), accent, accentTexte: lum(accent) > 0.22 ? "#111111" : "#ffffff", bord: v("--line", "rgba(127,127,127,.25)"), erreur: v("--er", "#d93025"), sombre: lum(fond) < 0.2 };
}

/**
 * Document complet à mettre dans l'iframe : CSP, styles de base (aux couleurs d’Onnaïa), et un script d'amorce qui
 * signale les erreurs et la hauteur, garde la progression (localStorage simulé et sauvegardé par Onnaïa), remplace
 * alert/confirm/prompt et bloque les liens. mode "test" : clique sur chaque bouton pour trouver les erreurs.
 */
export function variablesTheme(th) {
  return { "--nx-fond": th.fond, "--nx-surface": th.surface, "--nx-texte": th.texte, "--nx-doux": th.doux, "--nx-accent": th.accent, "--nx-accent-texte": th.accentTexte, "--nx-bord": th.bord, "--nx-ok": th.sombre ? "#4ade80" : "#15803d", "--nx-erreur": th.erreur };
}
export function preparerDocument(html, { id = "x", theme = null, etat = null, mode = "normal" } = {}) {
  const th = theme || couleursTheme(() => "");
  const etatInitial = etat && typeof etat === "object" ? etat : {};
  const base = `:root{color-scheme:${th.sombre ? "dark" : "light"};--nx-fond:${th.fond};--nx-surface:${th.surface};--nx-texte:${th.texte};--nx-doux:${th.doux};--nx-accent:${th.accent};--nx-accent-texte:${th.accentTexte};--nx-bord:${th.bord};--nx-ok:${th.sombre ? "#4ade80" : "#15803d"};--nx-erreur:${th.erreur};--nx-rayon:14px}
:where(html){-webkit-text-size-adjust:100%;background:var(--nx-fond)}:where(*,*::before,*::after){box-sizing:border-box}
:where(body){margin:0;padding:16px;font:16px/1.5 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif;background:var(--nx-fond);color:var(--nx-texte);overflow-wrap:anywhere}
:where(button){font:inherit;min-height:44px;padding:10px 16px;border-radius:12px;border:1px solid var(--nx-bord);background:var(--nx-surface);color:inherit;cursor:pointer;touch-action:manipulation}
:where(button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,a:focus-visible){outline:3px solid var(--nx-accent);outline-offset:2px}
:where(input,select,textarea){font:inherit;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid var(--nx-bord);background:var(--nx-surface);color:inherit;max-width:100%}
:where(img,canvas,svg,video,table){max-width:100%}:where(h1){font-size:1.45rem;line-height:1.25;margin:0 0 .5em}:where(h2){font-size:1.2rem}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
.nx-toast{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);max-width:calc(100% - 32px);background:var(--nx-texte);color:var(--nx-fond);padding:12px 16px;border-radius:12px;font-size:15px;z-index:2147483647;box-shadow:0 6px 24px rgba(0,0,0,.25)}`;
  const amorce = `(function(){"use strict";var ID=${JSON.stringify(String(id))},MODE=${JSON.stringify(mode)};
var P=function(m){try{m.onnaiaAppli=ID;parent.postMessage(m,"*")}catch(e){}};var vus={};
var err=function(msg){msg=String(msg||"Erreur").slice(0,300);if(vus[msg])return;vus[msg]=1;P({type:"erreur",message:msg})};
var DEC=__NX_DEC__,ligne=function(n){n=+n-DEC;return n>0?" (ligne "+n+")":""};
var lieu=function(x){var m=String(x&&x.stack||"").match(/:(\\d+):\\d+/);return m?ligne(m[1]):""};
var masque=0;addEventListener("error",function(e){if(!(e instanceof ErrorEvent))return;var m=String(e.message||"Erreur");
if(/^Script error\\.?$/i.test(m)){masque++;setTimeout(function(){if(!Object.keys(vus).length)err("Erreur JavaScript pendant le chargement de la page (le navigateur en cache le détail) : vérifie le code exécuté au démarrage")},60);return}
err(m+(e.lineno?ligne(e.lineno):lieu(e.error)))});
// Safari masque souvent le détail des erreurs (« Script error. ») : chaque fonction appelée plus tard (minuteries, animation,
// événements) est enveloppée pour lire la vraie erreur et sa ligne, qu’Onnaïa donne à l'IA pour réparer.
var envs=new WeakMap(),W=function(f){if(typeof f!=="function")return f;var g=envs.get(f);if(g)return g;g=function(){try{return f.apply(this,arguments)}catch(x){err((x&&x.message||String(x))+lieu(x))}};envs.set(f,g);return g};
try{var sT=window.setTimeout,sI=window.setInterval,rA=window.requestAnimationFrame;window.setTimeout=function(f,d){var a=[].slice.call(arguments,2);return sT.call(window,typeof f==="function"?function(){return W(f).apply(this,a)}:f,d)};window.setInterval=function(f,d){var a=[].slice.call(arguments,2);return sI.call(window,typeof f==="function"?function(){return W(f).apply(this,a)}:f,d)};if(rA)window.requestAnimationFrame=function(f){return rA.call(window,W(f))};
var ET=EventTarget.prototype,aE=ET.addEventListener,rE=ET.removeEventListener;ET.addEventListener=function(t,f,o){return aE.call(this,t,W(f),o)};ET.removeEventListener=function(t,f,o){return rE.call(this,t,typeof f==="function"&&envs.get(f)||f,o)};
["onclick","oninput","onchange","onkeydown","onkeyup","onpointerdown","onpointerup","onpointermove","ontouchstart","ontouchend","ontouchmove","onmousedown","onmouseup","onmousemove","onsubmit","onload","onresize","onfocus","onblur"].forEach(function(k){[HTMLElement.prototype,Document.prototype,window].forEach(function(o){var d=Object.getOwnPropertyDescriptor(o,k);if(!d||!d.set||!d.configurable)return;Object.defineProperty(o,k,{configurable:true,enumerable:d.enumerable,get:d.get,set:function(f){d.set.call(this,W(f))}})})})}catch(e){}
addEventListener("unhandledrejection",function(e){var r=e.reason;err("Promesse rejetée : "+(r&&r.message||r))});
var mem=${JSON.stringify(etatInitial).replace(/</g, "\\u003c")},t=0;
var sauver=function(){clearTimeout(t);t=setTimeout(function(){var s=JSON.stringify(mem);if(s.length<200000)P({type:"etat",etat:mem})},250)};
var fab=function(m,persist){return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v);if(persist)sauver()},removeItem:function(k){delete m[String(k)];if(persist)sauver()},clear:function(){for(var k in m)delete m[k];if(persist)sauver()},key:function(i){var k=Object.keys(m);return i<k.length?k[i]:null},get length(){return Object.keys(m).length}}};
try{Object.defineProperty(window,"localStorage",{value:fab(mem,MODE!=="test"),configurable:true})}catch(e){}
try{Object.defineProperty(window,"sessionStorage",{value:fab({},false),configurable:true})}catch(e){}
var toast=function(x){try{var d=document.createElement("div");d.className="nx-toast";d.setAttribute("role","status");d.textContent=String(x);(document.body||document.documentElement).appendChild(d);setTimeout(function(){d.remove()},3200)}catch(e){}};
window.alert=function(x){toast(x)};window.confirm=function(x){toast(x);return true};window.prompt=function(x,d){return d===undefined?null:String(d)};
window.open=function(){return null};
addEventListener("message",function(e){if(e.source!==parent)return;var d=e.data;if(!d||!d.onnaiaTheme||typeof d.onnaiaTheme!=="object")return;var r=document.documentElement.style;for(var k in d.onnaiaTheme){if(/^--nx-[a-z-]+$/.test(k)&&/^[#(),.%\\w\\s-]{1,60}$/.test(String(d.onnaiaTheme[k])))r.setProperty(k,String(d.onnaiaTheme[k]))}if(d.sombre!==undefined)r.setProperty("color-scheme",d.sombre?"dark":"light")});
document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href")||"";if(h.charAt(0)==="#"){return}e.preventDefault()},true);
document.addEventListener("submit",function(e){e.preventDefault()},false);
var H=0,haut=function(){var d=document.documentElement,b=document.body;var h=Math.ceil(Math.max(d.scrollHeight,b?b.scrollHeight:0));if(Math.abs(h-H)>2){H=h;P({type:"hauteur",h:h})}};
addEventListener("load",function(){haut();setTimeout(haut,300);try{new ResizeObserver(haut).observe(document.documentElement)}catch(e){setInterval(haut,800)}
var b=document.body,txt=(b&&b.innerText||"").trim(),vis=b?b.querySelectorAll("canvas,svg,button,input,select,img").length:0;
P({type:"charge",vide:txt.length<3&&!vis,deborde:document.documentElement.scrollWidth>innerWidth+2,boutons:b?b.querySelectorAll("button,[role=button],input,select").length:0});
if(MODE==="test")setTimeout(essai,250)});
var essai=function(){var el=[].slice.call(document.querySelectorAll("button,[role=button],input,select,textarea,[onclick]")).filter(function(x){var r=x.getBoundingClientRect();return !x.disabled&&r.width>0&&r.height>0}).slice(0,24),i=0;
try{var rec=[],visible=function(x){if(getComputedStyle(x).visibility==="hidden")return false;for(var e=x;e&&e.nodeType===1;e=e.parentElement){var c=getComputedStyle(e);if(c.display==="none"||parseFloat(c.opacity)<.05)return false}return true};el.forEach(function(x){var r=x.getBoundingClientRect();if(r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth||!visible(x))return;[[.5,.5],[.25,.5],[.75,.5]].some(function(p){var h=document.elementFromPoint(r.left+r.width*p[0],r.top+r.height*p[1]);if(!h||h===x||x.contains(h)||h.contains(x))return false;var c=getComputedStyle(h);if(c.pointerEvents==="none"||parseFloat(c.opacity)<.05||c.visibility==="hidden")return false;rec.push(String(x.textContent||x.getAttribute("aria-label")||x.id||x.tagName).trim().slice(0,30));return true})});if(rec.length)P({type:"recouvert",l:rec.slice(0,3)})}catch(e){}
var suivant=function(){if(i>=el.length){setTimeout(function(){P({type:"fin-test",clics:i,deborde:document.documentElement.scrollWidth>innerWidth+2})},200);return}var x=el[i++];
try{if(x.tagName==="INPUT"&&!/^(button|submit|reset|checkbox|radio|range|color|file)$/i.test(x.type)){x.focus();x.value=/number|range/i.test(x.type)?"12":/date/i.test(x.type)?"2026-12-01":"Paris";x.dispatchEvent(new Event("input",{bubbles:true}));x.dispatchEvent(new Event("change",{bubbles:true}))}else if(x.tagName==="SELECT"){if(x.options.length>1){x.selectedIndex=1;x.dispatchEvent(new Event("change",{bubbles:true}))}}else if(x.tagName==="TEXTAREA"){x.value="Bonjour";x.dispatchEvent(new Event("input",{bubbles:true}))}else if(x.isConnected){x.click()}}catch(e){err((e&&e.message||e)+" (en cliquant sur « "+String(x.textContent||x.getAttribute("aria-label")||x.id||x.tagName).trim().slice(0,40)+" »)")}
setTimeout(suivant,90)};suivant()};
})();`;
  let tete = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${CSP}"><style>${base}</style><script>${amorce.replace(/<\/script/gi, "<\\/script")}</script>`;
  tete = tete.replace("__NX_DEC__", String((tete.match(/\n/g) || []).length)); // les numéros de ligne des erreurs restent ceux du code de l'appli
  let doc = String(html || "").replace(/<meta[^>]+http-equiv\s*=\s*["']?content-security-policy[^>]*>/gi, "").replace(/<base\b[^>]*>/gi, "");
  if (/<head[^>]*>/i.test(doc)) doc = doc.replace(/<head[^>]*>/i, (m) => m + tete);
  else if (/<html[^>]*>/i.test(doc)) doc = doc.replace(/<html[^>]*>/i, (m) => m + "<head>" + tete + "</head>");
  else doc = "<!doctype html><html lang=\"fr\"><head>" + tete + "</head><body>" + doc + "</body></html>";
  if (!/^\s*<!doctype/i.test(doc)) doc = "<!doctype html>" + doc;
  return doc;
}

/** Fichier .html autonome à télécharger (sans l'amorce d’Onnaïa, avec les couleurs par défaut). */
export function documentAutonome(html, theme = null) {
  const th = theme || { fond: "#ffffff", surface: "#f1efff", texte: "#1a1a2e", doux: "#55637a", accent: "#7c5cff", accentTexte: "#ffffff", bord: "rgba(127,127,127,.25)", erreur: "#d93025", sombre: false };
  const vars = `<style>:root{--nx-fond:${th.fond};--nx-surface:${th.surface};--nx-texte:${th.texte};--nx-doux:${th.doux};--nx-accent:${th.accent};--nx-accent-texte:${th.accentTexte};--nx-bord:${th.bord};--nx-ok:#15803d;--nx-erreur:${th.erreur};--nx-rayon:14px}*,*::before,*::after{box-sizing:border-box}body{margin:0;padding:16px;font:16px/1.5 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif;background:var(--nx-fond);color:var(--nx-texte)}button{font:inherit;min-height:44px;padding:10px 16px;border-radius:12px;border:1px solid var(--nx-bord);background:var(--nx-surface);color:inherit;cursor:pointer}input,select,textarea{font:inherit;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid var(--nx-bord);background:var(--nx-surface);color:inherit}</style>`;
  let doc = String(html || "");
  if (/<head[^>]*>/i.test(doc)) doc = doc.replace(/<head[^>]*>/i, (m) => m + (/<meta[^>]+charset/i.test(doc) ? "" : '<meta charset="utf-8">') + vars);
  else doc = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + vars + "</head><body>" + doc + "</body></html>";
  return doc;
}

// ---------- 4. Tester l'appli dans un cadre caché avant de la montrer ----------
/**
 * Charge l'appli hors écran (même isolement), attend son chargement, clique sur ses boutons, et renvoie
 * { ok, problemes: [texte…] }. Ne lance jamais d'exception. Durée maximale ≈ dureeMax.
 */
export function testerAppli(html, { theme = null, dureeMax = 9000, largeur = 360 } = {}) {
  return new Promise((fini) => {
    if (typeof document === "undefined") return fini({ ok: true, problemes: [], ignore: true });
    const id = "test-" + Math.random().toString(36).slice(2);
    const problemes = [], erreurs = [];
    let charge = null, termine = false;
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts allow-forms");
    f.setAttribute("aria-hidden", "true"); f.tabIndex = -1;
    f.style.cssText = `position:fixed;left:-10000px;top:0;width:${largeur}px;height:640px;border:0;opacity:0;pointer-events:none`;
    const fin = (raison) => {
      if (termine) return; termine = true;
      removeEventListener("message", ecoute); clearTimeout(minuteur);
      try { f.remove(); } catch {}
      if (!charge) problemes.push("La page ne se charge pas" + (raison === "delai" ? " (elle reste bloquée : boucle infinie ou calcul trop long au démarrage ?)" : "") + ".");
      else {
        if (charge.vide) problemes.push("La page reste vide : rien ne s'affiche (vérifie que le contenu est bien créé au chargement).");
        if (charge.deborde) problemes.push("Sur un téléphone de " + largeur + " px de large, la page déborde horizontalement : rien ne doit dépasser de l'écran.");
      }
      for (const e of erreurs) problemes.push("Erreur JavaScript : " + e);
      fini({ ok: !problemes.length, problemes: problemes.slice(0, 8) });
    };
    const ecoute = (e) => {
      if (e.source !== f.contentWindow) return;
      const d = e.data || {};
      if (d.onnaiaAppli !== id) return;
      if (d.type === "erreur" && erreurs.length < 6) erreurs.push(String(d.message || "").slice(0, 300));
      else if (d.type === "charge") charge = d;
      else if (d.type === "recouvert" && Array.isArray(d.l)) problemes.push("Mise en page : " + (d.l.length > 1 ? "les boutons " : "le bouton ") + d.l.map((x) => "« " + String(x).slice(0, 30) + " »").join(", ") + (d.l.length > 1 ? " sont recouverts" : " est recouvert") + " par un autre élément (texte, flèches, image…) : rien ne doit se superposer aux boutons.");
      else if (d.type === "fin-test") { if (d.deborde && charge) charge.deborde = true; setTimeout(() => fin("ok"), 150); }
    };
    addEventListener("message", ecoute);
    const minuteur = setTimeout(() => fin(charge ? "ok" : "delai"), dureeMax);
    try { f.srcdoc = preparerDocument(html, { id, theme, mode: "test" }); document.body.appendChild(f); }
    catch (x) { problemes.push("Impossible de préparer la page : " + (x && x.message || x)); fin("ok"); }
  });
}
