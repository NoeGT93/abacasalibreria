// Utilidades compartidas por las rutas /api/admin/*.
import { NextResponse } from "next/server";
import { COOKIE, isAuthed } from "./admin-auth";
import { getProducts } from "./catalog";
import { getMap } from "./photos";

export const fail = (error, status = 400) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
export const ok = (data) => NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });

// null si la petición puede seguir; si no, la respuesta de error.
export function guard(req) {
  if (!process.env.ADMIN_PASSWORD && process.env.NODE_ENV === "production") return fail("Falta configurar el secreto ADMIN_PASSWORD en Cloudflare.", 503);
  if (!isAuthed(req.cookies.get(COOKIE)?.value)) return fail("Sesión requerida", 401);
  // Solo peticiones del propio sitio (además de la cookie SameSite=Strict)
  const origin = req.headers.get("origin");
  if (req.method !== "GET" && origin && origin !== new URL(req.url).origin) return fail("Origen no permitido", 403);
  return null;
}

// Fotos enviadas como multipart (files + thumbs WebP con el mismo nombre + ".webp").
const MAX_FILE = 3.5 * 1024 * 1024; // el navegador ya las comprime antes de enviarlas
const MAX_THUMB = 512 * 1024;
const MAX_FILES = 12;
const IMAGE = /^image\/(jpeg|png|webp|avif)$/;

export async function readPhotos(form, { required = true } = {}) {
  const files = form.getAll("files").filter((f) => typeof f === "object");
  const thumbs = new Map(form.getAll("thumbs").filter((f) => typeof f === "object").map((t) => [t.name.replace(/\.webp$/, ""), t]));
  if ((required && !files.length) || files.length > MAX_FILES) throw new Error(`Envía entre 1 y ${MAX_FILES} fotos`);
  for (const f of files) {
    if (!IMAGE.test(f.type)) throw new Error(`Formato no permitido: ${f.name}`);
    if (f.size > MAX_FILE) throw new Error(`La foto ${f.name} pesa demasiado`);
    const t = thumbs.get(f.name);
    if (t && (t.type !== "image/webp" || t.size > MAX_THUMB)) throw new Error(`Miniatura inválida: ${f.name}`);
  }
  return Promise.all(
    files.map(async (f) => {
      const t = thumbs.get(f.name);
      return { name: f.name, buffer: await f.arrayBuffer(), thumb: t ? await t.arrayBuffer() : null };
    })
  );
}

// Estado completo del admin: productos y fotos.
async function state() {
  const products = (await getProducts(true)).map(({ code, name, description, category, prices, bundleQty }) => ({ code, name, description, category, prices, bundleQty }));
  return { products, map: await getMap() };
}

// Ejecuta un cambio y responde el estado actualizado (o el error para mostrar).
export async function run(fn) {
  try {
    await fn();
    return ok(await state());
  } catch (e) {
    return fail(e.message);
  }
}
