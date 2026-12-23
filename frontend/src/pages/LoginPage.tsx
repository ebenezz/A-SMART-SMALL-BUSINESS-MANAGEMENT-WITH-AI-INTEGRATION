import React, { useState } from "react";
import { Languages, Lock, User as UserIcon } from "lucide-react";
import { api, setStoredToken } from "../api";
import { CustomCheckbox, FormField } from "../components/CustomUI";
import { ForgotPasswordModal } from "../components/modals/ForgotPasswordModal";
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
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgot, setShowForgot] = useState(false);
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
    <div className="login-backdrop">
      <div className="login-shell">
        <div className="login-hero">
          <div style={{ position: "relative", zIndex: 2 }}>
            <div style={{ fontSize: "2rem", fontWeight: 800, letterSpacing: "0.02em", lineHeight: 1.1 }}>
              {lang === "am" ? "እንኳን ደህና መጡ" : "WELCOME"}
            </div>
            <div style={{ fontSize: "0.86rem", fontWeight: 700, letterSpacing: "0.06em", marginTop: "0.4rem", color: "var(--sage)" }}>
              {lang === "am" ? "ብልጥ የንግድ አስተዳደር ስርዓት" : "SMART SMALL BUSINESS SYSTEM"}
            </div>
            <p style={{ fontSize: "0.82rem", lineHeight: 1.55, opacity: 0.85, marginTop: "1rem", maxWidth: 300 }}>
              {lang === "am"
                ? "ሽያጭ፣ ክምችት፣ የፋይናንስ ሪፖርት እና የAI የፍላጎት ትንበያን በአንድ ቦታ ያስተዳድሩ።"
                : "Unified Point-of-Sale, automated inventory control, P&L financial reporting, and AI-powered weekly demand forecasting."}
            </p>
            <button
              type="button"
              className="ghost-dark-btn"
              style={{ width: "auto", padding: "0.45rem 0.85rem", marginTop: "0.5rem" }}
              onClick={() => setLang(lang === "en" ? "am" : "en")}
            >
              <Languages size={14} /> {lang === "en" ? "አማርኛ" : "English"}
            </button>
          </div>
          <div className="login-orb-1" />
          <div className="login-orb-2" />
        </div>

        <div className="login-form-pane">
          <div style={{ marginBottom: "1.25rem" }}>
            <h2 style={{ margin: 0, fontSize: "1.65rem", fontWeight: 800, color: "var(--ink)" }}>
              {t.signIn}
            </h2>
            <p style={{ margin: "0.25rem 0 0", fontSize: "0.8rem", color: "var(--ink-muted)" }}>
              {t.loginSubtitle}
            </p>
          </div>

          <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.85rem" }}>
            <FormField error={errors.username}>
              <div className={`icon-input-wrap ${errors.username ? "has-error" : ""}`}>
                <UserIcon size={16} color="var(--ink-muted)" />
                <input
                  placeholder={t.username}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            </FormField>

            <FormField error={errors.password}>
              <div className={`icon-input-wrap ${errors.password ? "has-error" : ""}`}>
                <Lock size={16} color="var(--ink-muted)" />
                <input
                  type={showPass ? "text" : "password"}
                  placeholder={t.password}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="show-pass-btn"
                  onClick={() => setShowPass((p) => !p)}
                >
                  {showPass ? "HIDE" : "SHOW"}
                </button>
              </div>
            </FormField>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <CustomCheckbox checked={rememberMe} onChange={setRememberMe} label="Remember me" />
              <button
                type="button"
                className="show-pass-btn"
                onClick={() => setShowForgot(true)}
              >
                {t.forgotPassword}
              </button>
            </div>

            {errors.form && <div className="field-error">{errors.form}</div>}

            <button className="btn btn-ink" type="submit" style={{ padding: "0.72rem", borderRadius: "12px", fontSize: "0.92rem" }}>
              {t.signIn}
            </button>
          </form>

          <div className="login-divider">Or</div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.45rem" }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: "0.76rem", padding: "0.5rem 0.4rem" }}
              onClick={() => {
                setUsername("owner");
                setPassword("owner123");
                setErrors({});
              }}
            >
              Owner
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: "0.76rem", padding: "0.5rem 0.4rem" }}
              onClick={() => {
                setUsername("manager");
                setPassword("manager123");
                setErrors({});
              }}
            >
              Inv. Manager
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: "0.76rem", padding: "0.5rem 0.4rem" }}
              onClick={() => {
                setUsername("cashier");
                setPassword("cashier123");
                setErrors({});
              }}
            >
              Cashier
            </button>
          </div>

          <div className="login-orb-corner" />
        </div>
      </div>
      {showForgot && <ForgotPasswordModal lang={lang} onClose={() => setShowForgot(false)} />}
    </div>
  );
}
