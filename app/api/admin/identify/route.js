// Reconoce el producto en una foto con Workers AI y propone nombre, categoría y descripción.
// El navegador envía una versión pequeña (≈512 px) de la foto ya comprimida.
import { fail, guard, ok } from "@/lib/admin-api";
import { askPhoto, isImage } from "@/lib/ai";
import { CATEGORIES } from "@/lib/config";

export const dynamic = "force-dynamic";

const PROMPT = `Eres el asistente de una librería y papelería en Guatemala. Mira la foto del producto y responde SOLO con JSON:
{"nombre": "...", "categoria": "...", "descripcion": "..."}
- nombre: nombre comercial corto en español, máx. 60 caracteres, con marca, color, tamaño o cantidad si se ven (ej. "Cuaderno Cosido Scribe 100 Hojas Rayado").
- categoria: una de estas claves exactas: ${CATEGORIES.map((c) => `${c.key} (${c.hint})`).join("; ")}.
- descripcion: una frase en español (máx. 160 caracteres) con lo que se ve: material, color, cantidad, uso.
Si hay varios productos, describe solo el que está al centro y más cerca. No inventes códigos ni precios.`;

export async function POST(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const { image } = await req.json().catch(() => ({}));
  if (!isImage(image, 400 * 1024)) return fail("Foto inválida para reconocer");
  try {
    const data = await askPhoto(PROMPT, "¿Qué producto es?", image);
    const name = String(data.nombre ?? data.name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!name) throw new Error("no se reconoció el producto");
    return ok({
      name,
      category: CATEGORIES.some((c) => c.key === data.categoria) ? data.categoria : "otros",
      description: String(data.descripcion ?? data.description ?? "").replace(/\s+/g, " ").trim().slice(0, 500),
    });
  } catch (e) {
    // El formulario sigue funcionando: el nombre se escribe a mano
    return fail(`No se pudo reconocer el producto (${e.message}). Escribe el nombre a mano.`, 502);
  }
}
