import React, { useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import type { User } from "../../types";
import { FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function ProfileModal({
  user,
  lang,
  onClose,
  onUserUpdated,
}: {
  user: User;
  lang: Lang;
  onClose: () => void;
  onUserUpdated: (u: User) => void;
}) {
  const t = translations[lang];
  const [subTab, setSubTab] = useState<"profile" | "password">("profile");
  const [fullName, setFullName] = useState(user.full_name);
  const [email, setEmail] = useState(user.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [successMsg, setSuccessMsg] = useState("");

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg("");
    if (fullName.trim().length < 2) {
      setErrors({ fullName: t.errRequired });
      return;
    }
    setErrors({});
    const updated = await api.updateProfile(fullName.trim(), email.trim() || null);
    onUserUpdated(updated);
    setSuccessMsg("Profile updated.");
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg("");
    const errs: Record<string, string> = {};
    if (!currentPassword) errs.currentPassword = t.errRequired;
    if (newPassword.length < 4) errs.newPassword = "Min 4 characters";
    if (newPassword !== confirmPassword) errs.confirmPassword = "Passwords do not match";
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMsg("Password changed successfully.");
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Failed to change password" });
    }
  };

  return (
    <Modal title={t.profileTitle} onClose={onClose}>
      <div style={{ display: "grid", gap: "1rem" }}>
        <div className="subtabs" style={{ alignSelf: "flex-start" }}>
          <button type="button" className={`subtab-btn ${subTab === "profile" ? "active" : ""}`} onClick={() => { setSubTab("profile"); setErrors({}); setSuccessMsg(""); }}>
            {t.profileTab}
          </button>
          <button type="button" className={`subtab-btn ${subTab === "password" ? "active" : ""}`} onClick={() => { setSubTab("password"); setErrors({}); setSuccessMsg(""); }}>
            {t.changePasswordTab}
          </button>
        </div>

        {subTab === "profile" ? (
          <form noValidate onSubmit={saveProfile} style={{ display: "grid", gap: "0.8rem" }}>
            <FormField label={t.username}>
              <input className="input" value={user.username} disabled />
            </FormField>
            <FormField label={t.fullName} error={errors.fullName}>
              <input className={`input ${errors.fullName ? "has-error" : ""}`} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </FormField>
            <FormField label={t.colEmail}>
              <input
                type="email"
                className="input"
                placeholder="name@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </FormField>
            <FormField label={t.colRole}>
              <input className="input" value={user.role.replace("_", " ")} disabled />
            </FormField>
            {successMsg && <span className="badge badge-accent">{successMsg}</span>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
              <button type="submit" className="btn btn-primary">{t.saveProfile}</button>
            </div>
          </form>
        ) : (
          <form noValidate onSubmit={savePassword} style={{ display: "grid", gap: "0.8rem" }}>
            <FormField label={t.currentPassword} error={errors.currentPassword}>
              <input type="password" className={`input ${errors.currentPassword ? "has-error" : ""}`} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </FormField>
            <FormField label={t.newPassword} error={errors.newPassword}>
              <input type="password" className={`input ${errors.newPassword ? "has-error" : ""}`} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </FormField>
            <FormField label={t.confirmPassword} error={errors.confirmPassword}>
              <input type="password" className={`input ${errors.confirmPassword ? "has-error" : ""}`} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
            </FormField>
            {errors.form && <div className="field-error">{errors.form}</div>}
            {successMsg && <span className="badge badge-accent">{successMsg}</span>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
              <button type="submit" className="btn btn-primary">{t.updatePassword}</button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
