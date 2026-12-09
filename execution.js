// ONNAÏA — exécution de code sur l'appareil (Python avec Pyodide, licence MPL 2.0, et JavaScript).
// SÉCURITÉ : un code écrit par une IA peut être piégé (ex. instruction cachée dans une page web lue). Il s'exécute donc
// dans un BAC À SABLE : un cadre isolé (origine opaque) qui n'a accès ni à la page, ni aux conversations, ni au stockage
// d’Onnaïa, et dont le réseau est bloqué (seul le serveur public qui fournit Python est autorisé). Le code tourne dans un
// Web Worker à l'intérieur du cadre : la page ne fige jamais, et un code trop long est arrêté en détruisant le cadre.
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

const SOURCE_PY = `const PYODIDE=${JSON.stringify(PYODIDE)};let pret=null;
const charger=()=>(pret??=(async()=>{postMessage({type:"progression",texte:"Chargement de Python (première fois : quelques secondes)…"});importScripts(PYODIDE+"pyodide.js");const py=await loadPyodide({indexURL:PYODIDE});py.FS.mkdirTree("/data");return py})());
const AVANT="import sys, io, base64\\n_onnaia_sortie = io.StringIO()\\nsys.stdout = _onnaia_sortie\\nsys.stderr = _onnaia_sortie\\ntry:\\n    import matplotlib\\n    matplotlib.use('AGG')\\nexcept Exception:\\n    pass\\n";
const APRES="_onnaia_images = []\\ntry:\\n    import matplotlib.pyplot as _plt\\n    for _n in _plt.get_fignums():\\n        _b = io.BytesIO()\\n        _plt.figure(_n).savefig(_b, format='png', dpi=110, bbox_inches='tight')\\n        _onnaia_images.append(base64.b64encode(_b.getvalue()).decode())\\n    _plt.close('all')\\nexcept Exception:\\n    pass\\n";
onmessage=async e=>{const {id,code,fichiers=[]}=e.data;try{const py=await charger();for(const f of fichiers)py.FS.writeFile("/data/"+f.nom,new Uint8Array(f.data));
postMessage({type:"progression",id,texte:"Préparation des bibliothèques…"});await py.loadPackagesFromImports(code);if(/read_excel|openpyxl/.test(code))await py.loadPackage("openpyxl");await py.runPythonAsync(AVANT);let erreur=null,res=null;
try{const r=await py.runPythonAsync(code);if(r!==undefined&&r!==null)res=String(r).slice(0,5000);try{r&&r.destroy&&r.destroy()}catch{}}catch(x){erreur=String(x&&x.message||x).split("\\n").filter(l=>!/^\\s*File "\\/lib\\/|_pyodide|pyodide\\/|^Traceback/.test(l)).slice(-8).join("\\n")}
await py.runPythonAsync(APRES);const sortie=String(py.globals.get("_onnaia_sortie").getvalue()).slice(0,20000);const images=py.globals.get("_onnaia_images").toJs().map(b=>"data:image/png;base64,"+b).slice(0,6);
postMessage({type:"resultat",id,ok:!erreur,sortie:sortie+(res&&!sortie.includes(res)?(sortie?"\\n":"")+res:""),erreur,images})}catch(x){postMessage({type:"resultat",id,ok:false,sortie:"",erreur:"Python indisponible : "+String(x&&x.message||x).slice(0,200),images:[]})}};`;

const SOURCE_JS = `onmessage=async e=>{const {id,code}=e.data,lignes=[];const f=(...a)=>lignes.push(a.map(x=>{try{return typeof x==="string"?x:JSON.stringify(x,null,1)}catch{return String(x)}}).join(" "));
self.console={log:f,info:f,warn:f,error:f,table:f,debug:f};let res,err=null;try{res=await (0,eval)("(async()=>{"+code+"\\n})()")}catch(x){err=String(x&&x.stack||x).split("\\n").slice(0,4).join("\\n")}
if(res!==undefined&&!err)lignes.push("→ "+(typeof res==="string"?res:JSON.stringify(res)));postMessage({type:"resultat",id,ok:!err,sortie:lignes.join("\\n").slice(0,20000),erreur:err,images:[]})};`;

const CADRE = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net; worker-src blob:; connect-src https://cdn.jsdelivr.net"><script>
const PY=${JSON.stringify(SOURCE_PY).replace(/</g, "\\u003c")},JS=${JSON.stringify(SOURCE_JS).replace(/</g, "\\u003c")};let py=null;
const mk=s=>new Worker(URL.createObjectURL(new Blob([s],{type:"text/javascript"})));
onmessage=e=>{const d=e.data||{};try{if(d.lang==="python"){if(!py){py=mk(PY);py.onmessage=m=>parent.postMessage(m.data,"*")}py.postMessage(d,(d.fichiers||[]).map(f=>f.data))}else{const w=mk(JS);w.onmessage=m=>{parent.postMessage(m.data,"*");w.terminate()};w.postMessage(d)}}catch(x){parent.postMessage({type:"resultat",id:d.id,ok:false,sortie:"",erreur:"Exécution impossible sur ce navigateur : "+String(x&&x.message||x),images:[]},"*")}};
parent.postMessage({type:"pret"},"*");<\/script>`;

let cadre = null, pret = null, n = 0;
const attente = new Map();
function bacASable() {
  if (cadre && cadre.isConnected) return pret;
  cadre = document.createElement("iframe");
  cadre.setAttribute("sandbox", "allow-scripts"); // pas d'allow-same-origin : aucune donnée d’Onnaïa accessible
  cadre.setAttribute("aria-hidden", "true"); cadre.tabIndex = -1;
  cadre.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none";
  pret = new Promise((ok) => { attente.set("pret", { ok }); });
  cadre.srcdoc = CADRE;
  document.body.appendChild(cadre);
  return pret;
}
addEventListener("message", (e) => {
  if (!cadre || e.source !== cadre.contentWindow) return; // seuls les messages du bac à sable comptent
  const d = e.data || {};
  if (d.type === "pret") { const a = attente.get("pret"); if (a) { attente.delete("pret"); a.ok(); } return; }
  if (d.type === "progression") { for (const [k, a] of attente) if (k !== "pret" && a.onProgress) a.onProgress(d.texte); return; }
  const a = attente.get(d.id); if (!a) return;
  attente.delete(d.id); clearTimeout(a.minuteur);
  a.ok({ ok: !!d.ok, sortie: String(d.sortie || ""), erreur: d.erreur ? String(d.erreur) : null, images: (d.images || []).filter((x) => /^data:image\/png;base64,/.test(x)) });
});
function detruire() { try { cadre && cadre.remove(); } catch {} cadre = null; pret = null; }
function executer(lang, code, { fichiers = [], delai, onProgress = null } = {}) {
  return new Promise(async (ok) => {
    const id = ++n;
    const minuteur = setTimeout(() => { attente.delete(id); detruire(); ok({ ok: false, sortie: "", erreur: "Exécution arrêtée : plus de " + Math.round(delai / 1000) + " s (boucle infinie ?)", images: [] }); }, delai);
    attente.set(id, { ok, minuteur, onProgress });
    await bacASable();
    const fs = fichiers.map((f) => ({ nom: String(f.nom).replace(/[^\w.\-]/g, "_"), data: f.data instanceof ArrayBuffer ? f.data.slice(0) : new ArrayBuffer(0) }));
    cadre.contentWindow.postMessage({ lang, id, code: String(code), fichiers: fs }, "*", fs.map((f) => f.data));
  });
}
/** Python (pandas, numpy, matplotlib… chargés à la demande). fichiers : [{ nom, data: ArrayBuffer }] copiés dans /data. */
export const executerPython = (code, o = {}) => executer("python", code, { delai: 120000, ...o });
/** JavaScript, dans un worker jetable du bac à sable. */
export const executerJS = (code, o = {}) => executer("js", code, { delai: 10000, ...o });
export const langageExecutable = (l) => /^(py|python|python3)$/i.test(l) ? "python" : /^(js|javascript|mjs|node)$/i.test(l) ? "js" : null;
