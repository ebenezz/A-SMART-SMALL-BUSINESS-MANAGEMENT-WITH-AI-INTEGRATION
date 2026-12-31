import React, { useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import { FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function ForgotPasswordModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = translations[lang];
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [username, setUsername] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [err, setErr] = useState("");

  const requestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setErr(t.errRequired);
      return;
    }
    setErr("");
    try {
      const res = await api.forgotPassword(username.trim());
      setDemoCode(res.demo_code || "");
      setSentTo(res.sent_to || "");
      setStep("reset");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to generate code");
    }
  };

  const confirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || newPassword.length < 4) {
      setErr("Enter the 6-digit code and a new password (min 4 chars).");
      return;
    }
    setErr("");
    try {
      await api.resetPassword(username.trim(), code.trim(), newPassword);
      setStep("done");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Reset failed");
    }
  };

  return (
    <Modal title={t.forgotPassword} onClose={onClose}>
      {step === "request" && (
        <form noValidate onSubmit={requestCode} style={{ display: "grid", gap: "0.85rem" }}>
          <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--ink-muted)" }}>
            Enter your username or email to receive a 6-digit recovery code.
          </p>
          <FormField label={t.username} error={err}>
            <input className={`input ${err ? "has-error" : ""}`} value={username} onChange={(e) => setUsername(e.target.value)} />
          </FormField>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{t.sendRecoveryCode}</button>
          </div>
        </form>
      )}

      {step === "reset" && (
        <form noValidate onSubmit={confirmReset} style={{ display: "grid", gap: "0.85rem" }}>
          {sentTo ? (
            <div style={{ background: "var(--accent-soft)", padding: "0.65rem 0.85rem", borderRadius: "10px", fontSize: "0.82rem" }}>
              Recovery code sent to <strong>{sentTo}</strong> (expires in 15 min).
            </div>
          ) : demoCode ? (
            <div style={{ background: "var(--accent-soft)", padding: "0.65rem 0.85rem", borderRadius: "10px", fontSize: "0.82rem" }}>
              Local Demo Recovery Code: <strong>{demoCode}</strong> (expires in 15 min)
            </div>
          ) : null}
          <FormField label="6-Digit Recovery Code">
            <input className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
          </FormField>
          <FormField label={t.newPassword} error={err}>
            <input type="password" className={`input ${err ? "has-error" : ""}`} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </FormField>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{t.resetPasswordBtn}</button>
          </div>
        </form>
      )}

      {step === "done" && (
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <span className="badge badge-accent">Password reset successfully. You can now sign in.</span>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-primary" onClick={onClose}>Back to Sign In</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
