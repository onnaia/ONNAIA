# onnaia_medias.py — Vidéo (avec son) et musique d’ONNAÏA, sur Modal.
#   Vidéo   : LTX-2.5 de Lightricks (version rapide « distilled », LTX-2 Community License), carte H100.
#             Image et son créés ensemble. 1280×704 (ou 704×1280 en portrait), 24 images/s, plans de 10 s au plus.
#             Une vidéo plus longue (jusqu'à 60 s) est faite de plans enchaînés : chacun part de la dernière image du
#             précédent, puis le tout est monté avec le son (petit fondu de son à chaque raccord).
#             Photo → vidéo : la photo devient la première image.  Option « sans son » : piste son retirée au montage.
#   Son     : ajouter une bande son à une vidéo existante (20 s au plus) : l'image est gardée telle quelle, seul le
#             son est créé par LTX-2.5 (« retake » avec l'image gelée), puis recollé sur la vidéo d'origine.
#   Montage : plusieurs vidéos de l'utilisateur assemblées en un seul film (fondu image et son), sans carte graphique.
#   Musique : ACE-Step 1.5 XL (MIT). « rapide » : turbo, 8 étapes ; « qualite » : sft, 50 étapes. 10 s à 10 min.
# Le volume du son est mis à niveau automatiquement (norme EBU R128) sur toutes les vidéos rendues.
# Les cartes graphiques ne tournent que pendant une création, puis s'arrêtent seules après 60 s sans demande.
# Les temps (chargement, création, montage) sont écrits dans les journaux de Modal, lignes « [mesure] ».
# Accès privé : seul le relais d’Onnaïa (clé « Proxy Token » de Modal) peut appeler l'API.
#   POST /depot?id=…&n=…  (corps : un morceau brut de vidéo, 12 Mo au plus) → {id}  (id vide au 1er morceau)
#   POST /lancer {type: "video", plans:[{prompt, secondes}], format?, image? (base64), son?}
#               {type: "son", depot, prompt}       {type: "monter", depots: [id, …]}
#               {type: "musique", niveau, caption, paroles?, langue?, duree?}                     → {id}
#   GET  /etat?id=…    → {etat: "en_cours"} | {etat: "fini", taille} | {etat: "erreur", erreur}
#   GET  /fichier?id=… → le fichier (video/mp4 ou audio/mpeg)
# Installation (faite par GitHub) : modal deploy, puis modal run …::preparer qui télécharge les modèles sans carte graphique.
import functools
import json
import math
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path

import modal

app = modal.App(os.environ.get("ONNAIA_APP", "onnaia-medias"))  # ONNAIA_APP : appli d'essai séparée, la vraie n'est pas touchée

# Limites (réglables ici)
SECONDES_PLAN = 10  # un plan LTX : 10 s au plus (241 images)
SECONDES_VIDEO_MAX = 60  # une vidéo demandée : 60 s au plus
SON_SECONDES_MAX, SON_MO_MAX = 20, 20  # « ajouter le son »
MONTAGE_SECONDES_MAX, MONTAGE_MO_MAX, MONTAGE_VIDEOS_MAX = 300, 150, 30  # « monter mes vidéos »
MORCEAU_MO_MAX, DEPOT_MO_MAX = 12, 160  # dépôt d'une vidéo par morceaux (le relais n'accepte que 16 Mo par envoi)
FONDU = 0.5  # fondu entre deux vidéos montées (s)
FPS = 24


def _mesure(quoi: str, t0: float, detail: str = ""):
    print(f"[mesure] {quoi} : {time.perf_counter() - t0:.0f} s {detail}".rstrip(), flush=True)


def _demarrage_sur(charger):
    """Une erreur au démarrage (mémoire, téléchargement…) est gardée et renvoyée à la création, au lieu de faire
    redémarrer la carte graphique en boucle (chaque redémarrage est facturé)."""

    @functools.wraps(charger)
    def f(self):
        t0 = time.perf_counter()
        try:
            self.panne = None
            charger(self)
            _mesure("chargement " + type(self).__name__, t0)
        except Exception as e:  # noqa: BLE001
            self.panne = f"{type(e).__name__}: {e}"[:300]

    return f


def _verifier(self):
    if getattr(self, "panne", None):
        raise RuntimeError("le modèle n'a pas pu démarrer : " + self.panne)


# ---------- Outils vidéo (ffmpeg) ----------
def _ffmpeg(*args, cwd=None):
    r = subprocess.run(["ffmpeg", "-y", "-v", "error", *args], cwd=cwd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError("montage impossible : " + (r.stderr or "ffmpeg")[-300:])


def _infos(chemin) -> dict:
    """Durée, taille de l'image et présence d'un son, lues par ffprobe."""
    r = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", str(chemin)],
                       capture_output=True, text=True)
    try:
        d = json.loads(r.stdout or "{}")
    except ValueError:
        d = {}
    video = next((s for s in d.get("streams", []) if s.get("codec_type") == "video"), None)
    if not video:
        raise ValueError("ce fichier n'est pas une vidéo lisible")
    duree = float(d.get("format", {}).get("duration") or video.get("duration") or 0)
    rot = 0
    for side in video.get("side_data_list", []) or []:
        rot = int(abs(float(side.get("rotation", 0) or 0))) % 180 or rot
    l, h = int(video.get("width") or 0), int(video.get("height") or 0)
    if rot == 90:  # vidéo de téléphone tournée : largeur et hauteur affichées sont inversées
        l, h = h, l
    return {"duree": duree, "largeur": l, "hauteur": h, "codec": video.get("codec_name", ""),
            "son": any(s.get("codec_type") == "audio" for s in d.get("streams", []))}


NIVEAU_SON = "loudnorm=I=-16:TP=-1.5:LRA=11"  # volume mis à niveau (les bruitages de LTX-2.5 sortent souvent trop faibles)


def _sans_paroles(prompt: str) -> str:
    """Plan qui prolonge le précédent : les paroles entre guillemets ne sont pas redites."""
    p = re.sub(r"[^.!?\"«“]*[\"«“][^\"»”]*[\"»”]\s*[.!?]?", " ", prompt)
    return re.sub(r"\s+", " ", p).strip() + " The scene continues naturally: same characters, same place, same light " \
        "and the same sound ambience."


def _decoupe(secondes: float) -> list[float]:
    """Durée d'un plan demandé → plans de 10 s au plus (ex. 25 s → 10, 10, 5)."""
    secondes = max(2.0, float(secondes))
    n = math.ceil(secondes / SECONDES_PLAN - 1e-6)
    base = [SECONDES_PLAN] * (n - 1)
    return base + [max(2.0, secondes - sum(base))]


def _images(secondes: float) -> int:
    """LTX veut 8k+1 images ; 24 images/s."""
    return 8 * max(2, round(secondes * FPS / 8)) + 1


def _assembler_plans(clips: list[bytes], avec_son: bool) -> bytes:
    """Plans enchaînés → une vidéo : la 1re image d'un plan prolongé (copie de la dernière du précédent) est retirée,
    le son de chaque plan est raccordé par un très court fondu (pas de clic), puis volume mis à niveau."""
    with tempfile.TemporaryDirectory() as d:
        entrees, filtres = [], []
        for i, c in enumerate(clips):
            (Path(d) / f"{i}.mp4").write_bytes(c)
            entrees += ["-i", f"{i}.mp4"]
            coupe = f"trim=start_frame=1,setpts=PTS-STARTPTS," if i else ""
            filtres.append(f"[{i}:v]{coupe}format=yuv420p[v{i}]")
            if avec_son:
                debut = f"atrim=start={1 / FPS:.4f},asetpts=PTS-STARTPTS," if i else ""
                # Chaque plan est mis au même niveau avant le raccord : sans ça, les plans prolongés (sans paroles)
                # sortaient 15 à 20 dB plus bas que le premier (essai réel du 09/12).
                niveau = "loudnorm=I=-18:TP=-2:LRA=11," if len(clips) > 1 else ""
                filtres.append(f"[{i}:a]{debut}{niveau}aresample=48000,afade=t=in:d=0.03,areverse,afade=t=in:d=0.03,areverse[a{i}]")
        n = len(clips)
        # Après le raccord (concat), ffmpeg perd la cadence de 24 images/s : x264 croyait alors la vidéo à un million
        # d'images/s et écrivait le niveau H.264 6.2, que l'iPhone refuse de lire (vidéos de plus de 10 s noires et
        # impossibles à télécharger, 17/12). Les images sont donc renumérotées à 24 images/s exactement (ni doublée ni
        # perdue), et le niveau 4.1, lu par tous les iPhone, est imposé.
        cadence = f";[vc]settb=1/{FPS},setpts=N[v]"
        if avec_son:
            graphe = ";".join(filtres) + ";" + "".join(f"[v{i}][a{i}]" for i in range(n)) + \
                f"concat=n={n}:v=1:a=1[vc][a0];[a0]{NIVEAU_SON},aresample=48000[a]" + cadence
            sorties = ["-map", "[v]", "-map", "[a]", "-c:a", "aac", "-b:a", "192k"]
        else:
            graphe = ";".join(filtres) + ";" + "".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0[vc]" + cadence
            sorties = ["-map", "[v]", "-an"]
        _ffmpeg(*entrees, "-filter_complex", graphe, *sorties, "-r", str(FPS), "-c:v", "libx264",
                "-profile:v", "high", "-level:v", "4.1", "-crf", "18", "-preset", "medium",
                "-movflags", "+faststart", "fin.mp4", cwd=d)
        return (Path(d) / "fin.mp4").read_bytes()


def _derniere_image(mp4: bytes) -> bytes:
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "v.mp4").write_bytes(mp4)
        _ffmpeg("-sseof", "-0.1", "-i", "v.mp4", "-frames:v", "1", "-update", "1", "fin.png", cwd=d)
        return (Path(d) / "fin.png").read_bytes()


# ---------- Vidéo : LTX-2.5 ----------
LTX = "/ltx"
LTX_VERSION = "c3a7efb18256cba2d76cc32f5b47811d7c9ad642"  # version du code de Lightricks testée le 08/12/2026
POIDS = "/poids"
cache_ltx = modal.Volume.from_name("onnaia-ltx-cache", create_if_missing=True)
LTX_DEPOT = "Lightricks/LTX-2.5"
FICHIERS = {"transformer": "diffusion_models/ltx-2.5-22b-distilled-transformer-bf16.safetensors",
            "texte": "text_encoders/gemma4-12b-with-proj-ltx-2.5-bf16.safetensors",
            "vae_video": "vae/ltx-2.5-video-vae-conv-bf16.safetensors",
            "vae_son": "vae/ltx-2.5-audio-vae-bf16.safetensors",
            "agrandir": "latent_upscale_models/ltx-2.5-latent-spatial-upscaler-x2-bf16-1.0.safetensors"}
image_ltx = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("git", "ffmpeg")
    .pip_install("torch==2.8.0", "torchvision==0.23.0", "torchaudio==2.8.0")
    .run_commands(f"git clone https://github.com/Lightricks/LTX-2 {LTX} && cd {LTX} && git checkout {LTX_VERSION}",
                  f"pip install -e {LTX}/packages/ltx-core -e {LTX}/packages/ltx-pipelines")
    .pip_install("hf_transfer==0.1.9", "huggingface_hub[hf_transfer]", "pillow")
    .env({"HF_HOME": POIDS + "/hf", "HF_HUB_ENABLE_HF_TRANSFER": "1",
          "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True"})
)
ARGS_LTX = ["--transformer-path", f"{POIDS}/{FICHIERS['transformer']}", "--text-encoder-path", f"{POIDS}/{FICHIERS['texte']}",
            "--video-vae-path", f"{POIDS}/{FICHIERS['vae_video']}", "--audio-vae-path", f"{POIDS}/{FICHIERS['vae_son']}",
            "--spatial-upsampler-path", f"{POIDS}/{FICHIERS['agrandir']}"]


@app.cls(gpu="H100", memory=131072, image=image_ltx, volumes={POIDS: cache_ltx}, scaledown_window=60, timeout=1800)
class Video:
    @modal.enter()
    @_demarrage_sur
    def charger(self):
        import sys

        os.chdir(LTX)
        from ltx_pipelines import distilled as D

        # Mêmes réglages que la commande officielle « python -m ltx_pipelines.distilled » (essai du 08/12/2026)
        sys.argv = ["ltx", *ARGS_LTX, "--prompt", "-", "--output-path", "/tmp/-.mp4"]
        params = D.resolve_cli_params(distilled=True)
        parser = D.add_chunk_layout_args(D.add_keyframe_decode_arg(D.add_generated_keyframes_arg(
            D.default_2_stage_distilled_arg_parser(params=params, supports_auto_duration=True))))
        self.args = parser.parse_args(sys.argv[1:])
        self.D = D
        self.pipeline = D.DistilledPipeline(
            model_paths=self.args.model_paths, spatial_upsampler_path=self.args.spatial_upsampler_path, loras=(),
            quantization=self.args.quantization, compilation_config=self.args.compile,
            offload_mode=self.args.offload_mode, diffvae_optimization=self.args.diffvae_optimization)
        self.retake = None  # « ajouter le son » : chargé à la première demande seulement

    @modal.method()
    def plan(self, prompt: str, secondes: float, format: str = "paysage", image: bytes | None = None,
             graine: int = 0) -> bytes:
        """Un plan de 10 s au plus, image et son ensemble. image : première image imposée (photo ou fin du plan d'avant)."""
        import torch
        from ltx_pipelines.utils.types import ImageConditioningInput

        _verifier(self)
        D, a = self.D, self.args
        largeur, hauteur = (704, 1280) if format == "portrait" else (1280, 704)
        images = []
        if image:
            import io

            from PIL import Image, ImageOps

            depart = ImageOps.fit(Image.open(io.BytesIO(image)).convert("RGB"), (largeur, hauteur),
                                  Image.Resampling.LANCZOS)
            depart.save("/tmp/depart.png")
            images = [ImageConditioningInput.at("/tmp/depart.png", 0, 1.0)]
        t0 = time.perf_counter()
        with torch.inference_mode():  # obligatoire hors de la commande officielle, sinon la mémoire déborde
            chunks, _, _ = self.pipeline.stream_chunks(
                prompt=prompt, seed=graine, height=hauteur, width=largeur, num_frames=_images(secondes),
                frame_rate=FPS, images=images, vae_dtype=torch.bfloat16, enhance_prompt=False,
                enhance_static_cache=False, tiling_config=D.AUTO_TILING,
                generated_keyframes=a.num_generated_keyframes, decode_with_keyframes=a.decode_with_keyframes,
                chunk_config=D.chunk_config_from_args(a))
            D.encode_media_segments(chunks, fps=FPS, output_path="/tmp/plan.mp4", video_chunks_number=None)
        _mesure("plan LTX-2.5", t0, f"({secondes:.0f} s, {'photo' if image else 'texte'})")
        return Path("/tmp/plan.mp4").read_bytes()

    @modal.method()
    def son(self, mp4: bytes, prompt: str, secondes: float, graine: int = 0) -> bytes:
        """Crée seulement le son d'une vidéo (image gelée). Rend une vidéo dont seule la piste son sert."""
        import torch
        from ltx_core.model.video_vae import AUTO_TILING, get_video_chunks_number
        from ltx_pipelines.retake import RetakePipeline
        from ltx_pipelines.utils.media_io import encode_video

        _verifier(self)
        if self.retake is None:
            t0 = time.perf_counter()
            self.retake = RetakePipeline(model_paths=self.args.model_paths, loras=(), distilled=True)
            _mesure("chargement ajout de son", t0)
        Path("/tmp/muette.mp4").write_bytes(mp4)
        t0 = time.perf_counter()
        with torch.inference_mode():
            r = self.retake(video_path="/tmp/muette.mp4", prompt=prompt, start_time=0.0, end_time=secondes, seed=graine,
                            regenerate_video=False, regenerate_audio=True, vae_dtype=torch.bfloat16,
                            tiling_config=AUTO_TILING)
            encode_video(video=r.video, fps=FPS, audio=r.audio, output_path="/tmp/son.mp4",
                         video_chunks_number=get_video_chunks_number(r.num_frames, r.tiling_config))
        _mesure("ajout de son LTX-2.5", t0, f"({secondes:.0f} s)")
        return Path("/tmp/son.mp4").read_bytes()


def _graine() -> int:
    return int.from_bytes(os.urandom(4), "big") % 2**31


@app.function(image=image_ltx, timeout=2 * 3600)
def video(plans: list[dict], format: str, image: bytes | None = None, son: bool = True) -> bytes:
    """Les plans demandés, découpés en plans de 10 s au plus, faits l'un après l'autre : chacun part de la dernière
    image du précédent (la photo de l'utilisateur pour le premier), puis montés."""
    t0 = time.perf_counter()
    gpu, clips, depart, total = Video(), [], image, 0.0
    for p in plans:
        texte = str(p["prompt"]).strip()
        for k, s in enumerate(_decoupe(float(p.get("secondes") or SECONDES_PLAN))):
            s = min(s, SECONDES_VIDEO_MAX - total)
            if s < 1.5:
                break
            clips.append(gpu.plan.remote(texte if k == 0 else _sans_paroles(texte), s, format, depart, _graine()))
            total += s
            depart = _derniere_image(clips[-1])
    if not clips:
        raise ValueError("description manquante")
    mp4 = _assembler_plans(clips, son)
    _mesure("vidéo complète", t0, f"({len(clips)} plan(s), {total:.0f} s)")
    return mp4


# ---------- Dépôts : vidéos envoyées par morceaux (« ajouter le son », « monter ») ----------
DEPOTS = "/depots"
vol_depots = modal.Volume.from_name("onnaia-depots", create_if_missing=True)


def _lire_depot(depot: str) -> bytes:
    if not re.fullmatch(r"dp-[0-9a-f]{24}", depot or ""):
        raise ValueError("dépôt inconnu")
    dossier = Path(DEPOTS) / depot
    morceaux = sorted(dossier.glob("*.part")) if dossier.is_dir() else []
    if not morceaux:
        raise ValueError("vidéo introuvable : renvoie-la")
    return b"".join(m.read_bytes() for m in morceaux)


def _effacer_depots(depots: list[str]):
    import shutil

    for dp in depots:
        if re.fullmatch(r"dp-[0-9a-f]{24}", dp or ""):
            shutil.rmtree(Path(DEPOTS) / dp, ignore_errors=True)
    vol_depots.commit()


@app.function(image=image_ltx, volumes={DEPOTS: vol_depots}, timeout=1800)
def ajouter_son(depot: str, prompt: str) -> bytes:
    """Vidéo de l'utilisateur (20 s, 20 Mo au plus) + son créé par LTX-2.5 ; l'image d'origine est gardée."""
    t0 = time.perf_counter()
    vol_depots.reload()
    data = _lire_depot(depot)
    with tempfile.TemporaryDirectory() as d:
        try:
            if len(data) > SON_MO_MAX * 1_000_000:
                raise ValueError(f"vidéo trop lourde ({SON_MO_MAX} Mo au plus)")
            (Path(d) / "source").write_bytes(data)
            info = _infos(Path(d) / "source")
            if info["duree"] > SON_SECONDES_MAX + 0.5:
                raise ValueError(f"vidéo trop longue ({SON_SECONDES_MAX} s au plus)")
            if info["duree"] < 1:
                raise ValueError("vidéo trop courte")
            # Copie de travail pour LTX : même cadrage, côté long 960, tailles multiples de 64, 24 images/s, 8k+1 images
            l, h = info["largeur"], info["hauteur"]
            k = 960 / max(l, h)
            ll, hh = max(256, round(l * k / 64) * 64), max(256, round(h * k / 64) * 64)
            n = min(8 * math.floor(info["duree"] * FPS / 8) + 1, 8 * (SON_SECONDES_MAX * FPS // 8) + 1)
            _ffmpeg("-i", "source", "-vf", f"fps={FPS},scale={ll}:{hh},setsar=1,tpad=stop_mode=clone:stop_duration=1",
                    "-frames:v", str(n), "-an", "-c:v", "libx264", "-crf", "12", "travail.mp4", cwd=d)
            secondes = (n - 1) / FPS
            avec_son = Video().son.remote((Path(d) / "travail.mp4").read_bytes(), prompt, secondes, _graine())
            (Path(d) / "son.mp4").write_bytes(avec_son)
            # Le son créé est recollé sur la vidéo d'origine (image intacte, durée gardée), volume mis à niveau
            commun = ["-i", "source", "-i", "son.mp4", "-map", "0:v:0", "-map", "1:a:0", "-af", NIVEAU_SON + ",aresample=48000,apad",
                      "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart"]
            try:
                _ffmpeg(*commun, "-c:v", "copy", "fin.mp4", cwd=d)
            except RuntimeError:  # image d'un format que le mp4 ne garde pas tel quel (webm…) : réencodée
                _ffmpeg(*commun, "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "fin.mp4", cwd=d)
            _mesure("ajout de son complet", t0, f"({info['duree']:.0f} s)")
            return (Path(d) / "fin.mp4").read_bytes()
        finally:
            _effacer_depots([depot])


def _bornes_decoupe(decoupes, i, duree):
    """Début/fin (s) de la découpe du clip i, bornés à sa durée. (0, duree) si absent ou invalide.
    On garde au moins 0,3 s pour que le fondu soit possible."""
    try:
        c = (decoupes or [])[i] or {}
        deb = max(0.0, min(float(c.get("debut") or 0), duree))
        fin = duree if c.get("fin") is None else float(c.get("fin"))
        fin = max(deb + 0.3, min(fin, duree))
        return deb, fin
    except Exception:
        return 0.0, duree


@app.function(image=image_ltx, volumes={DEPOTS: vol_depots}, cpu=8, memory=16384, timeout=3600)
def monter(depots: list[str], decoupes: list | None = None) -> bytes:
    """« Monter mes vidéos » : les vidéos dans l'ordre, au même format, fondu image et son entre chacune.
    decoupes : liste parallèle à depots, chaque élément {debut, fin} en secondes découpe le clip (facultatif)."""
    t0 = time.perf_counter()
    vol_depots.reload()
    try:
        with tempfile.TemporaryDirectory() as d:
            infos, poids = [], 0
            for i, dp in enumerate(depots):
                data = _lire_depot(dp)
                poids += len(data)
                (Path(d) / f"s{i}").write_bytes(data)
                infos.append(_infos(Path(d) / f"s{i}"))
            if len(infos) < 2:
                raise ValueError("choisis au moins 2 vidéos")
            if poids > MONTAGE_MO_MAX * 1_000_000:
                raise ValueError(f"vidéos trop lourdes ({MONTAGE_MO_MAX} Mo au plus en tout)")
            bornes = [_bornes_decoupe(decoupes, i, x["duree"]) for i, x in enumerate(infos)]
            if sum(fin - deb for deb, fin in bornes) > MONTAGE_SECONDES_MAX + 1:
                raise ValueError(f"film trop long ({MONTAGE_SECONDES_MAX // 60} min au plus)")
            # Format du film : celui de la 1re vidéo (portrait ou paysage), 720p, 24 images/s
            l, h = (720, 1280) if infos[0]["hauteur"] > infos[0]["largeur"] else (1280, 720)
            durees = []
            for i, x in enumerate(infos):  # chaque vidéo découpée au besoin, mise au même format (bandes noires si besoin), avec un son
                deb, fin = bornes[i]
                silence = [] if x["son"] else ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
                entree = (["-ss", f"{deb:.3f}"] if deb > 0.01 else []) + ["-i", f"s{i}", *silence]
                cartes = ["-map", "0:v:0"] + (["-map", "0:a:0"] if x["son"] else ["-map", "1:a", "-shortest"])
                limite = ["-t", f"{fin - deb:.3f}"] if fin - deb < x["duree"] - 0.05 else []
                _ffmpeg(*entree, *cartes, *limite, "-vf", f"scale={l}:{h}:force_original_aspect_ratio=decrease,"
                        f"pad={l}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={FPS},format=yuv420p",
                        "-af", "aresample=48000,aformat=channel_layouts=stereo", "-c:v", "libx264", "-crf", "18",
                        "-preset", "veryfast", "-c:a", "aac", "-b:a", "192k", f"n{i}.mp4", cwd=d)
                durees.append(_infos(Path(d) / f"n{i}.mp4")["duree"])
            fondu = min(FONDU, *(x / 3 for x in durees))
            entrees, graphe, v, a, decal = [], [], "[0:v]", "[0:a]", 0.0
            for i in range(len(durees)):
                entrees += ["-i", f"n{i}.mp4"]
            for i in range(1, len(durees)):
                decal += durees[i - 1] - fondu
                graphe.append(f"{v}[{i}:v]xfade=transition=fade:duration={fondu:.3f}:offset={decal:.3f}[v{i}]")
                graphe.append(f"{a}[{i}:a]acrossfade=d={fondu:.3f}[a{i}]")
                v, a = f"[v{i}]", f"[a{i}]"
            graphe.append(f"{a}{NIVEAU_SON},aresample=48000[son]")
            _ffmpeg(*entrees, "-filter_complex", ";".join(graphe), "-map", v, "-map", "[son]", "-c:v", "libx264",
                    "-crf", "21", "-preset", "medium", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
                    "film.mp4", cwd=d)
            _mesure("montage", t0, f"({len(durees)} vidéos, {sum(durees):.0f} s)")
            return (Path(d) / "film.mp4").read_bytes()
    finally:
        _effacer_depots(depots)


# ---------- Musique : ACE-Step 1.5 XL ----------
CKPT = "/opt/ace-step/checkpoints"
LM = "acestep-5Hz-lm-4B"
DIT = {"rapide": ("acestep-v15-xl-turbo", 8), "qualite": ("acestep-v15-xl-sft", 50)}
cache_musique = modal.Volume.from_name("onnaia-musique-cache", create_if_missing=True)
image_musique = (
    modal.Image.from_registry("nvidia/cuda:13.0.0-cudnn-devel-ubuntu22.04", add_python="3.12")
    .apt_install("git", "ffmpeg")
    .run_commands("git clone --branch v0.1.6 --depth 1 https://github.com/ace-step/ACE-Step-1.5.git /opt/ace-step")
    .uv_pip_install("/opt/ace-step", "hf_transfer==0.1.9", "torchcodec==0.10.0", "torch~=2.10.0")
    .entrypoint([])
    .env({"ACESTEP_PROJECT_ROOT": "/opt/ace-step", "HF_HUB_ENABLE_HF_TRANSFER": "1"})
)


def _modeles_musique():
    from acestep.model_downloader import ensure_dit_model, ensure_lm_model, ensure_main_model

    ensure_main_model(checkpoints_dir=CKPT)  # VAE, encodeur de texte (communs)
    ensure_lm_model(model_name=LM, checkpoints_dir=CKPT)
    for nom, _ in DIT.values():
        ensure_dit_model(nom, checkpoints_dir=CKPT)


@app.cls(gpu="L40S", image=image_musique, volumes={CKPT: cache_musique}, scaledown_window=60, timeout=3600)
class Musique:
    niveau: str = modal.parameter(default="rapide")

    @modal.enter()
    @_demarrage_sur
    def charger(self):
        from acestep.handler import AceStepHandler
        from acestep.llm_inference import LLMHandler

        _modeles_musique()
        self.dit = AceStepHandler()
        etat, ok = self.dit.initialize_service(project_root="/opt/ace-step", config_path=DIT[self.niveau][0], device="cuda")
        if not ok:
            raise RuntimeError("modèle musique non chargé : " + str(etat))
        self.lm = LLMHandler()
        etat, ok = self.lm.initialize(checkpoint_dir=CKPT, lm_model_path=LM, backend="vllm", device="cuda")
        if not ok:
            raise RuntimeError("modèle de paroles non chargé : " + str(etat))

    @modal.method()
    def generer(self, caption: str, paroles: str = "", duree: float = 60.0, langue: str = "unknown") -> bytes:
        from acestep.inference import GenerationConfig, GenerationParams, generate_music

        _verifier(self)

        params = GenerationParams(caption=caption[:512], lyrics=(paroles or "[Instrumental]")[:4096],
                                  instrumental=not paroles, vocal_language=langue or "unknown", duration=duree,
                                  inference_steps=DIT[self.niveau][1], thinking=True)
        config = GenerationConfig(audio_format="mp3", mp3_bitrate="192k", batch_size=1, seeds=None,
                                  use_random_seed=True)
        with tempfile.TemporaryDirectory(dir="/dev/shm") as d:
            r = generate_music(self.dit, self.lm, params, config, save_dir=d)
            if not r.success:
                raise RuntimeError("musique impossible : " + str(r.error))
            return Path(r.audios[0]["path"]).read_bytes()


# ---------- API privée appelée par le relais d’Onnaïa ----------
image_api = modal.Image.debian_slim(python_version="3.12").uv_pip_install("fastapi[standard]")


def _plans_demandes(d: dict) -> list[dict]:
    """Plans valides de la demande, coupés à 60 s au total."""
    plans = [p for p in (d.get("plans") or []) if isinstance(p, dict) and str(p.get("prompt") or "").strip()]
    if not plans and str(d.get("prompt") or "").strip():
        plans = [{"prompt": d["prompt"], "secondes": d.get("duree") or SECONDES_PLAN}]
    garde, total = [], 0.0
    for p in plans[:12]:
        try:
            s = float(p.get("secondes") or SECONDES_PLAN)
        except (TypeError, ValueError):
            s = SECONDES_PLAN
        s = min(max(s, 2.0), SECONDES_VIDEO_MAX - total)
        if s < 2:
            break
        garde.append({"prompt": str(p["prompt"])[:2000], "secondes": s})
        total += s
    return garde


def creer_api():
    import base64
    import secrets

    from fastapi import FastAPI, HTTPException, Request, Response

    web = FastAPI()

    def resultat(id: str):
        """None tant que la création tourne ; sinon le fichier (ou l'erreur levée par la création)."""
        try:
            return modal.FunctionCall.from_id(id).get(timeout=0)
        except TimeoutError:
            return None

    def depot_valide(x) -> str:
        if not isinstance(x, str) or not re.fullmatch(r"dp-[0-9a-f]{24}", x):
            raise HTTPException(400, "vidéo manquante")
        return x

    @web.post("/depot")
    async def depot(request: Request, id: str = "", n: int = 0):
        """Un morceau de vidéo (12 Mo au plus) ; le 1er morceau crée le dépôt et rend son numéro."""
        data = await request.body()
        if not data or len(data) > MORCEAU_MO_MAX * 1_000_000:
            raise HTTPException(413, "morceau vide ou trop lourd")
        if not 0 <= n < math.ceil(DEPOT_MO_MAX / MORCEAU_MO_MAX):
            raise HTTPException(413, "vidéo trop lourde")
        if not id:
            if n:
                raise HTTPException(400, "dépôt manquant")
            id = "dp-" + secrets.token_hex(12)
            _ranger_depots()
        else:
            depot_valide(id)
            if n and not (Path(DEPOTS) / id / f"{n - 1:03d}.part").exists():
                vol_depots.reload()
                if not (Path(DEPOTS) / id / f"{n - 1:03d}.part").exists():
                    raise HTTPException(409, "morceau précédent manquant")
        dossier = Path(DEPOTS) / id
        dossier.mkdir(parents=True, exist_ok=True)
        (dossier / f"{n:03d}.part").write_bytes(data)
        vol_depots.commit()
        return {"id": id, "n": n}

    @web.post("/lancer")
    def lancer(d: dict):
        sorte, niveau = d.get("type"), "qualite" if d.get("niveau") == "qualite" else "rapide"
        if sorte == "video":
            plans = _plans_demandes(d)
            if not plans:
                raise HTTPException(400, "description manquante")
            image = base64.b64decode(d["image"]) if d.get("image") else None
            appel = video.spawn(plans, "portrait" if d.get("format") == "portrait" else "paysage", image,
                                d.get("son") is not False)
        elif sorte == "son":
            prompt = str(d.get("prompt") or "").strip()[:2000]
            if not prompt:
                raise HTTPException(400, "description du son manquante")
            appel = ajouter_son.spawn(depot_valide(d.get("depot")), prompt)
        elif sorte == "monter":
            depots = d.get("depots") or []
            if not isinstance(depots, list) or not 2 <= len(depots) <= MONTAGE_VIDEOS_MAX:
                raise HTTPException(400, f"choisis de 2 à {MONTAGE_VIDEOS_MAX} vidéos")
            decoupes = d.get("decoupes") if isinstance(d.get("decoupes"), list) else None
            appel = monter.spawn([depot_valide(x) for x in depots], decoupes)
        elif sorte == "musique":
            caption = str(d.get("caption") or d.get("prompt") or "").strip()
            if not caption:
                raise HTTPException(400, "description manquante")
            duree = min(max(float(d.get("duree") or 60), 10.0), 600.0)  # bornes du modèle
            appel = Musique(niveau=niveau).generer.spawn(caption, str(d.get("paroles") or ""), duree,
                                                         str(d.get("langue") or "unknown"))
        else:
            raise HTTPException(400, "type inconnu")
        return {"id": appel.object_id, "type": sorte}

    @web.get("/etat")
    def etat(id: str):
        try:
            data = resultat(id)
        except Exception as e:  # erreur pendant la création : message court
            return {"etat": "erreur", "erreur": str(e)[:300]}
        return {"etat": "en_cours"} if data is None else {"etat": "fini", "taille": len(data)}

    @web.get("/fichier")
    def fichier(id: str):
        data = resultat(id)
        if data is None:
            raise HTTPException(409, "pas encore prêt")
        mime = "video/mp4" if data[4:8] == b"ftyp" else "audio/mpeg"
        return Response(content=data, media_type=mime)

    @web.get("/")
    def sante():
        return {"ok": True, "app": app.name, "video": "ltx-2.5", "son": True, "monter": True, "decouper": True}

    return web


def _ranger_depots():
    """Dépôts abandonnés (plus d'un jour) effacés, pour ne pas payer de stockage inutile."""
    import shutil

    limite, efface = time.time() - 86400, False
    racine = Path(DEPOTS)
    for dossier in racine.iterdir() if racine.is_dir() else []:
        try:
            if dossier.is_dir() and max((f.stat().st_mtime for f in dossier.iterdir()), default=0) < limite:
                shutil.rmtree(dossier, ignore_errors=True)
                efface = True
        except OSError:
            pass
    if efface:
        vol_depots.commit()


@app.function(image=image_api, volumes={DEPOTS: vol_depots})
@modal.concurrent(max_inputs=50)
@modal.asgi_app(requires_proxy_auth=True)
def api():
    return creer_api()


# ---------- Téléchargement des modèles (sans carte graphique, une seule fois) ----------
@app.function(image=image_ltx, volumes={POIDS: cache_ltx}, timeout=3 * 3600, cpu=4,
              secrets=[modal.Secret.from_name("onnaia-hf")])
def preparer_video():
    from huggingface_hub import snapshot_download

    snapshot_download(LTX_DEPOT, local_dir=POIDS, allow_patterns=list(FICHIERS.values()))
    cache_ltx.commit()
    return "LTX-2.5 prêt"


@app.function(image=image_musique, volumes={CKPT: cache_musique}, timeout=3 * 3600)
def preparer_musique():
    _modeles_musique()
    cache_musique.commit()
    return "musique prête"


@app.local_entrypoint()
def preparer():
    appels = [preparer_video.spawn(), preparer_musique.spawn()]
    print(" · ".join(a.get() for a in appels))
