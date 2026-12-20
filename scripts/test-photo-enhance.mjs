// node scripts/test-photo-enhance.mjs
import assert from "node:assert/strict";
import { applyLUT, levelsLUT } from "../lib/photo-enhance.mjs";

const hist = (fn) => Array.from({ length: 256 }, (_, v) => fn(v));

// Foto clara: no se toca
assert.equal(levelsLUT(hist((v) => (v > 100 && v < 230 ? 10 : 0))), null);
// Vacía: nada
assert.equal(levelsLUT(hist(() => 0)), null);

// Foto oscura (valores 10–90): se aclara, el negro sigue negro y el más claro llega al blanco
const dark = levelsLUT(hist((v) => (v >= 10 && v <= 90 ? 10 : 0)));
assert.ok(dark && dark.mean < 0.42);
assert.equal(dark.lut[0], 0);
assert.equal(dark.lut[255], 255);
assert.ok(dark.lut[50] > 110, `medio tono aclarado: ${dark.lut[50]}`);
// Monótona: nunca invierte tonos
for (let v = 1; v < 256; v++) assert.ok(dark.lut[v] >= dark.lut[v - 1]);

// Aplicación: misma tabla por canal, alfa intacto
const px = applyLUT(new Uint8ClampedArray([50, 50, 50, 200]), dark.lut);
assert.deepEqual([...px], [dark.lut[50], dark.lut[50], dark.lut[50], 200]);
console.log("photo enhance ok");
