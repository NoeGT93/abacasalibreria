// Consulta a Workers AI con una foto. Devuelve el objeto JSON de la respuesta.
import { getCloudflareContext } from "@opennextjs/cloudflare";

const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
export const isImage = (s, max) => typeof s === "string" && s.length <= max && /^data:image\/(jpeg|webp|png);base64,/.test(s);

export async function askPhoto(system, question, image, maxTokens = 300) {
  const { env } = await getCloudflareContext({ async: true });
  if (!env.AI) throw new Error("Falta el binding AI (Workers AI) en wrangler.jsonc");
  const out = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: system },
      { role: "user", content: [{ type: "text", text: question }, { type: "image_url", image_url: { url: image } }] },
    ],
    response_format: { type: "json_object" },
    max_tokens: maxTokens,
    temperature: 0.1,
  });
  const text = out?.response;
  if (text && typeof text === "object") return text;
  const raw = typeof text === "string" ? text.match(/\{[\s\S]*\}/)?.[0] : null;
  if (!raw) throw new Error("respuesta vacía");
  return JSON.parse(raw);
}
