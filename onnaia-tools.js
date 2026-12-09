/**
 * ONNAÏA TOOLS - lire, analyser et créer des fichiers ; reconnaître une demande d’image ; recherche web.
 * Les bibliothèques externes ne sont chargées que si on en a besoin, en versions FIXES.
 * Si l'une d'elles ne se charge pas, seule la fonction concernée affiche une erreur.
 */

// ---------- bibliothèques externes (versions figées) ----------
const LIBS = {
  pdfjs:  { url: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js', global: 'pdfjsLib' },
  mammoth:{ url: 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js', global: 'mammoth' },
  xlsx:   { url: 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', global: 'XLSX' },
  tess:   { url: 'https://cdn.jsdelivr.net/npm/tesseract.js@4.1.1/dist/tesseract.min.js', global: 'Tesseract' },
  jspdf:  { url: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', global: 'jspdf' },
  jszip:  { url: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js', global: 'JSZip' }
};
const pending = {};

export function loadLib(name) {
  const L = LIBS[name];
  if (!L) return Promise.reject(new Error('Bibliothèque inconnue : ' + name));
  if (globalThis[L.global]) return Promise.resolve(globalThis[L.global]);
  if (pending[name]) return pending[name];
  pending[name] = new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = L.url;
    s.async = true;
    s.onload = () => (globalThis[L.global] ? ok(globalThis[L.global]) : ko(new Error('Bibliothèque ' + name + ' chargée mais inutilisable')));
    s.onerror = () => { pending[name] = null; ko(new Error('Impossible de charger ' + name + ' (connexion ?)')); };
    document.head.appendChild(s);
  });
  return pending[name];
}

const norm = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- MARKDOWN : la structure du document (titres, listes, tableaux) est gardée pour que l'IA le comprenne mieux ----------
const celluleMd = (c) => String(c == null ? '' : c).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
export function tableauMd(lignes) {
  const L = (lignes || []).map((r) => r.map(celluleMd)).filter((r) => r.some(Boolean));
  if (!L.length) return '';
  const n = Math.max(...L.map((r) => r.length));
  if (n === 1) return L.map((r) => r[0]).join('\n');            // une seule colonne : ce n'est pas vraiment un tableau
  const ligne = (r) => '| ' + Array.from({ length: n }, (_, i) => r[i] || '').join(' | ') + ' |';
  return [ligne(L[0]), '| ' + Array(n).fill('---').join(' | ') + ' |', ...L.slice(1).map(ligne)].join('\n');
}

// HTML (Word converti par mammoth) -> Markdown
export function htmlVersMd(html) {
  const d = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const out = [];
  const enLigne = (n) => [...n.childNodes].map((c) => {
    if (c.nodeType === 3) return c.textContent.replace(/\s+/g, ' ');
    if (c.nodeType !== 1) return '';
    const tag = c.tagName.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'img' || tag === 'script' || tag === 'style') return '';
    const x = enLigne(c), m = x.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m[2]) return x;
    if (tag === 'strong' || tag === 'b') return m[1] + '**' + m[2] + '**' + m[3];
    if (tag === 'em' || tag === 'i') return m[1] + '_' + m[2] + '_' + m[3];
    if (tag === 'a') { const h = c.getAttribute('href') || ''; return /^https?:\/\//i.test(h) && h !== m[2] ? m[1] + '[' + m[2] + '](' + h + ')' + m[3] : x; }
    return x;
  }).join('');
  const propre = (t) => t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  const liste = (l, prof, lignes) => {
    const num = l.tagName === 'OL'; let k = 0;
    for (const li of l.children) {
      if (li.tagName !== 'LI') continue;
      const copie = li.cloneNode(true); copie.querySelectorAll('ul,ol').forEach((x) => x.remove());
      const t = propre(enLigne(copie)).replace(/\n/g, ' ');
      if (t) lignes.push('  '.repeat(prof) + (num ? ++k + '. ' : '- ') + t);
      for (const sous of li.querySelectorAll(':scope > ul, :scope > ol')) liste(sous, prof + 1, lignes);
    }
    return lignes;
  };
  const bloc = (n) => {
    for (const c of n.children) {
      const tag = c.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) { const t = propre(enLigne(c)).replace(/\*\*/g, '').replace(/\n/g, ' '); if (t) out.push('#'.repeat(+tag[1]) + ' ' + t); }
      else if (tag === 'p' || tag === 'pre' || tag === 'blockquote') { const t = propre(enLigne(c)); if (t) out.push(tag === 'blockquote' ? t.replace(/^/gm, '> ') : t); }
      else if (tag === 'ul' || tag === 'ol') { const L = liste(c, 0, []); if (L.length) out.push(L.join('\n')); }
      else if (tag === 'table') { const md = tableauMd([...c.rows].map((r) => [...r.cells].map((td) => propre(enLigne(td))))); if (md) out.push(md); }
      else if (!/^(img|script|style)$/.test(tag)) bloc(c);
    }
  };
  bloc(d.body);
  return out.join('\n\n');
}

// OpenDocument (.odt, .odp) -> Markdown. stylesListes : nom de style de liste -> true si numérotée
function odfVersMd(racine, stylesListes = {}) {
  const out = [];
  const enLigne = (n) => [...n.childNodes].map((c) => {
    if (c.nodeType === 3) return c.textContent;
    if (c.nodeType !== 1) return '';
    const l = c.localName;
    if (l === 's') return ' '.repeat(Math.min(8, +(c.getAttribute('text:c') || 1)));
    if (l === 'tab') return ' ';
    if (l === 'line-break') return '\n';
    if (l === 'note' || l === 'annotation' || l === 'bookmark-ref') return '';
    return enLigne(c);
  }).join('');
  const propre = (t) => t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
  const liste = (l, prof, num, lignes) => {
    const st = l.getAttribute('text:style-name'); if (st && st in stylesListes) num = stylesListes[st];
    let k = 0;
    for (const it of l.children) {
      if (it.localName !== 'list-item' && it.localName !== 'list-header') continue;
      for (const c of it.children) {
        if (c.localName === 'list') liste(c, prof + 1, num, lignes);
        else if (c.localName === 'p' || c.localName === 'h') { const t = propre(enLigne(c)).replace(/\n/g, ' '); if (t) lignes.push('  '.repeat(prof) + (num ? ++k + '. ' : '- ') + t); }
      }
    }
    return lignes;
  };
  const tableau = (t) => {
    const lignes = [];
    const parcours = (n) => { for (const c of n.children) { if (c.localName === 'table-row') lignes.push([...c.children].filter((x) => x.localName === 'table-cell').map((x) => [...x.children].map((y) => propre(enLigne(y))).filter(Boolean).join(' '))); else if (/^table-(header-)?row(s|-group)$/.test(c.localName)) parcours(c); } };
    parcours(t); return tableauMd(lignes);
  };
  const IGNORE = /(decls|^forms|^tracked-changes|^notes|^annotation|-source|^table-of-content|^alphabetical-index|^illustration-index)$/;
  const bloc = (n) => {
    for (const c of n.children) {
      const l = c.localName;
      if (l === 'h') { const t = propre(enLigne(c)).replace(/\n/g, ' '); if (t) out.push('#'.repeat(Math.min(6, Math.max(1, +(c.getAttribute('text:outline-level') || 1)))) + ' ' + t); }
      else if (l === 'p') { const t = propre(enLigne(c)); if (t) out.push(t); }
      else if (l === 'list') { const L = liste(c, 0, false, []); if (L.length) out.push(L.join('\n')); }
      else if (l === 'table') { const md = tableau(c); if (md) out.push(md); }
      else if (!IGNORE.test(l)) bloc(c);
    }
  };
  bloc(racine);
  return out;
}
function stylesDeListes(...docs) {
  const m = {};
  for (const d of docs) if (d) for (const st of d.getElementsByTagName('text:list-style')) { const n = st.getAttribute('style:name'); const premier = [...st.children].find((x) => /^list-level-style-/.test(x.localName)); if (n && premier) m[n] = premier.localName === 'list-level-style-number' && !!(premier.getAttribute('style:num-format') || '1'); }
  return m;
}

// PDF : on reconstruit les lignes, les paragraphes et les titres (plus gros caractères) à partir des positions du texte
function pdfVersMd(pages) {
  const toutes = pages.flat(); if (!toutes.length) return '';
  const tailles = toutes.filter((l) => l.texte.length > 20).map((l) => l.h).sort((a, b) => a - b);
  const corps = tailles.length ? tailles[Math.floor(tailles.length / 2)] : 10;
  const out = [];
  for (const lignes of pages) {
    let prec = null, para = [];
    const vider = () => { if (para.length) out.push(para.join('\n')); para = []; };
    for (const l of lignes) {
      let t = l.texte.replace(/^[•●▪■◦•]\s*/, '- ');
      const r = l.h / corps;
      const titre = r >= 1.15 && t.length < 100 && !/^- /.test(t) && /[A-Za-zÀ-ÿ]/.test(t) && !/[.,;]$/.test(t);
      const ecart = prec ? prec.y - l.y : 0;
      if (titre) { vider(); out.push((r >= 1.6 ? '# ' : r >= 1.3 ? '## ' : '### ') + t); prec = l; continue; }
      if (prec && (ecart > Math.max(l.h, prec.h) * 1.75 || /^(- |\d+[.)] )/.test(t) !== /^(- |\d+[.)] )/.test(para[para.length - 1] || ''))) vider();
      para.push(t); prec = l;
    }
    vider();
  }
  return out.join('\n\n');
}
function lignesPdf(items) {
  const lignes = []; let cur = null;
  for (const it of items) {
    if (!it || typeof it.str !== 'string') continue;
    const tr = it.transform || [1, 0, 0, 1, 0, 0], x = tr[4], y = tr[5], h = Math.abs(tr[3]) || it.height || 10;
    if (!cur || Math.abs(y - cur.y) > h * 0.5) { if (cur) lignes.push(cur); cur = { texte: '', y, h: 0, fin: x }; }
    if (it.str) {
      if (cur.texte && !/\s$/.test(cur.texte) && !/^\s/.test(it.str) && x - cur.fin > h * 0.15) cur.texte += ' ';
      cur.texte += it.str; cur.h = Math.max(cur.h, it.str.trim() ? h : 0); cur.fin = x + (it.width || 0);
    }
    if (it.hasEOL) { lignes.push(cur); cur = null; }
  }
  if (cur) lignes.push(cur);
  return lignes.map((l) => ({ ...l, texte: l.texte.replace(/\s+/g, ' ').trim(), h: l.h || 10 })).filter((l) => l.texte);
}

// ---------- LIRE : PDF, Word, Excel ----------
export async function readDoc(f, onProgress = () => {}) {
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  const buf = await f.arrayBuffer();
  if (ext === 'pdf' || f.type === 'application/pdf') {
    onProgress('Chargement du lecteur PDF…');
    const pdfjs = await loadLib('pdfjs');
    pdfjs.GlobalWorkerOptions.workerSrc = LIBS.pdfjs.worker;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const n = Math.min(doc.numPages, 100);
    const pages = []; let taille = 0;
    for (let i = 1; i <= n; i++) {
      onProgress('Lecture de la page ' + i + '/' + n + '…');
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      const L = lignesPdf(tc.items); pages.push(L);
      taille += L.reduce((a, l) => a + l.texte.length + 1, 0);
      if (taille > 150000) break;
    }
    let out = '';
    try { out = pdfVersMd(pages); } catch { out = pages.map((L) => L.map((l) => l.texte).join('\n')).join('\n\n'); }
    let trunc = doc.numPages > n || taille > 150000;
    if (out.replace(/\s/g, '').length < 40) {
      // PDF scanné : le texte est une image, on le lit par OCR (3 premières pages)
      onProgress('PDF scanné : lecture du texte (OCR)…');
      const tess = await loadLib('tess');
      const pages = Math.min(doc.numPages, 3);
      let t = '';
      for (let i = 1; i <= pages; i++) {
        const pg = await doc.getPage(i);
        const vp = pg.getViewport({ scale: 2 });
        const cv = document.createElement('canvas');
        cv.width = vp.width; cv.height = vp.height;
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        const r = await tess.recognize(cv, 'fra+eng');
        t += (r.data.text || '') + '\n\n';
      }
      out = t;
      trunc = doc.numPages > 3;
    }
    return { text: out.trim(), trunc, src: 'pdf', pages: doc.numPages };
  }
  if (ext === 'docx') {
    onProgress('Lecture du document Word…');
    const mm = await loadLib('mammoth');
    let md = '';
    try {
      const sansImages = mm.images && mm.images.imgElement ? { convertImage: mm.images.imgElement(() => Promise.resolve({ src: '' })) } : {};
      const r = await mm.convertToHtml({ arrayBuffer: buf.slice(0) }, sansImages);
      md = htmlVersMd(r.value || '');
    } catch { md = ''; }
    if (md.replace(/\s/g, '').length < 3) { const r = await mm.extractRawText({ arrayBuffer: buf.slice(0) }); md = (r.value || '').trim(); }
    return { text: md.trim(), trunc: false, src: 'docx' };
  }
  // PowerPoint (.pptx) et OpenDocument (.odt, .odp) : ce sont des archives ZIP de XML, lues sur l'appareil avec JSZip.
  if (['pptx', 'odt', 'odp'].includes(ext)) {
    onProgress(ext === 'pptx' ? 'Lecture de la présentation…' : 'Lecture du document…');
    const JSZip = await loadLib('jszip');
    const zip = await JSZip.loadAsync(buf);
    const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
    if (ext === 'pptx') {
      const diapos = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
      const texteP = (p) => [...p.getElementsByTagName('a:t')].map((x) => x.textContent).join('').replace(/\s+/g, ' ').trim();
      let out = '';
      for (const [i, f] of diapos.entries()) {
        const d = xml(await zip.file(f).async('string'));
        let titre = ''; const lignes = [];
        const forme = (sp) => {
          const ph = sp.getElementsByTagName('p:ph')[0], type = ph ? ph.getAttribute('type') || 'body' : '';
          const paras = [...sp.getElementsByTagName('a:p')].map((p) => { const pPr = p.getElementsByTagName('a:pPr')[0]; return { t: texteP(p), niv: +(pPr && pPr.getAttribute('lvl') || 0), puce: !!(pPr && pPr.getElementsByTagName('a:buChar').length), num: !!(pPr && pPr.getElementsByTagName('a:buAutoNum').length), sans: !!(pPr && pPr.getElementsByTagName('a:buNone').length) }; }).filter((p) => p.t);
          if (!paras.length) return;
          if (/^(title|ctrTitle)$/.test(type) && !titre) { titre = paras.map((p) => p.t).join(' '); return; }
          let k = 0;
          const enListe = (type === 'body' || type === 'obj') || paras.some((p) => p.puce || p.num);
          const bloc = paras.map((p) => (enListe && !p.sans ? '  '.repeat(p.niv) + (p.num ? ++k + '. ' : '- ') : '') + p.t);
          lignes.push(bloc.join('\n'));
        };
        const tableau = (tbl) => lignes.push(tableauMd([...tbl.getElementsByTagName('a:tr')].map((tr) => [...tr.getElementsByTagName('a:tc')].map((tc) => [...tc.getElementsByTagName('a:p')].map(texteP).filter(Boolean).join(' ')))));
        const parcours = (n) => { for (const c of n.children) { if (c.tagName === 'p:sp') forme(c); else if (c.tagName === 'p:graphicFrame') { const t = c.getElementsByTagName('a:tbl')[0]; if (t) tableau(t); } else if (c.tagName === 'p:grpSp') parcours(c); } };
        const arbre = d.getElementsByTagName('p:spTree')[0]; if (arbre) parcours(arbre);
        const notes = zip.file(f.replace('slides/slide', 'notesSlides/notesSlide'));
        const n = notes ? [...xml(await notes.async('string')).getElementsByTagName('a:t')].map((x) => x.textContent.trim()).filter((x) => x && !/^\d+$/.test(x)).join(' ') : '';
        out += '## Diapositive ' + (i + 1) + (titre ? ' : ' + titre : '') + '\n' + lignes.filter(Boolean).join('\n\n') + (n ? '\n\nNotes : ' + n : '') + '\n\n';
      }
      return { text: out.trim(), trunc: false, src: 'pptx', pages: diapos.length };
    }
    const contenu = zip.file('content.xml');
    if (!contenu) throw new Error('document illisible');
    const dc = xml(await contenu.async('string')), fs = zip.file('styles.xml');
    const listes = stylesDeListes(dc, fs ? xml(await fs.async('string')) : null);
    if (ext === 'odp') {
      const pages = [...dc.getElementsByTagName('draw:page')]; let out = '';
      pages.forEach((pg, i) => {
        let titre = '';
        for (const fr of pg.getElementsByTagName('draw:frame')) if (fr.getAttribute('presentation:class') === 'title') { titre = odfVersMd(fr, listes).join(' ').replace(/^#+ /, ''); fr.parentNode.removeChild(fr); break; }
        const corps = odfVersMd(pg, listes).map((b) => (/^(#|- |\d+\. |\|)/.test(b) || b.includes('\n') ? b : '- ' + b));
        out += '## Diapositive ' + (i + 1) + (titre ? ' : ' + titre : '') + '\n' + corps.join('\n') + '\n\n';
      });
      return { text: out.trim(), trunc: false, src: 'odp', pages: pages.length };
    }
    const corps = dc.getElementsByTagName('office:text')[0] || dc.documentElement;
    return { text: odfVersMd(corps, listes).join('\n\n'), trunc: false, src: ext };
  }
  if (['xlsx', 'xls', 'ods'].includes(ext)) {
    onProgress('Lecture du tableur…');
    const X = await loadLib('xlsx');
    const wb = X.read(buf, { type: 'array' });
    let out = '';
    for (const name of wb.SheetNames.slice(0, 3)) {
      const rows = X.utils.sheet_to_csv(wb.Sheets[name]).split('\n');
      out += '## Feuille : ' + name + '\n' + rows.slice(0, 200).join('\n') + (rows.length > 200 ? '\n… (' + (rows.length - 200) + ' lignes de plus)' : '') + '\n\n';
    }
    return { text: out.trim(), trunc: wb.SheetNames.length > 3, src: 'xlsx' };
  }
  throw new Error('Format non pris en charge');
}

/** Lecture du texte d'une image, directement sur le téléphone (0 crédit). */
export async function ocrImage(src, onProgress = () => {}) {
  const tess = await loadLib('tess');
  const r = await tess.recognize(src, 'fra+eng', {
    logger: m => { if (m && m.status) onProgress(m.status + (m.progress ? ' ' + Math.round(m.progress * 100) + '%' : '')); }
  });
  return (r.data.text || '').trim();
}

// ---------- ANALYSER : proposition locale (0 crédit) ----------
const CODE_EXT = { js: 'JavaScript', mjs: 'JavaScript', ts: 'TypeScript', jsx: 'JavaScript (React)', tsx: 'TypeScript (React)', py: 'Python', java: 'Java', c: 'C', h: 'C', cpp: 'C++', cs: 'C#', go: 'Go', rs: 'Rust', php: 'PHP', rb: 'Ruby', sh: 'Shell', sql: 'SQL', html: 'HTML', htm: 'HTML', css: 'CSS' };
const DATA_EXT = ['csv', 'tsv', 'json', 'jsonl', 'xlsx', 'xls', 'ods', 'yml', 'yaml', 'xml'];
const EN = /\b(the|and|of|to|is|are|with|for|that|this|from|you|your|have|will|not)\b/gi;
const FR = /\b(le|la|les|des|et|est|une|un|pour|que|dans|avec|pas|sur|vous|nous|qui|sont)\b/gi;

export function analyzeDoc(pf) {
  if (pf.kind === 'video') {
    return { type: 'video', label: 'une vidéo' + (pf.duree ? ' de ' + Math.max(1, Math.round(pf.duree / 60)) + ' min' : ''), best: 0, actions: [
      { id: 'resume', label: 'Résumer la vidéo', prompt: 'Résume cette vidéo : ce qu\'on y voit et ce qui s\'y dit, en quelques points clés.' },
      { id: 'decrire', label: 'Décrire ce qu\'on voit', prompt: 'Décris précisément ce qu\'on voit dans cette vidéo, scène par scène.' },
      ...(pf.text ? [{ id: 'transcription', label: 'Afficher la transcription (déjà faite)', local: true }] : [])
    ] };
  }
  if (pf.src === 'audio') {
    return { type: 'audio', label: 'un enregistrement audio transcrit', best: 0, actions: [
      { id: 'resume', label: 'Résumer', prompt: 'Résume cet enregistrement en points clés.' },
      { id: 'actions', label: 'Décisions et tâches à retenir', prompt: 'Liste les décisions prises, les tâches à faire (avec qui et quand si c\'est dit) et les points importants de cet enregistrement.' },
      { id: 'transcription', label: 'Afficher la transcription', local: true },
      { id: 'proof', label: 'Remettre au propre (ponctuation, paragraphes)', prompt: 'Remets cette transcription au propre : ponctuation, paragraphes, sans changer le sens ni rien ajouter.' }
    ] };
  }
  if (pf.kind === 'image') {
    return { type: 'image', label: 'une image', best: 0, actions: [
      { id: 'describe', label: "Décrire l'image", prompt: "Décris précisément cette image, puis indique ce qu'elle montre d'important.", intent: 'general' },
      { id: 'ocr', label: "Lire le texte de l'image (sur le téléphone, gratuit)", local: true },
      { id: 'retouche', label: "Transformer l'image avec l'IA (décris le changement)", local: true },
      { id: 'explain', label: "Expliquer ce que montre l'image", prompt: "Explique ce que montre cette image et son contexte probable.", intent: 'general' }
    ] };
  }
  const ext = (pf.name.split('.').pop() || '').toLowerCase();
  const t = pf.text || '';
  const lang = CODE_EXT[ext];
  const nEn = (t.match(EN) || []).length, nFr = (t.match(FR) || []).length;
  const csvLike = (t.split('\n').slice(0, 5).filter(l => (l.match(/[,;\t]/g) || []).length >= 2).length >= 3);
  let type, label, actions;
  if (lang || (/\b(function|const|let|var|def|class|import|return)\b/.test(t) && /[{};]/.test(t))) {
    type = 'code'; label = 'du code' + (lang ? ' ' + lang : '');
    actions = [
      { id: 'explain', label: 'Expliquer ce code', prompt: 'Explique ce code simplement, puis signale les erreurs ou problèmes possibles.', intent: 'code' },
      { id: 'fix', label: 'Trouver les bugs et corriger', prompt: 'Trouve les bugs ou problèmes de ce code et propose une version corrigée.', intent: 'code' },
      { id: 'doc', label: 'Ajouter des commentaires', prompt: 'Réécris ce code avec des commentaires clairs en français.', intent: 'code' }
    ];
  } else if (DATA_EXT.includes(ext) || pf.src === 'xlsx' || csvLike) {
    type = 'data'; label = 'un tableau de données';
    actions = [
      { id: 'analyse', label: 'Analyser les données', prompt: 'Analyse ces données : décris leur structure, les points marquants et les anomalies éventuelles.', intent: 'long' },
      { id: 'summary', label: 'Résumer', prompt: 'Résume le contenu de ces données en quelques points clés.', intent: 'long' }
    ];
  } else if (nEn > 12 && nEn > nFr * 1.5) {
    type = 'foreign'; label = 'un texte en anglais';
    actions = [
      { id: 'translate', label: 'Traduire en français', prompt: 'Traduis ce texte en français.', intent: 'translation' },
      { id: 'summary', label: 'Résumer en français', prompt: 'Résume ce texte en français en points clés.', intent: 'long' }
    ];
  } else if (t.length > 6000) {
    type = 'long'; label = 'un long texte';
    actions = [
      { id: 'summary', label: 'Résumer', prompt: 'Résume ce document en points clés.', intent: 'long' },
      { id: 'keys', label: 'Extraire les informations importantes', prompt: 'Extrais les informations, dates, noms et chiffres importants de ce document.', intent: 'long' },
      { id: 'proof', label: "Corriger l'orthographe", prompt: "Corrige l'orthographe et la grammaire de ce texte et indique les corrections.", intent: 'general' }
    ];
  } else {
    type = 'text'; label = 'un texte';
    actions = [
      { id: 'summary', label: 'Résumer', prompt: 'Résume ce texte en points clés.', intent: 'long' },
      { id: 'proof', label: "Corriger l'orthographe", prompt: "Corrige l'orthographe et la grammaire de ce texte et indique les corrections.", intent: 'general' },
      { id: 'reformulate', label: 'Reformuler plus clairement', prompt: 'Reformule ce texte de façon plus claire et plus concise.', intent: 'general' }
    ];
  }
  return { type, label: label + ' (' + t.length + ' caractères)', actions, best: 0 };
}

// ---------- CRÉER des fichiers à partir d'une réponse ----------
export function extractTables(md) {
  const lines = String(md).split('\n'), blocks = [];
  let cur = [];
  const flush = () => { if (cur.length >= 2) blocks.push(cur); cur = []; };
  for (const l of lines) { if (/^\s*\|.*\|\s*$/.test(l)) cur.push(l); else flush(); }
  flush();
  return blocks.map(b => b.filter(r => !/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())));
}
export function extractCode(md) {
  const m = String(md).match(/```(\w*)\n([\s\S]*?)```/);
  return m ? { lang: (m[1] || '').toLowerCase(), code: m[2].replace(/\n$/, '') } : null;
}
export function extractJson(md) {
  const s = String(md).trim();
  try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { /* suite */ }
  const c = extractCode(md);
  if (c && (c.lang === 'json' || c.code.trim().startsWith('{') || c.code.trim().startsWith('['))) {
    try { return JSON.stringify(JSON.parse(c.code), null, 2); } catch (e) { /* rien */ }
  }
  return null;
}
const plain = md => String(md).replace(/```\w*\n?([\s\S]*?)```/g, '$1').replace(/^#{1,6}\s*/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)');
const LANG_EXT = { javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', python: 'py', py: 'py', html: 'html', css: 'css', sql: 'sql', json: 'json', bash: 'sh', sh: 'sh', java: 'java', c: 'c', cpp: 'cpp', csharp: 'cs', cs: 'cs', go: 'go', rust: 'rs', php: 'php', ruby: 'rb', yaml: 'yml', xml: 'xml', markdown: 'md' };

export function exportFormats(content) {
  const f = [{ fmt: 'txt', label: 'Texte (.txt)' }, { fmt: 'md', label: 'Markdown (.md)' }, { fmt: 'pdf', label: 'PDF (.pdf)' }, { fmt: 'docx', label: 'Word (.docx)' }];
  if (extractTables(content).length) { f.push({ fmt: 'csv', label: 'Tableau CSV (.csv)' }); f.push({ fmt: 'xlsx', label: 'Excel (.xlsx)' }); }
  if (extractJson(content)) f.push({ fmt: 'json', label: 'JSON (.json)' });
  const c = extractCode(content);
  if (c) f.push({ fmt: 'code', label: 'Fichier de code (.' + (LANG_EXT[c.lang] || 'txt') + ')' });
  f.push({ fmt: 'html', label: 'Page web (.html)' }, { fmt: 'odt', label: 'OpenDocument (.odt)' }, { fmt: 'pptx', label: 'PowerPoint (.pptx)' });
  if (extractTables(content).length) f.push({ fmt: 'ods', label: 'Tableur OpenDocument (.ods)' });
  return f;
}

const slug = t => (norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'onnaia');
const stamp = () => new Date().toISOString().slice(0, 10);
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ascii = s => String(s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/[–—]/g, '-').replace(/\u00a0/g, ' ').replace(/[^\x09\x0a\x20-\x7e\u00a1-\u00ff]/g, '');

async function makePdf(content) {
  const lib = await loadLib('jspdf');
  const doc = new lib.jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 48;
  let y = M;
  const put = (text, size, bold) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    for (const ln of doc.splitTextToSize(ascii(text), W - 2 * M)) {
      if (y > H - M) { doc.addPage(); y = M; }
      doc.text(ln, M, y);
      y += size * 1.35;
    }
  };
  for (const raw of String(content).replace(/```\w*\n?/g, '').split('\n')) {
    if (/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(raw)) continue;
    const h = raw.match(/^(#{1,6})\s*(.*)$/);
    if (h) { y += 4; put(plain(h[2]), h[1].length === 1 ? 17 : 14, true); y += 2; }
    else if (raw.trim() === '') y += 8;
    else put(plain(raw.replace(/^\s*\|/, '').replace(/\|\s*$/, '').replace(/\|/g, '  |  ')), 11, false);
  }
  return doc.output('blob');
}

async function makeDocx(content) {
  const JSZip = await loadLib('jszip');
  const runs = t => String(t).split(/\*\*/).map((p, i) => p ? '<w:r>' + (i % 2 ? '<w:rPr><w:b/></w:rPr>' : '') + '<w:t xml:space="preserve">' + xml(p) + '</w:t></w:r>' : '').join('');
  const para = (t, o = {}) => '<w:p>' + (o.size || o.bold ? '<w:pPr><w:spacing w:before="120" w:after="60"/></w:pPr>' : '') + (o.size ? '<w:r><w:rPr><w:b/><w:sz w:val="' + o.size + '"/></w:rPr><w:t xml:space="preserve">' + xml(t) + '</w:t></w:r>' : runs(t)) + '</w:p>';
  const bd = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="999999"/>').join('');
  const table = rows => '<w:tbl><w:tblPr><w:tblBorders>' + bd + '</w:tblBorders></w:tblPr>' + rows.map((r, i) => '<w:tr>' + r.map(c => '<w:tc><w:p>' + (i === 0 ? '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">' + xml(plain(c)) + '</w:t></w:r>' : runs(plain(c))) + '</w:p></w:tc>').join('') + '</w:tr>').join('') + '</w:tbl><w:p/>';
  const lines = String(content).replace(/```\w*\n?/g, '').split('\n');
  let body = '';
  for (let i = 0; i < lines.length;) {
    if (/^\s*\|.*\|\s*$/.test(lines[i])) {
      let j = i;
      while (j < lines.length && /^\s*\|.*\|\s*$/.test(lines[j])) j++;
      const rows = lines.slice(i, j).filter(r => !/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
      body += table(rows);
      i = j; continue;
    }
    const h = lines[i].match(/^(#{1,6})\s*(.*)$/);
    if (h) body += para(plain(h[2]), { size: h[1].length === 1 ? 36 : 28 });
    else if (lines[i].trim() === '') body += '<w:p/>';
    else body += para(lines[i].replace(/^\s*[-*]\s+/, '• ').replace(/`/g, ''));
    i++;
  }
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>');
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

// ---------- 3.6.1 : FICHIERS PRÊTS À ENREGISTRER (conversion demandée dans la conversation) ----------
// Formats qu’Onnaïa sait créer sur l'appareil (rien n'est envoyé ailleurs).
export const FORMATS_FICHIER = {
  docx: { ext: 'docx', label: 'Word' }, pdf: { ext: 'pdf', label: 'PDF' }, xlsx: { ext: 'xlsx', label: 'Excel' },
  csv: { ext: 'csv', label: 'CSV' }, txt: { ext: 'txt', label: 'Texte' }, md: { ext: 'md', label: 'Markdown' },
  json: { ext: 'json', label: 'JSON' }, html: { ext: 'html', label: 'Page web (HTML)' }, odt: { ext: 'odt', label: 'OpenDocument texte' },
  ods: { ext: 'ods', label: 'OpenDocument tableur' }, pptx: { ext: 'pptx', label: 'PowerPoint' }, srt: { ext: 'srt', label: 'Sous-titres' },
  xml: { ext: 'xml', label: 'XML' }, rtf: { ext: 'rtf', label: 'RTF' }
};
const MOTS_FORMAT = [
  [/\b(?:word|world|wrod|worde|docx?|\.docx?)\b/, 'docx'], [/\b(?:pdf|\.pdf)\b/, 'pdf'], [/\b(?:excel|exel|excell|exell|xlsx|xls|\.xlsx)\b/, 'xlsx'], [/\b(?:csv|\.csv)\b/, 'csv'],
  [/\b(?:txt|\.txt|texte brut|fichier texte)\b/, 'txt'], [/\b(?:markdown|\.md|md)\b/, 'md'], [/\b(?:json|\.json)\b/, 'json'],
  [/\b(?:html|\.html|page web)\b/, 'html'], [/\b(?:odt|\.odt|libreoffice writer|opendocument texte|open ?office texte)\b/, 'odt'],
  [/\b(?:ods|\.ods|libreoffice calc|opendocument tableur)\b/, 'ods'], [/\b(?:powerpoint|power point|powerpoin|power-point|pptx?|\.pptx|diaporama)\b/, 'pptx'],
  [/\b(?:srt|\.srt|fichier de sous[- ]titres|sous[- ]titres)\b/, 'srt'], [/\b(?:xml|\.xml)\b/, 'xml'], [/\b(?:rtf|\.rtf)\b/, 'rtf']
];
// Formats qu'on ne sait pas créer : on le dit franchement au lieu de faire semblant.
const MOTS_INCONNUS = /\b(mp3|wav|m4a|mp4|mov|avi|gif|psd|ai|svg|dwg|epub|mobi|zip|rar|7z|exe|apk|ics|vcf|key|pages|numbers|odp)\b/;
/** « Convertis ce PDF en Word », « donne-moi un fichier Excel »… -> { fmt } ou { inconnu } ou null. */
export function demandeDeFichier(texte) {
  const t = norm(texte);
  if (!t || t.length > 600) return null;
  if (/\b(image|photo|dessin|illustration|logo|video|musique|chanson)\b/.test(t) && !/\b(fichier|document|tableau|convert|export)/.test(t)) return null;
  const verbe = /\b(convert\w*|transform\w*|export\w*|enregistr\w*|sauvegard\w*|telecharg\w*|donne|donnes|donnez|donner|faire|obtenir|recuperer|avoir|fais|fait|faites|fai|cree|creer|creez|genere|generer|generez|prepare|preparer|envoie|envoyer|redige|rediger|met|mets|mettre|passe|passer|sors|sortir|produis|fabrique|veux|voudrais|aimerais|besoin)\b/;
  if (!verbe.test(t)) return null;
  const src = (rx) => rx.source.replace(/^\\b\(\?:/, '').replace(/\)\\b$/, '');
  // 1) Cible forte : « en Word », « au format PDF », « vers Excel », « sous forme de fichier CSV » (la dernière citée gagne)
  const fort = (s) => new RegExp('\\b(?:en|au format|format|vers|sous forme (?:de|d))(?: (?:un|une))?(?: (?:fichier|document|tableur|tableau|version|feuille|page|presentation))?(?: (?:de type|au format|format))? (?:' + s + ')\\b', 'g');
  let meilleur = null;
  for (const [rx, fmt] of MOTS_FORMAT) { for (const m of t.matchAll(fort(src(rx)))) if (!meilleur || m.index > meilleur.i) meilleur = { i: m.index, fmt }; }
  if (meilleur) return { fmt: meilleur.fmt };
  // 2) Cible simple : « un fichier Excel », « une présentation PowerPoint », « un PDF »
  for (const [rx, fmt] of MOTS_FORMAT) if (new RegExp('\\b(?:un|une)(?: (?:fichier|document|tableur|tableau|version|export|doc|presentation|feuille|page))? (?:' + src(rx) + ')\\b').test(t)) return { fmt };
  const inc = t.match(new RegExp('\\b(?:en|au format|vers|(?:un|une) (?:fichier|document))(?: (?:de type|au format|en))? ' + MOTS_INCONNUS.source));
  if (inc) return { inconnu: inc[1] };
  return null;
}
/** Enlève l'introduction et la conclusion de politesse (« Voici le document : », « N'hésite pas… ») d'une réponse. */
export function nettoyerPourFichier(content) {
  let s = String(content || '').replace(/\r/g, '').trim();
  const blocs = s.split(/\n{2,}/);
  if (blocs.length > 1 && blocs[0].length < 220 && !/^\s*(#|\||[-*] |\d+[.)] |```)/.test(blocs[0]) && /(^|\s)(voici|voil[aà]|bien s[uû]r|d'accord|ok|parfait|avec plaisir|je te propose|ci-dessous|ci-apr[eè]s)|:\s*$/i.test(blocs[0])) blocs.shift();
  while (blocs.length > 1) { const d = blocs[blocs.length - 1]; if (d.length < 260 && !/^\s*(#|\||```)/.test(d) && /(n'h[ée]site|j'esp[eè]re|si tu (veux|souhaites|as besoin)|souhaites-tu|veux-tu|tu peux (maintenant|le|la|les)|bonne (lecture|journ[ée]e)|dis-moi|n'oublie)/i.test(d)) blocs.pop(); else break; }
  s = blocs.join('\n\n').trim();
  // Une réponse entièrement dans un bloc de code (```markdown …```) : on garde l'intérieur
  const seul = s.match(/^```(\w*)\n([\s\S]*?)```$/);
  if (seul && !/^(json|xml|html|csv|srt)$/i.test(seul[1])) s = seul[2].trim();
  return s;
}
// Markdown -> HTML (titres, listes, tableaux, gras, italique, code, liens) pour .html et pour un aperçu propre.
function mdVersHtml(md) {
  const enLigne = (x) => xml(x).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  const L = String(md).replace(/\r/g, '').split('\n'); let h = '', liste = '';
  const fermer = () => { if (liste) { h += '</' + liste + '>\n'; liste = ''; } };
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (/^```/.test(l)) { fermer(); let j = i + 1, c = []; while (j < L.length && !/^```/.test(L[j])) c.push(L[j++]); h += '<pre><code>' + xml(c.join('\n')) + '</code></pre>\n'; i = j; continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) { fermer(); let j = i, r = []; while (j < L.length && /^\s*\|.*\|\s*$/.test(L[j])) r.push(L[j++]);
      const lignes = r.filter((x) => !/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(x)).map((x) => x.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      h += '<table>\n' + lignes.map((x, k) => '<tr>' + x.map((c) => (k ? '<td>' : '<th>') + enLigne(c) + (k ? '</td>' : '</th>')).join('') + '</tr>').join('\n') + '\n</table>\n'; i = j - 1; continue; }
    const ti = l.match(/^(#{1,6})\s+(.*)$/); if (ti) { fermer(); h += '<h' + ti[1].length + '>' + enLigne(ti[2]) + '</h' + ti[1].length + '>\n'; continue; }
    const pu = l.match(/^\s*[-*•]\s+(.*)$/), nu = l.match(/^\s*\d+[.)]\s+(.*)$/);
    if (pu || nu) { const ty = pu ? 'ul' : 'ol'; if (liste !== ty) { fermer(); h += '<' + ty + '>\n'; liste = ty; } h += '<li>' + enLigne((pu || nu)[1]) + '</li>\n'; continue; }
    fermer(); if (l.trim()) h += '<p>' + enLigne(l) + '</p>\n';
  }
  fermer(); return h;
}
function pageHtml(content, titre) {
  const c = extractCode(content);
  if (c && c.lang === 'html' && /<html|<body|<div|<p|<h1/i.test(c.code)) return c.code;
  if (/^\s*<!doctype html|^\s*<html/i.test(content)) return String(content).trim();
  return '<!doctype html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + xml(titre) + '</title>\n<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:860px;margin:32px auto;padding:0 16px;line-height:1.6;color:#1d1d1f}table{border-collapse:collapse;margin:12px 0}th,td{border:1px solid #ccc;padding:6px 10px;text-align:left}th{background:#f3f3f5}pre{background:#f5f5f7;padding:12px;overflow:auto;border-radius:8px}code{font-family:ui-monospace,Menlo,monospace}</style>\n</head>\n<body>\n' + mdVersHtml(content) + '</body>\n</html>\n';
}
async function makeOdt(content) {
  const JSZip = await loadLib('jszip');
  const ns = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2"';
  const runs = (x) => String(x).split(/\*\*/).map((p, i) => p ? (i % 2 ? '<text:span text:style-name="Gras">' + xml(plain(p)) + '</text:span>' : xml(plain(p))) : '').join('');
  const L = String(content).replace(/\r/g, '').replace(/```\w*\n?/g, '').split('\n'); let corps = '', nt = 0;
  for (let i = 0; i < L.length; i++) {
    if (/^\s*\|.*\|\s*$/.test(L[i])) { let j = i, r = []; while (j < L.length && /^\s*\|.*\|\s*$/.test(L[j])) r.push(L[j++]);
      const lignes = r.filter((x) => !/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(x)).map((x) => x.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      const nc = Math.max(...lignes.map((x) => x.length)); nt++;
      corps += '<table:table table:name="Tableau' + nt + '" table:style-name="Tab"><table:table-column table:number-columns-repeated="' + nc + '"/>' + lignes.map((x, k) => '<table:table-row>' + Array.from({ length: nc }, (_, q) => '<table:table-cell table:style-name="Cel" office:value-type="string"><text:p' + (k ? '' : ' text:style-name="Entete"') + '>' + runs(x[q] || '') + '</text:p></table:table-cell>').join('') + '</table:table-row>').join('') + '</table:table>';
      i = j - 1; continue; }
    const h = L[i].match(/^(#{1,6})\s*(.*)$/);
    if (h) corps += '<text:h text:style-name="Titre' + Math.min(3, h[1].length) + '" text:outline-level="' + h[1].length + '">' + xml(plain(h[2])) + '</text:h>';
    else if (!L[i].trim()) corps += '<text:p/>';
    else corps += '<text:p>' + runs(L[i].replace(/^\s*[-*]\s+/, '• ').replace(/`/g, '')) + '</text:p>';
  }
  const styles = '<office:automatic-styles><style:style style:name="Gras" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>'
    + [1, 2, 3].map((n) => '<style:style style:name="Titre' + n + '" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.3cm" fo:margin-bottom="0.15cm"/><style:text-properties fo:font-size="' + [20, 16, 13][n - 1] + 'pt" fo:font-weight="bold"/></style:style>').join('')
    + '<style:style style:name="Entete" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="Tab" style:family="table"><style:table-properties style:width="16cm" table:align="left"/></style:style><style:style style:name="Cel" style:family="table-cell"><style:table-cell-properties fo:padding="0.1cm" fo:border="0.5pt solid #999999"/></style:style></office:automatic-styles>';
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  zip.file('META-INF/manifest.xml', '<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>');
  zip.file('content.xml', '<?xml version="1.0" encoding="UTF-8"?><office:document-content ' + ns + '>' + styles + '<office:body><office:text>' + corps + '</office:text></office:body></office:document-content>');
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.oasis.opendocument.text' });
}
// PowerPoint : une diapo par titre (# ou ##) ou par séparateur « --- » ; titre + puces ; tableaux en lignes.
function diapos(content) {
  const L = String(content).replace(/\r/g, '').replace(/```\w*\n?/g, '').split('\n'), d = []; let cur = null;
  const neuve = (t) => { cur = { titre: plain(t).trim(), lignes: [] }; d.push(cur); };
  for (const l of L) {
    const h = l.match(/^#{1,3}\s+(.*)$/);
    if (h) { neuve(h[1]); continue; }
    if (/^\s*-{3,}\s*$/.test(l)) { cur = null; continue; }
    if (/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(l) || !l.trim()) continue;
    if (!cur) neuve(d.length ? '' : (l.length < 90 ? l : 'Présentation'));
    if (cur.lignes.length === 0 && cur.titre === plain(l).trim()) continue;
    cur.lignes.push(/^\s*\|/.test(l) ? l.trim().replace(/^\||\|$/g, '').split('|').map((c) => plain(c).trim()).join('  ·  ') : plain(l.replace(/^\s*[-*•]\s+|^\s*\d+[.)]\s+/, '')).trim());
  }
  // Diapos trop chargées : coupées par 8 lignes
  const out = []; for (const x of d) { if (!x.titre && !x.lignes.length) continue; for (let i = 0; i < Math.max(1, x.lignes.length); i += 8) out.push({ titre: x.titre + (i ? ' (suite)' : ''), lignes: x.lignes.slice(i, i + 8) }); }
  return out.length ? out : [{ titre: 'Document', lignes: [plain(content).slice(0, 400)] }];
}
async function makePptx(content, titre) {
  const JSZip = await loadLib('jszip'), D = diapos(content), zip = new JSZip();
  const P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', rels = (l) => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + l.map(([id, ty, cible]) => '<Relationship Id="' + id + '" Type="' + R + '/' + ty + '" Target="' + cible + '"/>').join('') + '</Relationships>';
  const vide = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const boite = (id, nom, x, y, cx, cy, paras) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + nom + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square"><a:normAutofit/></a:bodyPr><a:lstStyle/>' + paras + '</p:txBody></p:sp>';
  const para = (txt, taille, gras, puce) => '<a:p>' + (puce ? '<a:pPr marL="342900" indent="-342900"><a:buFont typeface="Arial"/><a:buChar char="•"/><a:spcBef><a:spcPts val="600"/></a:spcBef></a:pPr>' : '') + '<a:r><a:rPr lang="fr-FR" sz="' + taille + '"' + (gras ? ' b="1"' : '') + ' dirty="0"><a:solidFill><a:srgbClr val="' + (gras ? '1F2A44' : '333333') + '"/></a:solidFill></a:rPr><a:t>' + xml(txt) + '</a:t></a:r></a:p>';
  D.forEach((s, i) => {
    const corps = s.lignes.length ? s.lignes.map((l) => para(l, 2000, false, true)).join('') : '<a:p><a:endParaRPr lang="fr-FR"/></a:p>';
    zip.file('ppt/slides/slide' + (i + 1) + '.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ' + P + '><p:cSld><p:spTree>' + vide + boite(2, 'Titre', 457200, 342900, 8229600, 914400, para(s.titre || ' ', 3200, true, false)) + boite(3, 'Contenu', 457200, 1371600, 8229600, 4800600, corps) + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>');
    zip.file('ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]));
  });
  const couleurs = [['dk1', '000000'], ['lt1', 'FFFFFF'], ['dk2', '1F2A44'], ['lt2', 'EEECE1'], ['accent1', '4F81BD'], ['accent2', 'C0504D'], ['accent3', '9BBB59'], ['accent4', '8064A2'], ['accent5', '4BACC6'], ['accent6', 'F79646'], ['hlink', '0000FF'], ['folHlink', '800080']].map(([n, v]) => '<a:' + n + '><a:srgbClr val="' + v + '"/></a:' + n + '>').join('');
  const remp = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', ligne = '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>';
  zip.file('ppt/theme/theme1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Onnaïa"><a:themeElements><a:clrScheme name="Onnaïa">' + couleurs + '</a:clrScheme><a:fontScheme name="Onnaïa"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Onnaïa"><a:fillStyleLst>' + remp + remp + remp + '</a:fillStyleLst><a:lnStyleLst>' + ligne + ligne + ligne + '</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>' + remp + remp + remp + '</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>');
  zip.file('ppt/slideMasters/slideMaster1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster ' + P + '><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>' + vide + '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>');
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]));
  zip.file('ppt/slideLayouts/slideLayout1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout ' + P + ' type="blank" preserve="1"><p:cSld name="Vide"><p:spTree>' + vide + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>');
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
  zip.file('ppt/presentation.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation ' + P + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + D.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 3) + '"/>').join('') + '</p:sldIdLst><p:sldSz cx="9144000" cy="6858000" type="screen4x3"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...D.map((_, i) => ['rId' + (i + 3), 'slide', 'slides/slide' + (i + 1) + '.xml'])]));
  zip.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' + xml(titre || 'Présentation') + '</dc:title><dc:creator>ONNAÏA</dc:creator></cp:coreProperties>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
  const ct = 'application/vnd.openxmlformats-officedocument.presentationml';
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="' + ct + '.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="' + ct + '.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="' + ct + '.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' + D.map((_, i) => '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="' + ct + '.slide+xml"/>').join('') + '</Types>');
  return zip.generateAsync({ type: 'blob', mimeType: ct + '.presentation' });
}
// Sous-titres : un .srt déjà écrit est gardé ; « [00:12] texte » ou « 00:01:02 texte » est mis au format ; sinon : impossible.
function makeSrt(content) {
  const s = String(content).replace(/\r/g, '').replace(/```\w*\n?/g, '').trim();
  const t2 = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, x = Math.floor(sec % 60), ms = Math.round((sec % 1) * 1000); return [h, m, x].map((v) => String(v).padStart(2, '0')).join(':') + ',' + String(ms).padStart(3, '0'); };
  const blocs = s.split(/\n{2,}/).filter((b) => /\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}/.test(b));
  if (blocs.length) return blocs.map((b, i) => { const l = b.split('\n'); const k = l.findIndex((x) => x.includes('-->')); return (i + 1) + '\n' + l[k].replace(/\./g, ',').trim() + '\n' + l.slice(k + 1).join('\n').trim(); }).join('\n\n') + '\n';
  const lignes = s.split('\n').map((l) => l.match(/^\s*\[?((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[.,]\d+)?\]?\s*[-–:]?\s*(.+)$/)).filter(Boolean);
  if (lignes.length < 1) throw new Error('aucun minutage dans cette réponse (il faut des temps comme 00:01:05 pour des sous-titres)');
  const sec = (x) => x.split(':').reduce((a, v) => a * 60 + +v, 0);
  return lignes.map((m, i) => { const d = sec(m[1]), f = i + 1 < lignes.length ? Math.max(d + 1, sec(lignes[i + 1][1])) : d + 4; return (i + 1) + '\n' + t2(d) + ' --> ' + t2(Math.min(f, d + 7)) + '\n' + plain(m[2]).trim(); }).join('\n\n') + '\n';
}
function makeXml(content, titre) {
  const c = extractCode(content);
  if (c && (c.lang === 'xml' || /^\s*</.test(c.code))) return c.code.trim() + '\n';
  if (/^\s*<\?xml|^\s*<[a-zA-Z]/.test(content)) return String(content).trim() + '\n';
  const T = extractTables(content);
  if (!T.length) throw new Error('rien de structuré à mettre en XML ici (il faut un tableau ou du XML)');
  const nomBalise = (x, i) => { const n = norm(x).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, ''); return /^[a-z_]/.test(n) ? n : 'colonne' + (i + 1); };
  return '<?xml version="1.0" encoding="UTF-8"?>\n<' + (nomBalise(titre || 'donnees', 0) || 'donnees') + '>\n' + T.map((t) => { const en = t[0].map(nomBalise); return '  <tableau>\n' + t.slice(1).map((r) => '    <ligne>' + r.map((v, i) => '<' + (en[i] || 'colonne' + (i + 1)) + '>' + xml(plain(v)) + '</' + (en[i] || 'colonne' + (i + 1)) + '>').join('') + '</ligne>').join('\n') + '\n  </tableau>'; }).join('\n') + '\n</' + (nomBalise(titre || 'donnees', 0) || 'donnees') + '>\n';
}
function makeRtf(content) {
  const esc = (x) => String(x).replace(/[\\{}]/g, (m) => '\\' + m).replace(/[\u0080-\uffff]/g, (ch) => '\\u' + (ch.charCodeAt(0) > 32767 ? ch.charCodeAt(0) - 65536 : ch.charCodeAt(0)) + '?');
  const ligne = (l) => {
    if (/^\s*\|.*\|\s*$/.test(l)) return l.trim().replace(/^\||\|$/g, '').split('|').map((c) => esc(plain(c).trim())).join('\\tab ') + '\\par';
    const h = l.match(/^#{1,6}\s*(.*)$/);
    return h ? '{\\b\\fs32 ' + esc(plain(h[1])) + '}\\par' : esc(plain(l).replace(/^\s*[-*]\s+/, '• ')) + '\\par';
  };
  const corps = String(content).replace(/\r/g, '').replace(/```\w*\n?/g, '').split('\n').filter((l) => !/^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(l)).map(ligne).join('\n');
  return '{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\fs24\n' + corps + '\n}';
}

export async function makeFile(fmt, content, title = 'onnaia', nomExact = '') {
  const base = nomExact ? String(nomExact).replace(/[\\/:*?"<>|]+/g, '-').trim().slice(0, 80) || 'onnaia' : slug(title) + '-' + stamp();
  const T = extractTables(content);
  if (fmt === 'txt') return { blob: new Blob([plain(content)], { type: 'text/plain;charset=utf-8' }), name: base + '.txt' };
  if (fmt === 'md') return { blob: new Blob([String(content)], { type: 'text/markdown;charset=utf-8' }), name: base + '.md' };
  if (fmt === 'json') {
    const j = extractJson(content);
    if (!j) throw new Error('Aucun JSON valide dans cette réponse');
    return { blob: new Blob([j], { type: 'application/json' }), name: base + '.json' };
  }
  if (fmt === 'code') {
    const c = extractCode(content);
    if (!c) throw new Error('Aucun bloc de code dans cette réponse');
    return { blob: new Blob([c.code], { type: 'text/plain;charset=utf-8' }), name: 'code-' + stamp() + '.' + (LANG_EXT[c.lang] || 'txt') };
  }
  if (fmt === 'csv') {
    if (!T.length) throw new Error('Aucun tableau dans cette réponse');
    const q = c => '"' + String(plain(c)).replace(/"/g, '""') + '"';
    const csv = T.map(t => t.map(r => r.map(q).join(';')).join('\r\n')).join('\r\n\r\n');
    return { blob: new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), name: base + '.csv' };
  }
  if (fmt === 'xlsx') {
    const X = await loadLib('xlsx');
    const wb = X.utils.book_new();
    const sheets = T.length ? T : [String(content).split('\n').map(l => [plain(l)])];
    sheets.forEach((t, i) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(t.map(r => r.map(c => plain(c)))), 'Tableau ' + (i + 1)));
    const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
    return { blob: new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name: base + '.xlsx' };
  }
  if (fmt === 'pdf') return { blob: await makePdf(content), name: base + '.pdf' };
  if (fmt === 'docx') return { blob: await makeDocx(content), name: base + '.docx' };
  if (fmt === 'html') return { blob: new Blob([pageHtml(content, title)], { type: 'text/html;charset=utf-8' }), name: base + '.html' };
  if (fmt === 'odt') return { blob: await makeOdt(content), name: base + '.odt' };
  if (fmt === 'ods') {
    if (!T.length) throw new Error('Aucun tableau dans cette réponse');
    const X = await loadLib('xlsx'), wb = X.utils.book_new();
    T.forEach((t, i) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(t.map(r => r.map(c => plain(c)))), 'Tableau ' + (i + 1)));
    return { blob: new Blob([X.write(wb, { bookType: 'ods', type: 'array' })], { type: 'application/vnd.oasis.opendocument.spreadsheet' }), name: base + '.ods' };
  }
  if (fmt === 'pptx') return { blob: await makePptx(content, title), name: base + '.pptx' };
  if (fmt === 'srt') return { blob: new Blob([makeSrt(content)], { type: 'application/x-subrip;charset=utf-8' }), name: base + '.srt' };
  if (fmt === 'xml') return { blob: new Blob([makeXml(content, title)], { type: 'application/xml;charset=utf-8' }), name: base + '.xml' };
  if (fmt === 'rtf') return { blob: new Blob([makeRtf(content)], { type: 'application/rtf' }), name: base + '.rtf' };
  throw new Error('Format inconnu : ' + fmt);
}

/** Enregistre un fichier : feuille de partage de l'iPhone (Enregistrer dans Fichiers) ou téléchargement. */
export async function saveBlob(blob, name) {
  try {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'share'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
  return 'download';
}

// ---------- CRÉER des images (reconnaissance de la demande ; la génération passe par Puter ou Cloudflare Flux) ----------
const IMG_REQ = /^(?:(?:peux|pourrais)[- ]tu\s+|(?:tu peux|pouvez[- ]vous|peux[- ]tu)\s+)?(?:me\s+)?(?:g[ée]n[èe]re[rz]?|cr[ée]e[rz]?|dessine[rz]?|fais|faire|fabrique[rz]?|imagine[rz]?|produis|produire|r[ée]alise[rz]?)(?:[- ]moi)?\s+(?:une?|des)\s+(?:image|photo|illustration|dessin|logo|affiche|portrait|paysage|visuel)s?\s*(?:de la |de l['’]|de |du |des |d['’]|sur |avec |montrant |repr[ée]sentant )?(.*)$/i;
// « Dessine-moi un chat » : le verbe dessiner suffit, même sans le mot « image ».
const DESSIN_REQ = /^(?:(?:peux|pourrais)[- ]tu\s+|tu peux\s+|pouvez[- ]vous\s+)?(?:me\s+)?dessine[rz]?(?:[- ]moi)?\s+(.{3,})$/i;
export function parseImageRequest(text) {
  const t = String(text).trim();
  const mi = t.match(IMG_REQ), m = mi || t.match(DESSIN_REQ);
  let p = m && m[1] ? m[1].replace(/[.!?\s]+$/, '').trim() : '';
  // « une image simple d'une maison » : le style placé avant « de » rejoint la fin (« une maison, simple ») au lieu de « simple d'une maison »
  const st = p.match(/^((?:tr[eè]s |assez |plut[oô]t )?(?:simple|r[ée]aliste|jolie?|belle?|beau|r[ée]elle?|dessin[ée]e?|minimaliste|color[ée]e?|mignonn?e?|dr[oô]le|en noir et blanc|en couleurs?|photor[ée]aliste|cartoon|artistique)(?: et [a-zéèêà]+)?)\s+(?:de |d['’]|du |des )(.+)$/i);
  if (st) p = st[2].trim() + ', ' + st[1].trim();
  // 3.6.3 (A-3) : logo, affiche, portrait… font partie de la demande : on les garde (« un logo simple pour un club de foot »,
  // et non « simple pour un club de foot »). Icône et carte sont déjà gardées par le chemin du routeur.
  const objet = mi ? t.match(/\b(une?|des)\s+((?:logo|affiche|portrait|ic[oô]ne|carte)s?)\b\s*(.*)$/i) : null;
  if (objet) p = (objet[1] + ' ' + objet[2] + (objet[3] ? ' ' + objet[3] : '')).replace(/[.!?\s]+$/, '').trim();
  return p.length >= 3 ? p : null;
}
export async function saveRemoteImage(url, name = 'onnaia-image.jpg') {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await saveBlob(await r.blob(), name);
  } catch (e) { window.open(url, '_blank'); return 'open'; }
}

// ---------- RECHERCHE WEB gratuite : Wikipédia + DuckDuckGo, recoupées ----------
const STOP = new Set('qui quel quelle quels quelles quoi que est ete sont etait etaient le la les un une des de du d l a au aux en et ou dans sur pour par avec sans ce cet cette ces se sa son ses ca cela c il elle ils elles on y ne pas plus comment combien quand pourquoi dis moi donne peux tu me te nous vous mon ma mes ton ta tes s t j m n qu'.split(' '));
export function searchQuery(text) {
  const w = norm(text).replace(/[?!.,;:"«»()]/g, ' ').split(' ').filter(x => x && !STOP.has(x));
  return w.join(' ').trim() || String(text);
}
export function isFactual(text) {
  const n = norm(text);
  if (n.length < 6 || n.length > 220) return false;
  // (v2.5) Une question générale (« quelle est la différence entre… », « c'est quoi… ») va directement à l'IA, qui demande
  // elle-même une recherche si elle en a besoin. On ne cherche d'avance que pour une personne précise (« qui est Marie Curie »).
  if (/^qui (est|etait|sont|etaient) [a-z]/.test(n) && /\s[A-ZÀ-Ý][a-zà-ÿ]+/.test(String(text).replace(/^\s*\S+/, ''))) return true;
  if (/\b(a gagne|ont gagne|remporte|a ete elu|a ete elue|est elu|est elue|qui a gagne)\b/.test(n) || /\b20(2[5-9]|3\d)\b/.test(n)) return true; // événement récent
  return /\b(gagnant|gagnante|vainqueur|president|premier ministre|capitale|population|date de|ne le|nait|mort|decede|inventeur|auteur|realisateur|champion|record|superficie|fonde|cree en)\b/.test(n);
}
async function wikiSearch(q, timeout) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch('https://fr.wikipedia.org/w/api.php?action=query&generator=search&gsrlimit=2&gsrsearch=' + encodeURIComponent(q) + '&prop=extracts&exintro=1&explaintext=1&exsentences=4&format=json&origin=*', { signal: ctl.signal });
    if (!r.ok) return null;
    const d = await r.json();
    const pages = Object.values((d.query && d.query.pages) || {}).sort((a, b) => (a.index || 9) - (b.index || 9));
    const words = norm(q).split(' ').filter(w => w.length >= 4);
    for (const p of pages) {
      const hay = norm((p.title || '') + ' ' + (p.extract || ''));
      if (p.extract && (!words.length || words.some(w => hay.includes(w)))) return { title: p.title, text: p.extract.slice(0, 700), url: 'https://fr.wikipedia.org/?curid=' + p.pageid };
    }
    return null;
  } finally { clearTimeout(t); }
}
/** Recherche web réelle via le Worker (Tavily/Brave si configurés + réponse instantanée DuckDuckGo), puis Wikipédia en direct. */
async function workerWeb(workerUrl, q, timeout, frais = false, actu = false) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout + 2500);
  try {
    const r = await fetch(workerUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'web', q, ...(frais ? { frais: true } : {}), ...(actu ? { actu: true } : {}) }), signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
/** La réponse dépend-elle du moment présent (personne en poste, dernier résultat, prix, actualité) ? */
export function estFrais(text) {
  const n = norm(text);
  if (n.length < 6 || n.length > 260) return false;
  return /\b(actuel|actuelle|actuels|actuelles|actuellement|en ce moment|a l heure actuelle|aujourd hui|cette (?:annee|semaine|saison)|ce mois ci|toujours en poste|en exercice|actualite|actualites|news|recemment)\b/.test(n)
    || /\b(?:dernier|derniere|derniers|dernieres|prochain|prochaine)s? (?:ballon|vainqueur|gagnant|gagnante|champion|championne|resultat|resultats|match|matchs|election|elections|film|album|iphone|version|modele|episode|saison|nouvelle|nouvelles|sondage|record|seisme|tremblement|coupe|tournoi|grand prix|jeux|sortie|mise a jour|loi|reforme|budget|gouvernement|remaniement)\b/.test(n)
    || /\bqui (?:est|sont) (?:le|la|l|les) (?:president|presidente|premier|premiere|ministre|ministres|pdg|patron|patronne|directeur|directrice|maire|champion|championne|entraineur|selectionneur|roi|reine|pape|chancelier|chanceliere)\b|\bqui (?:dirige|gouverne|preside)\b/.test(n)
    || /\b(?:prix|cours|valeur|cotation) (?:du|de la|de l|des|d un|d une) (?:bitcoin|ethereum|crypto|action|actions|bourse|cac|or|argent|petrole|baril|essence|gazole|diesel|electricite|gaz|euro|dollar|livre|yen|immobilier|loyer)\b/.test(n)
    || /\b(?:score|classement|resultat|resultats) (?:du|de la|de l|des) /.test(n);
}
// v3 : requetes = recherches supplémentaires reformulées par une IA (fusionnées, doublons retirés) ;
// lire = nombre de pages lues en ENTIER via le relais (seuls leurs passages utiles sont gardés : peu de jetons, réponse complète).
export async function searchWeb(question, { timeout = 6000, workerUrl = '', workerWebOk = false, frais = null, requetes = [], lire = 0 } = {}) {
  let q = searchQuery(question);
  // Actualité : on cherche avec l'année en cours, et le relais privilégie les pages récentes.
  const fr = frais == null ? estFrais(question) : !!frais, an = String(new Date().getFullYear());
  // « actualité du jour », « les infos », « quoi de neuf » : le relais cherche dans les articles de presse récents
  const actu = /\b(actualite|actualites|actus?|infos? du jour|informations du jour|news|nouvelles du jour|dernieres nouvelles|quoi de neuf|ce qui se passe)\b/.test(norm(question));
  // Un prix, un cours, un taux : « aujourd'hui » (l'année ramenait des prévisions au lieu du prix du jour).
  const prix = /\b(prix|cours|cotation|taux|valeur|combien vaut|combien coute)\b/.test(norm(question));
  if (fr && !actu && !q.includes(an)) q = (q + ' ' + (prix ? "aujourd'hui" : an)).trim();
  // Mots-clés de la question : une recherche complémentaire ou un résultat qui n'en contient aucun est hors sujet.
  const cles = searchQuery(question).split(' ').filter((x) => x.length >= 4 && !/^\d+$/.test(x));
  const pertinent = (t) => !cles.length || cles.some((k) => norm(t).includes(k));
  requetes = (requetes || []).map((x) => String(x || '').trim()).filter((x) => x.split(/\s+/).length >= 2 && pertinent(x));
  const erreurs = {};
  const [wiki, w] = await Promise.all([
    wikiSearch(searchQuery(question), timeout).catch((e) => { erreurs.wikipedia = String(e && e.message || e); return null; }),
    (workerUrl && workerWebOk ? workerWeb(workerUrl, q, timeout, fr, actu) : Promise.resolve(null)).catch((e) => { erreurs.web = String(e && e.message || e); return null; })
  ]);
  // Recherches reformulées : chaque résultat nouveau s'ajoute ; une page trouvée par plusieurs recherches remonte.
  if (w && workerUrl && workerWebOk && requetes && requetes.length) {
    const autres = await Promise.allSettled(requetes.slice(0, 3).map((x) => workerWeb(workerUrl, (fr && !prix && !String(x).includes(an) ? x + ' ' + an : x), timeout, fr, false)));
    const score = new Map(); (w.resultats || []).forEach((x, i) => x && x.url && score.set(x.url, 1 / (i + 1.5)));
    for (const a of autres) if (a.status === 'fulfilled' && a.value && Array.isArray(a.value.resultats)) a.value.resultats.forEach((x, i) => { if (!x || !x.url || !pertinent((x.titre || '') + ' ' + (x.extrait || '') + ' ' + x.url)) return; if (!score.has(x.url)) (w.resultats ||= []).push(x); score.set(x.url, (score.get(x.url) || 0) + 1 / (i + 1.5)); });
    w.resultats = (w.resultats || []).sort((a, b) => (score.get(b.url) || 0) - (score.get(a.url) || 0)).slice(0, 8);
  }
  // Lecture des meilleures pages en entier (en parallèle) : si une page ne s'ouvre pas, son extrait suffit.
  if (w && lire > 0 && workerUrl && Array.isArray(w.resultats)) {
    const tops = w.resultats.filter((x) => x && x.url).slice(0, lire);
    const pages = await Promise.allSettled(tops.map((x) => readPage(workerUrl, x.url, 9000)));
    pages.forEach((p, i) => { const t = p.status === 'fulfilled' && p.value && !p.value.erreur && p.value.texte; if (t) tops[i].extrait = passagesUtilesWeb(t, question + ' ' + (requetes || []).join(' '), 2600); });
  }
  const ddg = w && w.instantane ? { text: w.instantane.texte, source: w.instantane.source || '', url: w.instantane.url || '' } : null;
  const web = w && Array.isArray(w.resultats) ? w.resultats.filter((x) => x && x.url && x.extrait) : [];
  // Une seule liste numérotée [1], [2]… : la même pour l'IA (qui cite les numéros) et pour l'affichage des sources.
  const items = [];
  web.forEach((x) => items.push({ t: x.titre || x.url, u: x.url, site: hote(x.url), date: x.date || '', texte: x.extrait }));
  if (wiki) items.push({ t: 'Wikipédia — ' + wiki.title, u: wiki.url, site: 'fr.wikipedia.org', date: '', texte: wiki.text });
  if (ddg) items.push({ t: ddg.source || 'DuckDuckGo', u: ddg.url || '', site: ddg.url ? hote(ddg.url) : 'duckduckgo.com', date: '', texte: ddg.text });
  const jour = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  // 3.9.2 (relais v21) : réserve de recherche web du jour atteinte → Wikipédia et DuckDuckGo seulement ; l'IA le dit simplement
  const reserveWeb = !!(w && w.reserve_epuisee);
  const sources = items.filter((x) => x.u).map((x) => ({ t: x.t, u: x.u }));
  const lignes = items.map((x, i) => '[' + (i + 1) + '] ' + x.t + ' (' + x.site + (x.date ? ', publié le ' + dateFr(x.date) : '') + ') : ' + x.texte);
  return {
    wiki, ddg, web, sources, erreurs, found: items.length, frais: fr,
    summary: '📖 Wikipédia ' + (wiki ? '✓' : '✗') + ' · 🌐 Web ' + (web.length ? '✓ (' + web.length + ')' : '✗') + ' · 🦆 DuckDuckGo ' + (ddg ? '✓' : '✗'),
    context: (items.length ? "Résultats de la recherche Internet faite par Onnaïa aujourd'hui (" + jour + "), numérotés :\n" + lignes.join('\n') + "\n\nConsigne : appuie ta réponse sur ces sources et cite-les par leur numéro entre crochets, comme [1] ou [2][3], juste après l'information. " + (fr ? "La question porte sur la situation ACTUELLE : des sources anciennes peuvent décrire une situation dépassée ; donne la priorité à l'information la plus récente (datée, ou présentée comme actuelle par une source récente), et précise sa date si tu la connais. " : "") + "Si les sources se contredisent, dis-le et explique laquelle est la plus fiable ; si elles ne répondent pas à la question, dis-le clairement. N'invente rien qui ne soit pas dans les sources." : '') + (reserveWeb ? "\n\nNote : la recherche web complète d’Onnaïa est en pause pour aujourd'hui (réserve du jour atteinte) ; seules les sources gratuites ci-dessus ont été consultées. Dis-le en une courte phrase si l'information risque d'être incomplète ou datée." : '')
  };
}

// Les paragraphes d'une page les plus utiles pour la question, dans un budget de caractères (le reste n'est pas envoyé).
function passagesUtilesWeb(texte, demande, budget) {
  const mots = new Set(norm(demande).split(' ').filter((m) => m.length > 3));
  const paras = String(texte || '').split(/\n{2,}|\n(?=#)/).map((p) => p.trim()).filter((p) => p.length > 40);
  if (paras.join('\n\n').length <= budget) return paras.join('\n\n');
  const note = paras.map((p, i) => { const m = norm(p).split(' '); let s = 0; for (const x of m) if (mots.has(x)) s++; return { i, p, s: s / Math.sqrt(m.length + 5) + (i < 3 ? 0.3 : 0) + (/\b(19|20)\d\d\b/.test(p) ? 0.15 : 0) }; });
  const garde = []; let t = 0; for (const x of note.sort((a, b) => b.s - a.s)) { if (t + x.p.length > budget) continue; garde.push(x); t += x.p.length; if (t > budget * 0.95) break; }
  return garde.sort((a, b) => a.i - b.i).map((x) => x.p).join('\n[…]\n');
}
const hote = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const dateFr = (d) => { const x = new Date(d); return isNaN(x) ? String(d).slice(0, 20) : x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); };
/** Lit une page web (adresse collée par l'utilisateur) via le Worker. -> { url, titre, texte } ou { erreur } */
export async function readPage(workerUrl, adresse, timeout = 12000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(workerUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'page', url: adresse }), signal: ctl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.erreur) return { erreur: j.erreur || j.error || 'page illisible' };
    return j;
  } catch (e) { return { erreur: e && e.name === 'AbortError' ? 'délai dépassé' : 'page injoignable' }; }
  finally { clearTimeout(t); }
}
export const urlDans = (t) => { const m = String(t).match(/https?:\/\/[^\s<>"')\]]+/i); return m ? m[0].replace(/[.,;:!?]+$/, '') : null; };
/** La question demande-t-elle une information fraîche ou une recherche explicite ? */
export function needsWeb(text) {
  const n = norm(text);
  if (n.length < 6 || n.length > 260) return false;
  if (/\b(cherche|recherche|trouve|va chercher|regarde)\b.*\b(web|internet|google|en ligne|sur le net)\b/.test(n) || /\bsur (le )?(web|internet|net)\b/.test(n)) return true;
  return /\b(actualite|actualites|news|dernieres nouvelles|aujourd hui|en ce moment|actuellement|cette semaine|ce mois|cette annee|derniere version|dernier(e)? (sorti|film|album|resultat)|prix (de|du|des)|cours (de|du)|resultat(s)? (du|de la|des)|score (du|de|des)|classement|sorti en 202\d)\b/.test(n);
}
