// Lee código y precios de una foto de la pantalla (o impresión) del sistema de inventario.
// La IA solo transcribe: el formulario muestra los valores para revisarlos antes de publicar.
import { fail, guard, ok } from "@/lib/admin-api";
import { askPhoto, isImage } from "@/lib/ai";

export const dynamic = "force-dynamic";

const PROMPT = `Lees fotos de la pantalla de un sistema de inventario o punto de venta de una librería en Guatemala (precios en quetzales, Q).
Transcribe SOLO lo que se ve, sin inventar. Responde SOLO con JSON:
{"codigo": "...", "unidad": 0, "mayor": 0, "fardo": 0, "unidades_fardo": 0, "distribuidor": 0}
- codigo: código o código de barras del producto, si aparece.
- unidad: precio por unidad (también llamado al detalle, menor, público o precio 1).
- mayor: precio por mayor (también docena, mayoreo o precio 2).
- fardo: precio del fardo o caja tal como aparece (puede ser por unidad o el total del fardo).
- unidades_fardo: cuántas unidades trae el fardo o caja, si aparece (ej. "Fardo x 50", "Caja 24 u.", "Empaque: 12").
- distribuidor: precio de distribuidor, si aparece.
Números con punto decimal y sin "Q". Usa null en lo que no aparezca.`;

// 1000 · "Q 1,000.00" · "25,50" -> número; coma de miles solo si también hay punto decimal
const num = (v) => {
  let t = String(v ?? "").replace(/[^\d.,]/g, "");
  t = t.includes(".") ? t.replace(/,/g, "") : t.replace(",", ".");
  const n = Number(t);
  return n > 0 && n < 100000 ? String(Math.round(n * 100) / 100) : "";
};

export async function POST(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const { image } = await req.json().catch(() => ({}));
  if (!isImage(image, 1200 * 1024)) return fail("Foto inválida");
  try {
    const d = await askPhoto(PROMPT, "Lee el código y los precios de esta pantalla.", image, 200);
    const prices = { unit: num(d.unidad), dozen: num(d.mayor ?? d.docena), bundle: num(d.fardo), distributor: num(d.distribuidor) };
    const code = String(d.codigo ?? "").trim();
    const qty = Math.round(Number(d.unidades_fardo));
    const bundleQty = qty > 1 && qty <= 10000 ? String(qty) : "";
    // Un "precio de fardo" mayor o igual al de unidad no puede ser por unidad: es el total del fardo
    const bundleTotal = !!prices.bundle && !!prices.unit && Number(prices.bundle) >= Number(prices.unit);
    if (!Object.values(prices).some(Boolean)) throw new Error("no se encontraron precios en la foto");
    return ok({ code: /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(code) ? code : "", prices, bundleQty, bundleTotal });
  } catch (e) {
    return fail(`No se pudieron leer los precios (${e.message}). Escríbelos a mano.`, 502);
  }
}
