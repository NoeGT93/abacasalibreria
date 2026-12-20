# Librería ABACSA

Catálogo de librería (independiente de los de perfumes y Navidad): Facebook / Instagram → catálogo → pedido → WhatsApp (+502 4031-7724).
Sin pagos ni registro de clientes. Next.js 15 en **Cloudflare Workers** (adaptador OpenNext), productos y fotos en **Cloudflare R2**, reconocimiento de productos con **Workers AI**.

```
GitHub (código) ──push──> Cloudflare Workers Builds ──> Worker
Celular → /admin/nuevo ──> R2 (productos + fotos)        ← sin Excel, commits ni deploys
                     └──> Workers AI (nombre y categoría sugeridos por la foto)
```

## Agregar productos desde el celular

`/admin` (abre `/admin/nuevo`) → contraseña → **Tomar foto**:

1. La foto se prepara **en el celular** antes de subirse (`components/photo-prep.js`):
   - se endereza y se reduce a 1600 px como máximo;
   - si está oscura, se **mejora la iluminación** (niveles + gamma, `lib/photo-enhance.mjs`); el botón “Luz mejorada” la quita o la vuelve a aplicar;
   - se **comprime para web** en WebP (JPG si el navegador no genera WebP), buscando ≤ 250 KB con calidad 0.82 → 0.6;
   - se genera la miniatura WebP de 640 px.
2. La IA (`@cf/meta/llama-4-scout-17b-16e-instruct`, `app/api/admin/identify`) mira una copia de 512 px y propone **nombre, categoría y descripción**. Solo rellena campos vacíos; si falla, se escriben a mano.
3. La pantalla baja sola al formulario y pide **código** y **precios** (unidad obligatorio; docena, fardo y distribuidor opcionales).
4. **Publicar producto**: aparece en el catálogo al instante. La primera foto es la principal; “Otra foto” agrega más.

El código no puede repetirse en esta librería **ni** en los catálogos de perfumes y Navidad (`lib/foreign-codes.js` lee sus `products.json` públicos; si no responden, no se guarda).

`/admin/images` (**Productos**): buscar, editar datos y precios, borrar un producto (con sus fotos), y agregar, quitar o elegir la foto principal.

## Desarrollo

```bash
npm install
cp .env.example .dev.vars          # contraseña local del admin
npm run dev                        # http://localhost:3000 (la IA usa Workers AI real: requiere wrangler login)
npm run preview                    # runtime real de Workers en local
npm test
```

## Estructura

| Ruta | Qué es |
| --- | --- |
| `lib/products.js` | Productos en R2 (`meta/products.json`): alta, edición y borrado |
| `lib/product-store.mjs` | Validación de datos y precios (probada en `scripts/test-products.mjs`) |
| `lib/catalog.js` | Productos + fotos (lee R2 en cada visita) |
| `lib/photos.js` | Acceso a R2: fotos, miniaturas y asociación código → fotos |
| `lib/config.js` | Categorías (la IA elige entre ellas), WhatsApp y escalas de precio |
| `app/admin/nuevo` | Alta de productos desde el celular |
| `app/admin/images` | Lista de productos, edición y fotos |
| `wrangler.jsonc` | Bucket R2 `abacsa-libreria-fotos`, Workers AI, límites de login y métricas |

### R2

| Clave | Contenido |
| --- | --- |
| `meta/products.json` | Lista de productos (más recientes primero) |
| `products/<código>/<nombre>` | Foto completa (≤ 1600 px, WebP o JPG) |
| `thumbs/<código>/<nombre>.webp` | Miniatura 640 px |
| `meta/product-images.json` | `{ código: { mainImage, gallery } }` |

Las escrituras van condicionadas al etag: dos personas guardando a la vez no se pisan.

## Precios

| Cantidad (mismo código) | Precio |
| --- | --- |
| 1–3 | Unidad |
| 4–23 | Por mayor (precio docena) |
| 24+ | Fardo (si no existe, Distribuidor) |

Los precios por volumen deben ser menores que el de unidad.

## Publicar en Cloudflare (una vez)

```bash
npx wrangler login
npx wrangler r2 bucket create abacsa-libreria-fotos
npx wrangler secret put ADMIN_PASSWORD
npm run deploy
```

Workers AI no necesita llave: usa la cuenta de Cloudflare (tiene un uso diario gratuito; cada foto reconocida consume una pequeña parte).
