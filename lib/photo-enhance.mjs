// Mejora de iluminación (funciones puras, probadas en scripts/test-photo-enhance.mjs).
// Solo actúa si la foto está oscura: estira los niveles entre el 1 % más oscuro y el 0.5 % más claro
// y aplica una curva gamma para llevar el brillo medio a ~0.5, sin quemar los blancos.

const DARK = 0.42; // brillo medio (0–1) por debajo del cual se corrige

// histogram: 256 cuentas de luminancia. Devuelve una tabla de 256 valores o null si no hace falta.
export function levelsLUT(histogram) {
  const total = histogram.reduce((a, b) => a + b, 0);
  if (!total) return null;
  const mean = histogram.reduce((a, n, v) => a + n * v, 0) / total / 255;
  if (mean >= DARK) return null;
  const at = (share) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) if ((acc += histogram[v]) >= total * share) return v;
    return 255;
  };
  const lo = at(0.01);
  const hi = Math.max(at(0.995), lo + 32);
  // Brillo medio tras estirar niveles; gamma para acercarlo a 0.5 (limitada para no deslavar)
  const stretched = Math.min(0.95, Math.max(0.02, (mean * 255 - lo) / (hi - lo)));
  const gamma = Math.min(1, Math.max(0.45, Math.log(0.5) / Math.log(stretched)));
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = 255 * Math.pow(Math.min(1, Math.max(0, (v - lo) / (hi - lo))), gamma);
  return { lut, mean, lo, hi, gamma };
}

// Luminancia aproximada de un píxel RGB (0–255)
export const luma = (r, g, b) => (r * 77 + g * 150 + b * 29) >> 8;

// Aplica la tabla a cada canal (RGBA en sitio). Misma tabla en los 3 canales: conserva los colores.
export function applyLUT(data, lut) {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[data[i]];
    data[i + 1] = lut[data[i + 1]];
    data[i + 2] = lut[data[i + 2]];
  }
  return data;
}
