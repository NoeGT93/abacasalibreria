// Fotografías en Cloudflare R2 (binding PHOTOS). Sin commits ni deploys: los cambios se ven al instante.
//   products/<código>/<nombre>          foto completa (≤ 1600 px)
//   thumbs/<código>/<nombre>.webp       miniatura de 640 px (opcional; si falta se sirve la completa)
//   meta/product-images.json            asociación código -> { mainImage, gallery }
//   meta/products.json                  productos creados desde el admin (lib/products.js)
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { imageUrl, mapAdd, mapRemove, mapSetMain } from "./image-store.mjs";

const MAP_KEY = "meta/product-images.json";
const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };

// El bucket se puede inyectar (pruebas); por defecto el binding de Cloudflare.
let testBucket = null;
export const __setBucket = (b) => (testBucket = b);
export async function bucket() {
  if (testBucket) return testBucket;
  const { env } = await getCloudflareContext({ async: true });
  if (!env.PHOTOS) throw new Error("Falta el binding PHOTOS (R2) en wrangler.jsonc");
  return env.PHOTOS;
}

const keyOf = (url) => url.replace(/^\/images\//, "");
const thumbKeyOf = (url) => keyOf(url).replace(/^products\//, "thumbs/") + ".webp";
export const contentType = (key) => TYPES[key.split(".").pop().toLowerCase()] ?? "application/octet-stream";

export async function getMap() {
  const obj = await (await bucket()).get(MAP_KEY);
  return obj ? obj.json() : {};
}

// Lectura + escritura condicionada al etag: si otra persona guardó en medio, no se sobrescribe.
export async function updateJson(key, empty, change) {
  const b = await bucket();
  const obj = await b.get(key);
  const data = obj ? await obj.json() : empty;
  change(data);
  const body = JSON.stringify(data, null, 2) + "\n";
  const res = await b.put(key, body, {
    httpMetadata: { contentType: "application/json" },
    ...(obj && { onlyIf: { etagMatches: obj.etag } }),
  });
  if (!res) throw new Error("El catálogo cambió mientras guardabas. Recarga la página e intenta de nuevo.");
  return data;
}
const updateMap = (change) => updateJson(MAP_KEY, {}, change);

// Objeto para servir /images/products/... (miniatura si se pide y existe).
export async function getPhoto(url, wantThumb) {
  const b = await bucket();
  if (wantThumb) {
    const t = await b.get(thumbKeyOf(url));
    if (t) return t;
  }
  return b.get(keyOf(url));
}

// Nombre único según el contenido: "foto.jpg" -> "foto-1a2b3c4d.jpg". Una foto nueva nunca reutiliza
// la URL de otra, así navegadores y CDN no pueden mostrar una versión anterior (y se cachea 1 año).
async function hashedName(name, buffer) {
  const hex = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buffer))].map((x) => x.toString(16).padStart(2, "0")).join("");
  return name.replace(/(?:-[0-9a-f]{8})?(\.[^.]+)$/i, `-${hex.slice(0, 8)}$1`);
}

// files: [{ name, buffer, thumb?: Buffer }]; mainName: nombre de la foto principal (opcional).
export async function addImages(code, files, mainName) {
  const b = await bucket();
  const urls = await Promise.all(files.map(async (f) => imageUrl(code, await hashedName(f.name, f.buffer))));
  await Promise.all(
    files.flatMap((f, i) => [
      b.put(keyOf(urls[i]), f.buffer, { httpMetadata: { contentType: contentType(urls[i]) } }),
      // Mismo nombre = mismo contenido: si no viene miniatura, la que exista sigue siendo válida.
      f.thumb && b.put(thumbKeyOf(urls[i]), f.thumb, { httpMetadata: { contentType: "image/webp" } }),
    ])
  );
  const mainUrl = mainName && urls[files.findIndex((f) => f.name === mainName)];
  await updateMap((map) => {
    urls.forEach((u) => mapAdd(map, code, u));
    if (mainUrl) mapSetMain(map, code, mainUrl);
  });
  return urls;
}

export async function setMain(code, url) {
  await updateMap((map) => mapSetMain(map, code, url));
}

export async function removeImage(code, url) {
  await updateMap((map) => mapRemove(map, code, url));
  const b = await bucket();
  await b.delete([keyOf(url), thumbKeyOf(url)]);
}

// Quita todas las fotos de un producto (al borrarlo).
export async function removeAllImages(code) {
  let urls = [];
  await updateMap((map) => {
    urls = map[code]?.gallery ?? [];
    delete map[code];
  });
  if (urls.length) await (await bucket()).delete(urls.flatMap((u) => [keyOf(u), thumbKeyOf(u)]));
}
