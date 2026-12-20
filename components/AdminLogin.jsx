"use client";
import { useState } from "react";

export default function AdminLogin({ onDone }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
    setBusy(false);
    if (res.ok) onDone();
    else setError((await res.json().catch(() => ({}))).error || "No se pudo iniciar sesión");
  }
  return (
    <section className="wrap page">
      <form className="login" onSubmit={submit}>
        <h1>Administrador</h1>
        <p className="muted">Ingresa la contraseña para gestionar los productos.</p>
        <label className="login-field">
          <span>Contraseña</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        </label>
        {error && <p className="admin-status is-error" role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </section>
  );
}
