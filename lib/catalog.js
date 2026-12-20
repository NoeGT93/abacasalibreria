// Única puerta de entrada a los datos del catálogo.
// Productos: creados desde el admin y guardados en R2 (lib/products.js); fotos: R2 (lib/photos.js).
// Se leen en cada visita, así un producto nuevo aparece sin deploy.
import { getMap } from "./photos";
import { getStoredProducts } from "./products";

// stored: lista de productos (más recientes primero); images: asociación código -> fotos.
export function buildProducts(stored = [], images = {}) {
  return stored.map((p) => {
    const valid = Object.values(p.prices).filter((v) => v != null);
    const img = images[p.code] || {};
    const gallery = img.gallery || [];
    return {
      ...p,
      fromPrice: valid.length ? Math.min(...valid) : null,
      mainImage: img.mainImage || gallery[0] || null,
      gallery,
    };
  });
}

// Sin precio por unidad = pendiente (la segunda persona aún no pone precios): solo lo ve el admin.
export const isPending = (p) => p.prices?.unit == null;

export async function getProducts(includePending = false) {
  const [stored, images] = await Promise.all([getStoredProducts(), getMap()]);
  return buildProducts(includePending ? stored : stored.filter((p) => !isPending(p)), images);
}

export async function getProduct(code) {
  return (await getProducts()).find((p) => p.code === code) || null;
}
