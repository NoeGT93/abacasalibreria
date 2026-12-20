import { getProducts } from "@/lib/catalog";
import { guard, readPhotos, run } from "@/lib/admin-api";
import { addImages, removeImage, setMain } from "@/lib/photos";

export const dynamic = "force-dynamic";

async function exists(code) {
  return (await getProducts(true)).some((p) => p.code === code);
}

export async function GET(req) {
  return guard(req) || run(() => {});
}

export async function POST(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const form = await req.formData();
  const code = form.get("code");
  return run(async () => {
    if (!(await exists(code))) throw new Error("Código inexistente");
    await addImages(code, await readPhotos(form), form.get("main") || null);
  });
}

export async function PATCH(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const { code, action, url } = await req.json();
  return run(async () => {
    if (!(await exists(code))) throw new Error("Código inexistente");
    if (action === "main") return setMain(code, url);
    if (action === "remove") return removeImage(code, url);
    throw new Error("Acción inválida");
  });
}
