import React, { useState } from "react";
import { Languages, Store } from "lucide-react";
import { api, setStoredToken } from "../api";
import { FormField } from "../components/CustomUI";
import { translations, type Lang } from "../i18n";
import type { User } from "../types";

export function LoginPage({
  lang,
  setLang,
  onSuccess,
}: {
  lang: Lang;
  setLang: (l: Lang) => void;
  onSuccess: (user: User) => void;
}) {
  const t = translations[lang];
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ username?: string; password?: string; form?: string }>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErr: { username?: string; password?: string } = {};
    if (!username.trim()) nextErr.username = t.errRequired;
    if (!password.trim()) nextErr.password = t.errRequired;
    if (nextErr.username || nextErr.password) {
      setErrors(nextErr);
      return;
    }
    setErrors({});
    try {
      const res = await api.login(username.trim(), password);
      setStoredToken(res.access_token);
      onSuccess(res.user);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Login failed" });
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1.25rem", background: "var(--canvas)" }}>
      <div className="card" style={{ maxWidth: 430, width: "100%", padding: "1.75rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <div className="brand-icon"><Store size={18} /></div>
            <div>
              <h2 style={{ margin: 0, fontSize: "1.1rem" }}>{t.loginTitle}</h2>
              <p style={{ margin: "0.15rem 0 0", fontSize: "0.8rem", color: "var(--ink-muted)" }}>{t.loginSubtitle}</p>
            </div>
          </div>
          <button className="btn btn-secondary" type="button" onClick={() => setLang(lang === "en" ? "am" : "en")}>
            <Languages size={15} /> {lang === "en" ? "አማርኛ" : "EN"}
          </button>
        </div>

        <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
          <FormField label={t.username} error={errors.username}>
            <input className={`input ${errors.username ? "has-error" : ""}`} value={username} onChange={(e) => setUsername(e.target.value)} />
          </FormField>
          <FormField label={t.password} error={errors.password}>
            <input className={`input ${errors.password ? "has-error" : ""}`} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
          {errors.form && <div className="field-error">{errors.form}</div>}
          <button className="btn btn-primary" type="submit" style={{ padding: "0.65rem" }}>
            {t.signIn}
          </button>
        </form>

        <div style={{ marginTop: "1.25rem", borderTop: "1px solid var(--ink-subtle)", paddingTop: "0.9rem" }}>
          <div style={{ fontSize: "0.76rem", color: "var(--ink-muted)", marginBottom: "0.5rem" }}>{t.quickFill}</div>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <button className="btn btn-secondary" type="button" onClick={() => { setUsername("owner"); setPassword("owner123"); setErrors({}); }}>Owner</button>
            <button className="btn btn-secondary" type="button" onClick={() => { setUsername("manager"); setPassword("manager123"); setErrors({}); }}>Inv. Manager</button>
            <button className="btn btn-secondary" type="button" onClick={() => { setUsername("cashier"); setPassword("cashier123"); setErrors({}); }}>Cashier</button>
          </div>
        </div>
      </div>
    </div>
  );
}
