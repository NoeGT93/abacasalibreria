"use client";
import { useRef, useState } from "react";
import { CATEGORIES } from "@/lib/config";
import { photoForReading } from "@/components/photo-prep";

export const EMPTY_PRODUCT = { code: "", name: "", category: "otros", description: "", prices: { unit: "", dozen: "", bundle: "", distributor: "" }, bundleQty: "", bundleTotal: false };

// Campos del producto. value/onChange con la forma de EMPTY_PRODUCT; los precios se validan en el servidor.
// onChange recibe un valor o una función (setState). onScanCode: botón para leer el código de barras (opcional).
// showPrices=false oculta los precios (fase 1: foto y código; los precios los pone otra persona después).
// onStatus: mensajes de la lectura de precios desde una foto del sistema.
export default function ProductForm({ value, onChange, codeLocked = false, codeRef, aiState, onScanCode, reading, showPrices = true, onStatus = () => {} }) {
  const pricesInput = useRef(null);
  const [readingPrices, setReadingPrices] = useState(false);

  // Foto de la pantalla del sistema: copia los precios (y el código si aún no hay)
  async function readPrices(file) {
    if (!file) return;
    setReadingPrices(true);
    try {
      const res = await fetch("/api/admin/read-prices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: await photoForReading(file) }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
      onChange((f) => ({
        ...f,
        code: f.code || json.code,
        prices: Object.fromEntries(Object.entries(f.prices).map(([k, v]) => [k, json.prices[k] || v])),
        ...(json.prices.bundle && { bundleTotal: json.bundleTotal }),
        bundleQty: json.bundleQty || f.bundleQty,
      }));
      const differs = json.code && value.code && json.code.toUpperCase() !== value.code.trim().toUpperCase();
      onStatus({
        type: differs ? "error" : "ok",
        text: differs
          ? `Ojo: la pantalla muestra el código ${json.code}, distinto del de este producto (${value.code}). Revisa antes de guardar.`
          : json.bundleTotal && !json.bundleQty && !value.bundleQty
            ? "Precios copiados. El fardo parece ser el total: escribe cuántas unidades trae para calcular el precio por unidad."
            : "Precios copiados de la foto. Revísalos antes de guardar.",
      });
    } catch (e) {
      onStatus({ type: "error", text: e.message });
    }
    setReadingPrices(false);
  }

  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const setPrice = (k) => (e) => onChange({ ...value, prices: { ...value.prices, [k]: e.target.value } });
  // Vista previa del precio por unidad cuando el fardo se escribe como total
  const qty = Number(value.bundleQty);
  const raw = String(value.prices.bundle ?? "").replace(/[q\s]/gi, "");
  const total = Number(raw.includes(".") ? raw.replace(/,/g, "") : raw.replace(",", "."));
  const each = value.bundleTotal && qty > 0 && total > 0 ? `= Q${(Math.round((total / qty) * 100) / 100).toFixed(2)} c/u` : null;
  const money = (k, label, hint, required = false) => (
    <label className="pf-field">
      <span>{label}{required && " *"}</span>
      <span className="pf-money">
        <b>Q</b>
        <input inputMode="decimal" placeholder="0.00" value={value.prices[k] ?? ""} onChange={setPrice(k)} required={required} pattern="[Qq]?\s*[0-9]+([.,][0-9]{1,2})?" />
      </span>
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
  return (
    <div className="pf">
      <label className="pf-field">
        <span>Código *</span>
        <span className="pf-code">
          {/* Un lector de código de barras USB/Bluetooth escribe aquí y termina con Enter: pasa al siguiente campo sin enviar */}
          <input ref={codeRef} value={value.code} onChange={set("code")} required disabled={codeLocked} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={40} placeholder="Escanea o escribe el código"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.closest(".pf").querySelector("[data-next]")?.focus(); } }} />
          {onScanCode && !codeLocked && (
            <button type="button" className="btn btn-secondary pf-scan" onClick={onScanCode} disabled={reading === "code"}>
              <BarcodeIcon /> {reading === "code" ? "Leyendo…" : "Escanear"}
            </button>
          )}
        </span>
      </label>
      <label className="pf-field">
        <span>Nombre * {aiState === "loading" && <em className="pf-ai">Reconociendo producto…</em>}{aiState === "done" && <em className="pf-ai">Sugerido por la IA · revísalo</em>}</span>
        <input data-next value={value.name} onChange={set("name")} required minLength={2} maxLength={120} placeholder="Nombre del producto" />
      </label>
      <label className="pf-field">
        <span>Categoría</span>
        <select value={value.category} onChange={set("category")}>
          {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </label>
      <label className="pf-field">
        <span>Descripción</span>
        <textarea rows={2} value={value.description} onChange={set("description")} maxLength={500} placeholder="Material, color, cantidad…" />
      </label>
      {showPrices && (<>
      <input ref={pricesInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { readPrices(e.target.files[0]); e.target.value = ""; }} />
      <button type="button" className="np-chip pf-price-photo" onClick={() => pricesInput.current.click()} disabled={readingPrices}>
        {readingPrices ? "Leyendo precios…" : "📷 Copiar precios desde una foto del sistema"}
      </button>
      <div className="pf-prices">
        {money("unit", "Precio unidad", value.prices.unit ? null : "Sin precio = pendiente, no se publica")}
        {money("dozen", "Precio docena", "Por unidad, desde 4")}
        {money("distributor", "Distribuidor", "Si no hay fardo")}
      </div>
      <fieldset className="pf-bundle">
        <legend>Fardo</legend>
        <label className="pf-field">
          <span>Unidades por fardo</span>
          <input inputMode="numeric" pattern="[0-9]*" placeholder="24" value={value.bundleQty ?? ""} onChange={set("bundleQty")} />
        </label>
        {money("bundle", "Precio fardo", each || (value.bundleTotal ? "Total del fardo" : "Por unidad"))}
        <div className="pf-seg" role="radiogroup" aria-label="El precio del fardo es">
          {[[false, "Precio c/u"], [true, "Total del fardo"]].map(([v, label]) => (
            <button key={label} type="button" role="radio" aria-checked={!!value.bundleTotal === v} className={!!value.bundleTotal === v ? "on" : ""}
              onClick={() => onChange({ ...value, bundleTotal: v })}>{label}</button>
          ))}
        </div>
      </fieldset>
      </>)}
    </div>
  );
}

// Producto guardado -> valores del formulario (precios como texto)
export const toForm = (p) => ({
  code: p.code,
  name: p.name,
  category: p.category || "otros",
  description: p.description || "",
  prices: Object.fromEntries(["unit", "dozen", "bundle", "distributor"].map((k) => [k, p.prices?.[k] != null ? String(p.prices[k]) : ""])),
  bundleQty: p.bundleQty ? String(p.bundleQty) : "",
  bundleTotal: false, // guardado siempre por unidad
});

const BarcodeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M4 6v12M7 6v12M10.5 6v12M14 6v12M17 6v12M20 6v12" />
  </svg>
);
