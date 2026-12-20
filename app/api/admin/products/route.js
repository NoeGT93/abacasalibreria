import { guard, readPhotos, run } from "@/lib/admin-api";
import { createProduct, deleteProduct, editProduct } from "@/lib/products";

export const dynamic = "force-dynamic";

// Alta: multipart con "product" (JSON) + fotos (files/thumbs/main). Responde el estado completo del admin.
export async function POST(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const form = await req.formData();
  return run(async () => {
    const input = JSON.parse(form.get("product") || "{}");
    await createProduct(input, await readPhotos(form), form.get("main") || null);
  });
}

export async function PATCH(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const { code, product } = await req.json();
  return run(() => editProduct(code, product));
}

export async function DELETE(req) {
  const blocked = guard(req);
  if (blocked) return blocked;
  const { code } = await req.json();
  return run(() => deleteProduct(code));
}
