// Reconoce el producto en una foto con Workers AI y propone nombre, categoría y descripción.
// El navegador envía una versión pequeña (≈512 px) de la foto ya comprimida.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { fail, guard, ok } from "@/lib/admin-api";
import { CATEGORIES } from "@/lib/config";

export const dynamic = "force-dynamic";

const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const MAX_IMAGE = 400 * 1024; // data URL de la foto reducida

const PROMPT = `Eres el asistente de una librería y papelería en Guatemala. Mira la foto del producto y responde SOLO con JSON:
{"nombre": "...", "categoria": "...", "descripcion": "..."}
- nombre: nombre comercial corto en español, máx. 60 caracteres, con marca, color, tamaño o cantidad si se ven (ej. "Cuaderno Cosido Scribe 100 Hojas Rayado").
- categoria: una de estas claves exactas: ${CATEGORIES.map((c) => `${c.key} (${c.hint})`).join("; ")}.
- descripcion: una frase en español (máx. 160 caracteres) con lo que se ve: material, color, cantidad, uso.
No inventes códigos ni precios.`;

// La respuesta puede traer texto alrededor del JSON: se toma el primer objeto.
function parseSuggestion(text) {
  const raw = typeof text === "string" ? text.match(/\{[\s\S]*\}/)?.[0] : null;
  const data = raw ? JSON.parse(raw) : text && typeof text === "object" ? text : {};
  const name = String(data.nombre ?? data.name ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const category = CATEGORIES.some((c) => c.key === data.categoria) ? data.categoria : "otros";
  const description = String(data.descripcion ?? data.description ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  return { name, category, description };
}

export async function POST(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const { image } = await req.json().catch(() => ({}));
  if (typeof image !== "string" || !/^data:image\/(jpeg|webp|png);base64,/.test(image) || image.length > MAX_IMAGE)
    return fail("Foto inválida para reconocer");
  try {
    const { env } = await getCloudflareContext({ async: true });
    if (!env.AI) throw new Error("Falta el binding AI (Workers AI) en wrangler.jsonc");
    const out = await env.AI.run(MODEL, {
      messages: [
        { role: "system", content: PROMPT },
        { role: "user", content: [{ type: "text", text: "¿Qué producto es?" }, { type: "image_url", image_url: { url: image } }] },
      ],
      response_format: { type: "json_object" },
      max_tokens: 300,
      temperature: 0.2,
    });
    const suggestion = parseSuggestion(out?.response);
    if (!suggestion.name) throw new Error("No se reconoció el producto");
    return ok(suggestion);
  } catch (e) {
    // El formulario sigue funcionando: el nombre se escribe a mano
    return fail(`No se pudo reconocer el producto (${e.message}). Escribe el nombre a mano.`, 502);
  }
}
