// qr.js — Création de QR codes sur l'appareil.

// ---------- QR code (créé sur l'appareil, bibliothèque qrcode-generator, licence MIT) ----------
let qrLib = null;

function chargerQR() {
  return (qrLib ??= new Promise((ok, ko) => {
    if (window.qrcode) return ok(window.qrcode);
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
    s.crossOrigin = "anonymous";
    s.onload = () => (window.qrcode ? ok(window.qrcode) : ko(new Error("QR indisponible")));
    s.onerror = () => {
      qrLib = null;
      ko(new Error("connexion"));
    };
    document.head.appendChild(s);
  }));
}

export async function qrCode(texte) {
  const Q = await chargerQR(),
    q = Q(0, "M");
  q.addData(unescape(encodeURIComponent(texte)));
  q.make();
  const n = q.getModuleCount(),
    px = Math.max(4, Math.floor(512 / (n + 8))),
    cv = document.createElement("canvas");
  cv.width = cv.height = (n + 8) * px;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = "#000";
  for (let r = 0; r < n; r++)
    for (let k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + 4) * px, (r + 4) * px, px, px);
  return cv.toDataURL("image/png");
}
