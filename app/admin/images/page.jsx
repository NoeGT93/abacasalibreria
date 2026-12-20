"use client";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES } from "@/lib/config";
import AdminLogin from "@/components/AdminLogin";
import ProductForm, { toForm } from "@/components/ProductForm";
import { preparePhoto } from "@/components/photo-prep";

const API = "/api/admin/images";
const MAX_REQUEST = 8 * 1024 * 1024; // envíos de hasta 8 MB (varias fotos en uno)

const prepare = async (file) => {
  const p = await preparePhoto(file);
  return { ...p, size: `${p.final.width}×${p.final.height}`, ratioOk: true };
};

const kb = (n) => `${Math.round(n / 1024)} KB`;
const catLabel = (k) => CATEGORIES.find((c) => c.key === k)?.label ?? "Sin categoría";

export default function AdminImages() {
  const [data, setData] = useState(null); // { products, map }
  const [loadedAt, setLoadedAt] = useState(0);
  const [auth, setAuth] = useState("checking"); // checking | login | ok
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("all"); // all | pending | without
  const [status, setStatus] = useState(null); // { type: ok|error|info, text }
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState([]); // fotos elegidas, aún sin publicar
  const [pendingMain, setPendingMain] = useState(null);
  const [edit, setEdit] = useState(null); // valores del formulario del producto elegido

  async function call(init, okText, url = API) {
    const res = await fetch(url, init);
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) return setAuth("login");
    if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
    setData(json);
    setLoadedAt(Date.now());
    setAuth("ok");
    if (okText) setStatus({ type: "ok", text: okText });
    return json;
  }

  const reload = () => call().catch((e) => setStatus({ type: "error", text: e.message }));
  useEffect(() => {
    // ?tab=pending: viene de "Pendientes de precio"
    const t = new URLSearchParams(location.search).get("tab");
    if (["pending", "without"].includes(t)) setTab(t);
    reload();
    // Dos personas trabajan a la vez: al volver a esta pestaña se ven los productos nuevos
    const onFocus = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onFocus);
    return () => document.removeEventListener("visibilitychange", onFocus);
  }, []);

  const products = useMemo(() => {
    if (!data) return [];
    return data.products.map((p) => {
      const e = data.map[p.code];
      return { ...p, gallery: e?.gallery ?? [], mainImage: e?.mainImage ?? e?.gallery?.[0] ?? null };
    });
  }, [data]);

  const isPending = (p) => p.prices?.unit == null;
  const counts = {
    all: products.length,
    pending: products.filter(isPending).length,
    without: products.filter((p) => !p.gallery.length).length,
  };

  const shown = useMemo(() => {
    const q = query.toLowerCase().trim();
    return products.filter(
      (p) =>
        (tab === "all" || (tab === "pending" ? isPending(p) : !p.gallery.length)) &&
        (!q || `${p.code} ${p.name} ${p.description}`.toLowerCase().includes(q))
    );
  }, [products, query, tab]);

  const current = products.find((p) => p.code === selected);
  // ?w=640: miniatura (o la foto completa si no tiene). La marca de tiempo evita ver una versión anterior en caché.
  const src = (url) => `${url}?w=640&v=${loadedAt}`;
  const savedText = current && isPending(current) ? "Sigue pendiente de precios: no se ve en el catálogo." : "Ya está visible en el catálogo.";

  function select(code) {
    clearPending();
    setSelected(code);
    const p = data.products.find((x) => x.code === code);
    setEdit(p ? toForm(p) : null);
    setStatus(null);
    if (innerWidth < 880) requestAnimationFrame(() => document.querySelector(".admin-panel")?.scrollIntoView({ behavior: "smooth" }));
  }

  function clearPending() {
    pending.forEach((p) => URL.revokeObjectURL(p.preview));
    setPending([]);
    setPendingMain(null);
  }

  async function pick(fileList) {
    const files = [...fileList].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    setBusy(true);
    try {
      const prepared = await Promise.all(files.map(prepare));
      setPending((p) => [...p, ...prepared].slice(0, 12));
      if (!current.gallery.length && !pendingMain) setPendingMain(prepared[0].id);
    } catch {
      setStatus({ type: "error", text: "No se pudo leer una de las fotos. Usa JPG, PNG o WebP." });
    }
    setBusy(false);
  }

  async function publish() {
    setBusy(true);
    setStatus({ type: "info", text: "Publicando…" });
    try {
      // Grupos que quepan en un envío; normalmente es uno solo (= un solo cambio en el sitio).
      const batches = [];
      for (const p of pending) {
        const last = batches.at(-1);
        if (last && last.size + p.file.size < MAX_REQUEST) last.items.push(p), (last.size += p.file.size);
        else batches.push({ items: [p], size: p.file.size });
      }
      const main = pending.find((p) => p.id === pendingMain)?.file.name;
      for (const b of batches) {
        const fd = new FormData();
        fd.append("code", selected);
        if (main && b.items.some((p) => p.file.name === main)) fd.append("main", main);
        b.items.forEach((p) => {
          fd.append("files", p.file);
          if (p.thumb) fd.append("thumbs", p.thumb);
        });
        await call({ method: "POST", body: fd });
      }
      clearPending();
      setStatus({ type: "ok", text: `${pending.length} foto(s) publicada(s). ${savedText}` });
    } catch (e) {
      setStatus({ type: "error", text: e.message });
    }
    setBusy(false);
  }

  async function saveProduct(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const json = await call({ method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: selected, product: edit }) }, null, "/api/admin/products");
      // Volver a lo guardado (p. ej. el total del fardo ya convertido a precio por unidad)
      const saved = json?.products?.find((x) => x.code === selected);
      if (saved) setEdit(toForm(saved));
      if (saved) setStatus({ type: "ok", text: isPending(saved) ? "Datos guardados. Sigue pendiente de precios." : "Precios guardados. Ya está visible en el catálogo." });
    } catch (e) {
      setStatus({ type: "error", text: e.message });
    }
    setBusy(false);
  }

  async function deleteProduct() {
    if (!confirm(`¿Borrar el producto ${selected} y todas sus fotos? No se puede deshacer.`)) return;
    setBusy(true);
    try {
      await call({ method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: selected }) }, `Producto ${selected} borrado.`, "/api/admin/products");
      setSelected(null);
      setEdit(null);
    } catch (e) {
      setStatus({ type: "error", text: e.message });
    }
    setBusy(false);
  }

  async function patch(action, url) {
    if (action === "remove" && !confirm("¿Quitar esta foto del producto?")) return;
    setBusy(true);
    try {
      await call(
        { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: selected, action, url }) },
        action === "main" ? `Foto principal actualizada. ${savedText}` : `Foto quitada. ${savedText}`
      );
    } catch (e) {
      setStatus({ type: "error", text: e.message });
    }
    setBusy(false);
  }

  if (auth === "checking")
    return <section className="wrap page">{status ? <p className="admin-status is-error">{status.text}</p> : <p className="muted">Cargando…</p>}</section>;
  if (auth === "login") return <AdminLogin onDone={reload} />;

  return (
    <section className="wrap page admin">
      <div className="admin-top">
        <div>
          <h1 className="page-title">Productos</h1>
          <p className="muted">
            {counts.all} productos · {counts.pending} pendientes de precio ·{" "}
            Los productos con precio se ven en el catálogo al instante.
          </p>
        </div>
        <div className="admin-actions">
          <a className="btn btn-primary" href="/admin/nuevo">+ Nuevo producto</a>
          <a className="btn btn-secondary" href="/admin/metricas">Ver métricas</a>
          <button className="btn btn-secondary" onClick={async () => { await fetch("/api/admin/session", { method: "DELETE" }); setAuth("login"); }}>
            Cerrar sesión
          </button>
        </div>
      </div>
      {status && <p className={`admin-status is-${status.type}`} role="status">{status.text}</p>}

      <div className="admin-layout">
        <div className="admin-list">
          <input className="admin-filter" type="search" placeholder="Buscar por código o nombre" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="admin-tabs" role="group" aria-label="Filtrar">
            {[["all", "Todos"], ["pending", "Sin precio"], ["without", "Sin foto"]].map(([k, label]) => (
              <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{label} ({counts[k]})</button>
            ))}
          </div>
          <ul>
            {shown.map((p) => (
              <li key={p.code}>
                <button className="admin-row" aria-pressed={p.code === selected} onClick={() => select(p.code)}>
                  <span className="admin-thumb">{p.mainImage ? <img src={src(p.mainImage)} alt="" loading="lazy" /> : <NoPhoto />}</span>
                  <span className="admin-row-text">
                    <strong>{p.code}</strong>
                    <span>{p.name}</span>
                    {isPending(p) && <em className="admin-pending">Sin precio</em>}
                  </span>
                  <span className={`dot ${p.gallery.length ? "on" : ""}`} title={p.gallery.length ? "Con foto" : "Sin foto"}>{p.gallery.length}</span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="admin-empty muted">{products.length ? "Sin resultados" : "Aún no hay productos. Crea el primero con + Nuevo producto."}</li>}
          </ul>
        </div>

        <div className="admin-panel">
          {!current ? (
            <p className="muted">Selecciona un producto de la lista para ver y subir sus fotografías.</p>
          ) : (
            <>
              <div>
                <p className="code">Código {current.code} · {catLabel(current.category)}</p>
                <h2>{current.name}</h2>
              </div>

              {edit && (
                <form className="np-form" onSubmit={saveProduct}>
                  <ProductForm value={edit} onChange={setEdit} codeLocked onStatus={setStatus} />
                  <div className="np-actions">
                    <button className="btn btn-primary" disabled={busy}>
                      {isPending(current) && String(edit.prices.unit).trim() ? "Guardar y publicar" : "Guardar datos"}
                    </button>
                    <button type="button" className="link-btn danger" disabled={busy} onClick={deleteProduct}>Borrar producto</button>
                  </div>
                </form>
              )}

              <h3 className="admin-h3">Fotos publicadas ({current.gallery.length})</h3>
              {current.gallery.length ? (
                <ul className="admin-gallery">
                  {current.gallery.map((url) => (
                    <li key={url} className={url === current.mainImage ? "is-main" : ""}>
                      <span className="admin-gallery-img"><img src={src(url)} alt="" loading="lazy" /></span>
                      <span className="fname" title={url}>{url.split("/").pop()}</span>
                      <div className="admin-actions">
                        {url === current.mainImage ? (
                          <span className="badge">★ Principal</span>
                        ) : (
                          <button className="link-btn" disabled={busy} onClick={() => patch("main", url)}>Hacer principal</button>
                        )}
                        <button className="link-btn danger" disabled={busy} onClick={() => patch("remove", url)}>Quitar</button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Este producto aún no tiene fotos.</p>
              )}

              <h3 className="admin-h3">Agregar fotos</h3>
              <label
                className={`dropzone ${busy ? "is-busy" : ""}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files); }}
              >
                <strong>Elegir fotos</strong>
                <span className="muted">o arrástralas aquí · se comprimen y se mejora la luz automáticamente</span>
                <input type="file" accept="image/*" multiple hidden disabled={busy}
                  onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
              </label>

              {pending.length > 0 && (
                <div className="pending">
                  <p className="muted">Revisa las fotos antes de publicar. Marca cuál será la principal.</p>
                  <ul className="admin-gallery">
                    {pending.map((p) => {
                      return (
                        <li key={p.id} className={p.id === pendingMain ? "is-main" : ""}>
                          <span className="admin-gallery-img"><img src={p.preview} alt="" /></span>
                          <span className="fname" title={p.file.name}>{p.file.name}</span>
                          <span className="fmeta">{p.size} · {kb(p.file.size)}</span>
                          
                          <label className="radio">
                            <input type="radio" name="pending-main" checked={p.id === pendingMain} onChange={() => setPendingMain(p.id)} /> Principal
                          </label>
                          <button className="link-btn danger" onClick={() => {
                            URL.revokeObjectURL(p.preview);
                            setPending((list) => list.filter((x) => x.id !== p.id));
                            if (pendingMain === p.id) setPendingMain(null);
                          }}>Descartar</button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="pending-actions">
                    <button className="btn btn-primary" disabled={busy} onClick={publish}>
                      {busy ? "Publicando…" : `Publicar ${pending.length} foto(s)`}
                    </button>
                    <button className="link-btn" disabled={busy} onClick={clearPending}>Cancelar</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}


const NoPhoto = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a2acb8" strokeWidth="1.5" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4 18 5-5 4 4 3-3 4 4" />
  </svg>
);
