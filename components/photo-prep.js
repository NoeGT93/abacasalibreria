// Preparación de fotos en el celular, antes de subirlas (todo en el navegador, sin servidor):
// 1. Endereza según la orientación de la cámara y reduce a 1600 px como máximo.
// 2. Si está oscura, mejora la iluminación (lib/photo-enhance.mjs).
// 3. Comprime para web: WebP (o JPG si el navegador no genera WebP) buscando ≤ 250 KB sin bajar de calidad 0.6.
// 4. Genera la miniatura WebP de 640 px y una copia de 512 px para que la IA reconozca el producto.
import { applyLUT, levelsLUT, luma } from "@/lib/photo-enhance.mjs";

const MAX_SIDE = 1600;
const THUMB = 640;
const AI_SIDE = 512;
const TARGET = 250 * 1024;

const canvasOf = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const toBlob = (canvas, type, q) => new Promise((r) => canvas.toBlob(r, type, q));

function scaled(source, side) {
  const s = Math.min(1, side / Math.max(source.width, source.height));
  const c = canvasOf(Math.round(source.width * s), Math.round(source.height * s));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; // fondo blanco para PNG transparentes
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

// Comprime probando calidades de mayor a menor hasta quedar bajo el objetivo.
async function compress(canvas) {
  let blob;
  for (const q of [0.82, 0.75, 0.68, 0.6]) {
    blob = await toBlob(canvas, "image/webp", q);
    if (blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", q + 0.05); // Safari sin WebP
    if (blob.size <= TARGET) break;
  }
  return blob;
}

export async function preparePhoto(file, { enhance = true } = {}) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const full = scaled(bmp, MAX_SIDE);
  const original = { width: bmp.width, height: bmp.height, size: file.size };
  bmp.close?.();

  // Histograma de luminancia sobre una copia pequeña (rápido)
  const probe = scaled(full, 256);
  const pd = probe.getContext("2d").getImageData(0, 0, probe.width, probe.height).data;
  const hist = new Array(256).fill(0);
  for (let i = 0; i < pd.length; i += 4) hist[luma(pd[i], pd[i + 1], pd[i + 2])]++;
  const levels = enhance ? levelsLUT(hist) : null;
  if (levels) {
    const ctx = full.getContext("2d");
    const img = ctx.getImageData(0, 0, full.width, full.height);
    applyLUT(img.data, levels.lut);
    ctx.putImageData(img, 0, 0);
  }

  let blob = await compress(full);
  // Foto ya liviana y sin cambios (sin mejora de luz ni reducción): se conserva la original
  const untouched = !levels && full.width === original.width && full.height === original.height;
  if (untouched && /^image\/(jpeg|webp)$/.test(file.type) && file.size < blob.size) blob = file;
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const name = `foto-${Date.now().toString(36)}.${ext}`;
  const thumbBlob = await toBlob(scaled(full, THUMB), "image/webp", 0.78);
  const aiImage = scaled(full, AI_SIDE).toDataURL("image/jpeg", 0.8);

  return {
    id: crypto.randomUUID(),
    file: new File([blob], name, { type: blob.type }),
    // Sin WebP no hay miniatura: el sitio sirve la foto completa
    thumb: thumbBlob?.type === "image/webp" ? new File([thumbBlob], name + ".webp", { type: "image/webp" }) : null,
    preview: URL.createObjectURL(blob),
    aiImage,
    enhanced: !!levels,
    original,
    final: { width: full.width, height: full.height, size: blob.size },
  };
}

export const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
