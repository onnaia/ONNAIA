// style-image.js — ONNAÏA 3.7.2 : style d'image voulu, description enrichie, modification de l'image précédente (fonctions pures).
// ---------- 3.7.2 : style voulu et description enrichie ----------
// Journal : « dans un style réaliste » donnait un DESSIN (Flux comprend « realistic style » comme une illustration soignée).
// Vérifié avec le vrai relais : la même demande écrite comme une photo (« Professional photograph of…, natural lighting… ») donne
// une vraie photo. Le style demandé (dessin, manga, aquarelle, logo…) est toujours respecté.
const sansAccents = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ");
const DESSIN_RE = /\b(?:dessin|dessins|dessine|dessiner|dessinee?s?|cartoon|manga|anime|bd|bande dessinee|comics?|illustration|illustre|aquarelle|peinture|peint|a l huile|croquis|esquisse|crayon|fusain|pixel ?art|3d|pixar|disney|kawaii|chibi|vectoriel|flat design|logo|icone|emoji|clipart|coloriage|tatouage|sticker|autocollant|ghibli|line art|low poly|origami|vitrail|caricature|drawing|painting|watercolou?r|sketch|illustrated|vector|icon)\b/;
const PHOTO_RE = /\b(?:realiste|realistes|realisme|hyper ?realistes?|photo ?realistes?|photo|photos|photographie|photographique|reel|reelle|reels|reelles|en vrai|vraie? photo|realistic|photorealistic|photograph|photography|cinematographique|cinematic)\b/;
const DESSIN_FORT = /\b(?:cartoon|manga|anime|aquarelle|watercolou?r|pixel ?art|logo|ghibli|kawaii|chibi|bd|bande dessinee|pixar|disney|vectoriel|coloriage|clipart|caricature)\b/;
/** "photo" (réalisme voulu), "dessin" (style dessiné demandé) ou "neutre" */
export function styleImage(t) {
  const n = sansAccents(t);
  if (PHOTO_RE.test(n) && !DESSIN_FORT.test(n)) return "photo";
  if (DESSIN_RE.test(n)) return "dessin";
  return "neutre";
}
/** Description anglaise enrichie selon le style voulu (fr : la demande d'origine, pour lire le style). */
export function enrichirPrompt(en, fr = "") {
  let p = String(en || "").trim().replace(/[\s.]+$/, "");
  const s = styleImage(fr + " " + p);
  if (s === "photo") {
    p = p
      .replace(/^(?:please\s+)?(?:create|generate|make|draw|design|produce|imagine)\s+(?:me\s+)?(?:an?\s+)?(?:(?:realistic|photorealistic)\s+)?(?:image|picture|photo|photograph)?\s*(?:of\s+)?/i, "")
      .replace(/^(?:an?\s+)?(?:(?:hyper-?|photo-?)?realistic\s+)?(?:image|picture|photo|photograph)\s+of\s+/i, "")
      .replace(/,?\s*\b(?:in\s+(?:an?\s+)?)?(?:(?:hyper|photo)-?)?realistic(?:\s+style)?\b/gi, "")
      .replace(/,?\s*\b(?:in\s+)?(?:a\s+)?(?:photo|photographic)\s+style\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .replace(/^[,\s]+|[,\s]+$/g, "")
      .replace(/^(?:A|An|The) /, (m) => m.toLowerCase());
    const nb = /\b(?:noir et blanc|noir blanc|black and white|black-and-white|monochrome|sepia|niveaux de gris|grayscale|greyscale)\b/.test(sansAccents(fr + " " + p).replace(/-/g, " "));
    return ((nb ? "Black and white photograph of " : "Professional photograph of ") + p + ", photorealistic, real-world scene, shot on a full-frame DSLR camera, 50mm lens, natural lighting, realistic textures and materials, sharp focus, high detail, " + (nb ? "monochrome, black and white, no color" : "true-to-life colors")).slice(0, 990);
  }
  // Logo : Flux écrit mal les lettres (journal de simulation : « SO CER CLUBS ») → emblème sans texte, sauf texte demandé entre guillemets
  if (s === "dessin" && /\b(?:logo|icone|embleme|blason|ecusson|badge|icon|emblem)\b/.test(sansAccents(fr + " " + p)) && !/["«“]/.test(fr))
    return (p + ", flat vector emblem, simple bold shapes, limited color palette, centered on a plain white background, no text, no letters, no words").slice(0, 990);
  if (s === "dessin") return (p + ", high quality, detailed, clean composition, consistent art style").slice(0, 990);
  const nb2 = /\b(?:noir et blanc|black and white|monochrome|sepia|niveaux de gris|grayscale)\b/.test(sansAccents(fr + " " + p).replace(/-/g, " "));
  return (p + ", high quality, highly detailed, sharp focus, natural lighting, balanced composition" + (nb2 ? ", black and white, monochrome" : "")).slice(0, 990);
}
/** Une demande courte qui MODIFIE l'image précédente (« Rends l'image plus réaliste », « ajoute un chapeau », « en noir et blanc »). */
export function estModifImage(texte) {
  const n = sansAccents(texte).replace(/\s+/g, " ").trim();
  if (!n || n.split(" ").length > 16) return false;
  if (/\b(?:pdf|word|excel|docx|fichier|telecharge)\b/.test(n)) return false;
  if (/\b(?:une?|des) (?:nouvelle |autre )?(?:image|photo|dessin|illustration|logo|affiche)s? (?:d |de |du |des )/.test(n)) return false; // nouvelle image d'autre chose
  if (/^(?:pourquoi|comment|qu est|quest|c est quoi|qui |que |quel)/.test(n)) return false;
  return /^(?:et |mais |alors |maintenant |ok |peux tu |tu peux |pourrais tu |stp |svp )*(?:rends?|rendez|fais|fait|mets|met|ajoute|rajoute|enleve|retire|supprime|change|modifie|refais|ameliore|transforme|remplace|colorie|garde|corrige|recommence|plus|moins|avec|sans|en (?:noir|couleur|style|mode|version|plus|moins|hiver|ete|automne|printemps|nuit|jour|gros|portrait|paysage)|version|style|la meme|le meme|pareil|idem|encore)\b/.test(n);
}

