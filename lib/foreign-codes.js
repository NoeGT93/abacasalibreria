// Códigos de los otros catálogos ABACSA (solo lectura). Un código nuevo de la librería no puede
// repetir uno de ellos: en el mismo catálogo de Meta, un id repetido sobrescribe al otro producto.
const SOURCES = {
  perfumes: "https://raw.githubusercontent.com/NoeGT93/Cat-logo-1---Perfumes-ABACSA/cloudflare/data/products.json",
  navidad: "https://raw.githubusercontent.com/NoeGT93/abacsa-navidad/main/data/products.json",
};
const TTL = 10 * 60 * 1000;
let cache = { at: 0, codes: null };

// Map CÓDIGO -> nombre del catálogo. Si no se puede leer alguno, lanza error (mejor no guardar que duplicar).
async function foreignCodes() {
  if (cache.codes && Date.now() - cache.at < TTL) return cache.codes;
  const codes = new Map();
  for (const [name, url] of Object.entries(SOURCES)) {
    const res = await fetch(url, { headers: { "User-Agent": "abacsa-libreria" } }).catch(() => null);
    if (!res?.ok) throw new Error(`No se pudo comprobar el catálogo de ${name}. Intenta de nuevo en un momento.`);
    for (const p of await res.json()) codes.set(String(p.code).toUpperCase(), name);
  }
  cache = { at: Date.now(), codes };
  return codes;
}

export async function assertCodeFree(code) {
  const owner = (await foreignCodes()).get(String(code).toUpperCase());
  if (owner) throw new Error(`El código ${code} ya existe en el catálogo de ${owner}`);
}
