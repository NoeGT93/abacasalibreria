// Productos creados desde el admin: validación y cambios sobre la lista (funciones puras,
// compartidas por lib/products.js y scripts/test-products.mjs).
import { CATEGORIES, DOZEN_QTY } from "./config.js";

export const CODE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;
const sameCode = (a, b) => String(a).toUpperCase() === String(b).toUpperCase();

// "Q25.50", "25,5", " 25 ", "1,000.00" -> número; la coma es de miles solo si también hay punto. Vacío -> null
function price(v, label, required = false) {
  let s = String(v ?? "").replace(/q/gi, "").replace(/\s/g, "");
  s = s.includes(".") ? s.replace(/,/g, "") : s.replace(",", ".");
  if (!s) {
    if (required) throw new Error(`Falta el ${label}`);
    return null;
  }
  const n = Number(s);
  if (!(n > 0 && n < 100000)) throw new Error(`${label} inválido: ${v}`);
  return Math.round(n * 100) / 100;
}

// Datos del formulario -> producto limpio. Lanza un error con un mensaje para mostrar.
export function normalizeProduct(input = {}) {
  const code = String(input.code ?? "").trim();
  if (!CODE.test(code)) throw new Error("Código inválido: usa letras, números, punto o guion (máx. 40)");
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 120) throw new Error("El nombre debe tener entre 2 y 120 caracteres");
  const description = String(input.description ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  const category = CATEGORIES.some((c) => c.key === input.category) ? input.category : "otros";
  const prices = {
    unit: price(input.prices?.unit, "precio por unidad"), // vacío = pendiente de precios (no se muestra en el catálogo)
    dozen: price(input.prices?.dozen, "precio por docena"),
    bundle: price(input.prices?.bundle, "precio por fardo"),
    distributor: price(input.prices?.distributor, "precio de distribuidor"),
  };
  // Unidades por fardo (cambia según el producto). Vacío = escala general (BUNDLE_QTY).
  const q = String(input.bundleQty ?? "").trim();
  const bundleQty = q ? Number(q) : null;
  if (bundleQty != null && !(Number.isInteger(bundleQty) && bundleQty > DOZEN_QTY && bundleQty <= 10000))
    throw new Error(`Unidades por fardo inválidas: deben ser un número entero mayor que ${DOZEN_QTY}`);
  // El sistema a veces da el total del fardo: se guarda siempre el precio por unidad
  if (input.bundleTotal && prices.bundle != null) {
    if (!bundleQty) throw new Error("Indica cuántas unidades trae el fardo para calcular el precio por unidad");
    prices.bundle = Math.round((prices.bundle / bundleQty) * 100) / 100;
    if (!prices.bundle) throw new Error("El total del fardo es demasiado bajo para esas unidades");
  }
  for (const [k, label] of [["dozen", "docena"], ["bundle", "fardo"], ["distributor", "distribuidor"]])
    if (prices[k] != null && prices.unit != null && prices[k] > prices.unit) throw new Error(`El precio por ${label} no puede ser mayor que el precio por unidad`);
  return { code, name, description, category, prices, bundleQty };
}

export const findProduct = (list, code) => list.find((p) => sameCode(p.code, code));

export function addProduct(list, product, now = new Date().toISOString()) {
  if (findProduct(list, product.code)) throw new Error(`El código ${product.code} ya existe en este catálogo`);
  list.unshift({ ...product, createdAt: now, updatedAt: now });
  return list;
}

// El código no cambia al editar (las fotos y los pedidos dependen de él).
export function updateProduct(list, code, product, now = new Date().toISOString()) {
  const i = list.findIndex((p) => sameCode(p.code, code));
  if (i < 0) throw new Error(`El código ${code} no existe`);
  list[i] = { ...list[i], ...product, code: list[i].code, updatedAt: now };
  return list;
}

export function removeProduct(list, code) {
  const i = list.findIndex((p) => sameCode(p.code, code));
  if (i < 0) throw new Error(`El código ${code} no existe`);
  list.splice(i, 1);
  return list;
}
