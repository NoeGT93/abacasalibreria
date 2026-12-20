// Lee un código de barras (EAN, UPC, Code 128, QR…) de una foto, en el navegador.
// Usa zxing (WebAssembly) también en iPhone, donde no existe BarcodeDetector nativo; se carga solo al usarlo.
import { CODE } from "@/lib/product-store.mjs";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code", "data_matrix"];
const MAX_SIDE = 2400; // suficiente para códigos pequeños en la foto, sin trabar el celular
let detector;

// Devuelve el código leído o null si no hay ninguno legible (o no sirve como código de producto).
export async function readBarcode(file) {
  if (!detector) {
    const { BarcodeDetector } = await import("barcode-detector/ponyfill");
    detector = new BarcodeDetector({ formats: FORMATS });
  }
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const s = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * s), height: Math.round(bmp.height * s) });
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const found = await detector.detect(c);
  const code = found.map((b) => b.rawValue?.trim()).find((v) => v && CODE.test(v));
  return code || null;
}
