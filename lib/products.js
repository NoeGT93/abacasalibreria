// Productos de la librería en R2 (meta/products.json), creados y editados desde el admin.
// Sin Excel ni deploy: un producto guardado aparece en el catálogo al instante.
import { addImages, bucket, removeAllImages, updateJson } from "./photos";
import { addProduct, findProduct, normalizeProduct, removeProduct, updateProduct } from "./product-store.mjs";
import { assertCodeFree } from "./foreign-codes";

const KEY = "meta/products.json";

export async function getStoredProducts() {
  const obj = await (await bucket()).get(KEY);
  return obj ? obj.json() : [];
}

// files: como en addImages. El producto se guarda primero; si las fotos fallan, queda sin foto y se reintenta desde el admin.
export async function createProduct(input, files = [], mainName = null) {
  const product = normalizeProduct(input);
  if (findProduct(await getStoredProducts(), product.code)) throw new Error(`El código ${product.code} ya existe en este catálogo`);
  await assertCodeFree(product.code);
  await updateJson(KEY, [], (list) => addProduct(list, product));
  if (files.length) await addImages(product.code, files, mainName);
  return product;
}

export async function editProduct(code, input) {
  const product = normalizeProduct({ ...input, code });
  await updateJson(KEY, [], (list) => updateProduct(list, code, product));
}

export async function deleteProduct(code) {
  await updateJson(KEY, [], (list) => removeProduct(list, code));
  await removeAllImages(code);
}
