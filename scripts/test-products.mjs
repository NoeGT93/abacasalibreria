// node scripts/test-products.mjs — validación y cambios de productos creados desde el admin
import assert from "node:assert/strict";
import { addProduct, normalizeProduct, removeProduct, updateProduct } from "../lib/product-store.mjs";

const base = { code: " 595-A ", name: "  Cuaderno   Scribe ", category: "cuadernos", prices: { unit: "Q25.50", dozen: "22,5", bundle: "", distributor: "" } };
const p = normalizeProduct(base);
assert.deepEqual(p, { code: "595-A", name: "Cuaderno Scribe", description: "", category: "cuadernos", prices: { unit: 25.5, dozen: 22.5, bundle: null, distributor: null }, bundleQty: null });

// Errores claros
assert.throws(() => normalizeProduct({ ...base, code: "con espacio" }), /Código inválido/);
assert.throws(() => normalizeProduct({ ...base, name: "x" }), /nombre/);
// Sin precio de unidad = pendiente (fase 1: foto y código; los precios después)
assert.equal(normalizeProduct({ ...base, prices: { unit: "" } }).prices.unit, null);
assert.equal(normalizeProduct({ ...base, prices: { unit: "", dozen: "5" } }).prices.dozen, 5);
assert.throws(() => normalizeProduct({ ...base, prices: { unit: "abc" } }), /inválido/);
assert.equal(normalizeProduct({ ...base, prices: { unit: "20", dozen: "20" } }).prices.dozen, 20); // igual al de unidad: permitido
assert.throws(() => normalizeProduct({ ...base, prices: { unit: "20", dozen: "21" } }), /docena no puede ser mayor/);
// Fardo: unidades por fardo y total -> precio por unidad
const fardo = (bundle, bundleQty, bundleTotal) => normalizeProduct({ ...base, prices: { unit: "25.5", bundle }, bundleQty, bundleTotal });
assert.deepEqual([fardo("1000", "50", true).prices.bundle, fardo("1000", "50", true).bundleQty], [20, 50]);
assert.equal(fardo("20", "50", false).prices.bundle, 20);
assert.equal(fardo("100", "6", true).prices.bundle, 16.67);
assert.equal(fardo("Q 1,000.00", "500", true).prices.bundle, 2);
assert.equal(normalizeProduct({ ...base, prices: { unit: "1,500.50" } }).prices.unit, 1500.5);
assert.throws(() => fardo("1", "500", true), /demasiado bajo/);
assert.throws(() => fardo("1000", "", true), /cuántas unidades/);
assert.throws(() => fardo("20", "3", false), /Unidades por fardo/);
assert.throws(() => fardo("20", "2.5", false), /Unidades por fardo/);
assert.throws(() => fardo("1500", "50", true), /fardo no puede ser mayor/);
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
