// node scripts/test-products.mjs — validación y cambios de productos creados desde el admin
import assert from "node:assert/strict";
import { addProduct, normalizeProduct, removeProduct, updateProduct } from "../lib/product-store.mjs";

const base = { code: " 595-A ", name: "  Cuaderno   Scribe ", category: "cuadernos", prices: { unit: "Q25.50", dozen: "22,5", bundle: "", distributor: "" } };
const p = normalizeProduct(base);
assert.deepEqual(p, { code: "595-A", name: "Cuaderno Scribe", description: "", category: "cuadernos", prices: { unit: 25.5, dozen: 22.5, bundle: null, distributor: null } });

// Errores claros
assert.throws(() => normalizeProduct({ ...base, code: "con espacio" }), /Código inválido/);
assert.throws(() => normalizeProduct({ ...base, name: "x" }), /nombre/);
assert.throws(() => normalizeProduct({ ...base, prices: { unit: "" } }), /Falta el precio por unidad/);
assert.throws(() => normalizeProduct({ ...base, prices: { unit: "abc" } }), /inválido/);
assert.throws(() => normalizeProduct({ ...base, prices: { unit: "20", dozen: "20" } }), /docena debe ser menor/);
// Categoría desconocida -> "otros"
assert.equal(normalizeProduct({ ...base, category: "xyz" }).category, "otros");

// Lista: alta (más reciente primero), código repetido sin importar mayúsculas, edición sin cambiar el código, borrado
const list = [];
addProduct(list, p, "t1");
addProduct(list, normalizeProduct({ ...base, code: "B-1" }), "t2");
assert.deepEqual(list.map((x) => x.code), ["B-1", "595-A"]);
assert.throws(() => addProduct(list, normalizeProduct({ ...base, code: "595-a" })), /ya existe/);
updateProduct(list, "595-a", { ...p, code: "OTRO", name: "Cuaderno Nuevo" }, "t3");
assert.equal(list[1].code, "595-A");
assert.equal(list[1].name, "Cuaderno Nuevo");
assert.equal(list[1].createdAt, "t1");
assert.equal(list[1].updatedAt, "t3");
removeProduct(list, "b-1");
assert.deepEqual(list.map((x) => x.code), ["595-A"]);
assert.throws(() => removeProduct(list, "nada"), /no existe/);
console.log("products ok");
