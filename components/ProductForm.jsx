"use client";
import { CATEGORIES } from "@/lib/config";

export const EMPTY_PRODUCT = { code: "", name: "", category: "otros", description: "", prices: { unit: "", dozen: "", bundle: "", distributor: "" } };

// Campos del producto. value/onChange con la forma de EMPTY_PRODUCT; los precios se validan en el servidor.
export default function ProductForm({ value, onChange, codeLocked = false, codeRef, aiState }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const setPrice = (k) => (e) => onChange({ ...value, prices: { ...value.prices, [k]: e.target.value } });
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
        <input ref={codeRef} value={value.code} onChange={set("code")} required disabled={codeLocked} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={40} placeholder="Ej. 20250429051" />
      </label>
      <label className="pf-field">
        <span>Nombre * {aiState === "loading" && <em className="pf-ai">Reconociendo producto…</em>}{aiState === "done" && <em className="pf-ai">Sugerido por la IA · revísalo</em>}</span>
        <input value={value.name} onChange={set("name")} required minLength={2} maxLength={120} placeholder="Nombre del producto" />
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
      <div className="pf-prices">
        {money("unit", "Precio unidad", null, true)}
        {money("dozen", "Precio docena", "Por unidad, desde 4")}
        {money("bundle", "Precio fardo", "Por unidad, desde 24")}
        {money("distributor", "Distribuidor", "Si no hay fardo")}
      </div>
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
});
