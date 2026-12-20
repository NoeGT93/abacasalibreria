"use client";
// Alta de productos desde el celular: tomar foto → se comprime y mejora la luz → la IA sugiere
// nombre, categoría y descripción → se piden código y precios → se publica al instante.
import { useEffect, useRef, useState } from "react";
import AdminLogin from "@/components/AdminLogin";
import ProductForm, { EMPTY_PRODUCT } from "@/components/ProductForm";
import { kb, photoForReading, preparePhoto } from "@/components/photo-prep";
import { readBarcode } from "@/components/barcode";

export default function NewProduct() {
  const [auth, setAuth] = useState("checking"); // checking | login | ok
  const [photos, setPhotos] = useState([]); // [{ ...preparePhoto(), source: File }]
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [ai, setAi] = useState(null); // null | loading | done | error
  const [status, setStatus] = useState(null); // { type, text }
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(null); // productos en el catálogo
  const [reading, setReading] = useState(null); // null | code | prices
  const camera = useRef(null);
  const gallery = useRef(null);
  const scanInput = useRef(null);
  const pricesInput = useRef(null);
  const codeRef = useRef(null);
  const formRef = useRef(null);

  async function load() {
    const res = await fetch("/api/admin/images");
    if (res.status === 401) return setAuth("login");
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return setStatus({ type: "error", text: json.error || `Error ${res.status}` });
    setCount(json.products.length);
    setAuth("ok");
  }
  useEffect(() => {
    load();
  }, []);

  async function identify(photo) {
    setAi("loading");
    try {
      const res = await fetch("/api/admin/identify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: photo.aiImage }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
      // Solo rellena lo que aún está vacío: no pisa lo que ya escribiste
      setForm((f) => ({
        ...f,
        name: f.name || json.name,
        category: f.category === "otros" ? json.category : f.category,
        description: f.description || json.description,
      }));
      setAi("done");
    } catch (e) {
      setAi("error");
      setStatus({ type: "info", text: e.message });
    }
  }

  async function addFiles(list) {
    const files = [...list].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    setStatus({ type: "info", text: "Preparando foto…" });
    try {
      const ready = [];
      for (const f of files) ready.push({ ...(await preparePhoto(f)), source: f });
      const first = !photos.length;
      setPhotos((p) => [...p, ...ready]);
      setStatus(null);
      if (first) {
        identify(ready[0]);
        readBarcode(files[0]).then((code) => code && setForm((f) => (f.code ? f : { ...f, code }))).catch(() => {});
        // Foto lista: pasa a los demás campos
        requestAnimationFrame(() => {
          formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          codeRef.current?.focus({ preventScroll: true });
        });
      }
    } catch (e) {
      setStatus({ type: "error", text: `No se pudo leer la foto: ${e.message}` });
    }
  }

  // Foto del código de barras (botón Escanear). Si no se lee, se pide escribirlo.
  async function scanCode(file) {
    if (!file) return;
    setReading("code");
    try {
      const code = await readBarcode(file);
      if (!code) throw new Error();
      setForm((f) => ({ ...f, code }));
      setStatus({ type: "ok", text: `Código leído: ${code}` });
      requestAnimationFrame(() => codeRef.current?.closest(".pf")?.querySelector("[data-next]")?.focus());
    } catch {
      setStatus({ type: "error", text: "No se pudo leer el código de barras. Escríbelo a mano o toma la foto más cerca y con buena luz." });
      requestAnimationFrame(() => codeRef.current?.focus());
    }
    setReading(null);
  }

  // Foto de la pantalla del sistema: copia los precios (y el código si aún no hay)
  async function readPrices(file) {
    if (!file) return;
    setReading("prices");
    try {
      const res = await fetch("/api/admin/read-prices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: await photoForReading(file) }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
      setForm((f) => ({
        ...f,
        code: f.code || json.code,
        prices: Object.fromEntries(Object.entries(f.prices).map(([k, v]) => [k, json.prices[k] || v])),
        ...(json.prices.bundle && { bundleTotal: json.bundleTotal }),
        bundleQty: json.bundleQty || f.bundleQty,
      }));
      const differs = json.code && form.code && json.code.toUpperCase() !== form.code.trim().toUpperCase();
      setStatus({
        type: differs ? "error" : "ok",
        text: differs
          ? `Ojo: la pantalla muestra el código ${json.code}, distinto del escaneado (${form.code}). Revisa antes de publicar.`
          : json.bundleTotal && !json.bundleQty && !form.bundleQty
            ? "Precios copiados. El fardo parece ser el total: escribe cuántas unidades trae para calcular el precio por unidad."
            : "Precios copiados de la foto. Revísalos antes de publicar.",
      });
    } catch (e) {
      setStatus({ type: "error", text: e.message });
    }
    setReading(null);
  }

  // Quitar o volver a aplicar la mejora de luz sobre la foto original
  async function toggleEnhance(photo) {
    const redo = await preparePhoto(photo.source, { enhance: !photo.enhanced });
    if (!photo.enhanced && !redo.enhanced) return setStatus({ type: "info", text: "Esta foto tiene buena luz: no necesita mejora." });
    URL.revokeObjectURL(photo.preview);
    setPhotos((list) => list.map((p) => (p.id === photo.id ? { ...redo, id: p.id, source: p.source } : p)));
  }

  function remove(photo) {
    URL.revokeObjectURL(photo.preview);
    setPhotos((list) => list.filter((p) => p.id !== photo.id));
  }

  function reset() {
    photos.forEach((p) => URL.revokeObjectURL(p.preview));
    setPhotos([]);
    setForm(EMPTY_PRODUCT);
    setAi(null);
  }

  async function save(e) {
    e.preventDefault();
    if (!photos.length) return setStatus({ type: "error", text: "Toma al menos una foto del producto." });
    setBusy(true);
    setStatus({ type: "info", text: "Guardando…" });
    const fd = new FormData();
    fd.append("product", JSON.stringify(form));
    photos.forEach((p) => {
      fd.append("files", p.file);
      if (p.thumb) fd.append("thumbs", p.thumb);
    });
    fd.append("main", photos[0].file.name);
    try {
      const res = await fetch("/api/admin/products", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) return setAuth("login");
      if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
      setCount(json.products.length);
      setStatus({ type: "ok", text: `Publicado: ${form.name} (${form.code.trim()}). Ya aparece en el catálogo.` });
      reset();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setStatus({ type: "error", text: e.message });
    }
    setBusy(false);
  }

  if (auth === "checking") return <section className="wrap page">{status ? <p className="admin-status is-error">{status.text}</p> : <p className="muted">Cargando…</p>}</section>;
  if (auth === "login") return <AdminLogin onDone={load} />;

  const before = photos.reduce((a, p) => a + p.original.size, 0);
  const after = photos.reduce((a, p) => a + p.file.size, 0);

  return (
    <section className="wrap page admin np">
      <div className="admin-top">
        <div>
          <h1 className="page-title">Nuevo producto</h1>
          <p className="muted">{count != null && `${count} productos en el catálogo · `}Toma la foto y completa los datos.</p>
        </div>
        <div className="admin-actions">
          <a className="btn btn-secondary" href="/admin/images">Productos</a>
        </div>
      </div>
      {status && <p className={`admin-status is-${status.type}`} role="status">{status.text}</p>}

      {/* capture="environment": abre directo la cámara trasera en el celular */}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
      <input ref={scanInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { scanCode(e.target.files[0]); e.target.value = ""; }} />
      <input ref={pricesInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { readPrices(e.target.files[0]); e.target.value = ""; }} />

      {!photos.length ? (
        <div className="np-start">
          <button type="button" className="np-camera" onClick={() => camera.current.click()}>
            <CameraIcon />
            <strong>Tomar foto</strong>
            <span>Fondo claro, producto centrado</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => gallery.current.click()}>Elegir de la galería</button>
        </div>
      ) : (
        <>
          <ul className="np-photos">
            {photos.map((p, i) => (
              <li key={p.id}>
                <span className="np-img"><img src={p.preview} alt="" />{i === 0 && <span className="badge">Principal</span>}</span>
                <span className="np-meta">{kb(p.original.size)} → <b>{kb(p.file.size)}</b> · {p.final.width}×{p.final.height}</span>
                <span className="np-row">
                  <button type="button" className={`np-chip ${p.enhanced ? "on" : ""}`} onClick={() => toggleEnhance(p)} aria-pressed={p.enhanced}>
                    {p.enhanced ? "✓ Luz mejorada" : "Mejorar luz"}
                  </button>
                  <button type="button" className="link-btn danger" onClick={() => remove(p)}>Quitar</button>
                </span>
              </li>
            ))}
            <li className="np-add">
              <button type="button" onClick={() => camera.current.click()}><CameraIcon /><span>Otra foto</span></button>
            </li>
          </ul>
          <p className="muted np-total">Total {kb(before)} → {kb(after)} ({Math.round((1 - after / before) * 100)} % menos)</p>
        </>
      )}

      <form ref={formRef} className="np-form" onSubmit={save}>
        <ProductForm value={form} onChange={setForm} codeRef={codeRef} aiState={ai} reading={reading}
          onScanCode={() => scanInput.current.click()} onPricePhoto={() => pricesInput.current.click()} />
        <div className="np-actions">
          <button className="btn btn-primary" disabled={busy || !photos.length}>{busy ? "Publicando…" : "Publicar producto"}</button>
          {photos.length > 0 && <button type="button" className="link-btn" disabled={busy} onClick={reset}>Empezar de nuevo</button>}
        </div>
      </form>
    </section>
  );
}

const CameraIcon = () => (
  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </svg>
);
