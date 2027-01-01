import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BrainCircuit,
  Eye,
  EyeOff,
  Languages,
  Lock,
  Package,
  ShoppingCart,
  Store,
  TrendingUp,
  User as UserIcon,
} from "lucide-react";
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
  const [busy, setBusy] = useState(false);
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
    setBusy(true);
    try {
      const res = await api.login(username.trim(), password);
      setStoredToken(res.access_token);
      onSuccess(res.user);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Login failed" });
    } finally {
      setBusy(false);
    }
  };

  const am = lang === "am";
  const features = [
    {
      icon: <ShoppingCart size={18} />,
      title: am ? "ፈጣን ሽያጭ" : "Fast checkout",
      text: am ? "በጥሬ ገንዘብ፣ በቴሌብር ወይም በባንክ ይሽጡ።" : "Take cash, Telebirr or bank transfer.",
    },
    {
      icon: <Package size={18} />,
      title: am ? "የክምችት ቁጥጥር" : "Stock under control",
      text: am ? "ክምችት ሲቀንስ ወዲያውኑ ይወቁ።" : "See what is running low at a glance.",
    },
    {
      icon: <TrendingUp size={18} />,
      title: am ? "ግልጽ ትርፍ እና ኪሳራ" : "Clear profit and loss",
      text: am ? "ሽያጭ፣ ወጪ እና ትርፍ በአንድ ቦታ።" : "Sales, expenses and profit in one place.",
    },
    {
      icon: <BrainCircuit size={18} />,
      title: am ? "የAI ትንበያ" : "AI reorder forecast",
      text: am ? "በሚቀጥለው ሳምንት ምን መግዛት እንዳለብዎ ይወቁ።" : "Know what to buy for next week.",
    },
  ];
  const demoAccounts = [
    { username: "owner", password: "owner123", label: am ? "ባለቤት" : "Owner" },
    { username: "manager", password: "manager123", label: am ? "ክምችት" : "Inventory" },
    { username: "cashier", password: "cashier123", label: am ? "ገንዘብ ተቀባይ" : "Cashier" },
  ];

  return (
    <div className="login-page">
      <section className="login-brand">
        <div className="login-logo">
          <span>
            <Store size={20} />
          </span>
          SmartBiz
        </div>

        <div className="login-pitch">
          <h2>{am ? "ንግድዎን በብልጠት ያስተዳድሩ።" : "Run your shop with confidence."}</h2>
          <p>{am ? "ብልጥ የንግድ አስተዳደር ስርዓት" : "Sales, stock and money, together in one simple system."}</p>
        </div>

        <ul className="login-features">
          {features.map((f) => (
            <li key={f.title}>
              <span>{f.icon}</span>
              <div>
                <strong>{f.title}</strong>
                <p>{f.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <main className="login-main">
        <button type="button" className="icon-btn login-lang" onClick={() => setLang(am ? "en" : "am")}>
          <Languages size={14} /> {am ? "English" : "አማርኛ"}
        </button>

        <div className="login-box">
          <h1>{am ? "እንኳን ደህና መጡ" : "Welcome back"}</h1>
          <p className="login-sub">{t.loginSubtitle}</p>

          <form noValidate onSubmit={submit} className="stack">
            <FormField label={t.username} error={errors.username}>
              <div className={`icon-input-wrap ${errors.username ? "has-error" : ""}`}>
                <UserIcon size={17} />
                <input
                  aria-label={t.username}
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            </FormField>

            <FormField label={t.password} error={errors.password}>
              <div className={`icon-input-wrap ${errors.password ? "has-error" : ""}`}>
                <Lock size={17} />
                <input
                  aria-label={t.password}
                  autoComplete="current-password"
                  type={showPass ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="login-eye"
                  aria-label={showPass ? "Hide password" : "Show password"}
                  onClick={() => setShowPass((p) => !p)}
                >
                  {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </FormField>

            <div className="line">
              <CustomCheckbox checked={rememberMe} onChange={setRememberMe} label={am ? "አስታውሰኝ" : "Remember me"} />
              <button type="button" className="link-btn" onClick={() => setShowForgot(true)}>
                {t.forgotPassword}
              </button>
            </div>

            {errors.form && (
              <div className="login-alert" role="alert">
                <AlertCircle size={16} /> {errors.form}
              </div>
            )}

            <button className="btn btn-primary login-submit" type="submit" disabled={busy}>
              {busy ? "..." : t.signIn} {!busy && <ArrowRight size={17} />}
            </button>
          </form>

          <div className="login-divider">{am ? "የሙከራ መለያዎች" : "Try a demo account"}</div>
          <div className="login-demo">
            {demoAccounts.map((d) => (
              <button
                key={d.username}
                type="button"
                className={`btn btn-secondary btn-sm ${username === d.username ? "is-picked" : ""}`}
                onClick={() => {
                  setUsername(d.username);
                  setPassword(d.password);
                  setErrors({});
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </main>
      {showForgot && <ForgotPasswordModal lang={lang} onClose={() => setShowForgot(false)} />}
    </div>
  );
}
