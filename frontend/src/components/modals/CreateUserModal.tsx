import React, { useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import { CustomSelect, FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function CreateUserModal({
  lang,
  onClose,
  onCreated,
}: {
  lang: Lang;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const t = translations[lang];
  const [form, setForm] = useState({ username: "", full_name: "", role: "cashier", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (form.username.trim().length < 3) errs.username = t.errRequired;
    if (form.full_name.trim().length < 2) errs.full_name = t.errRequired;
    if (form.password.length < 4) errs.password = t.errRequired;
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    try {
      await api.createUser({
        username: form.username.trim(),
        full_name: form.full_name.trim(),
        role: form.role,
        password: form.password,
      });
      await onCreated();
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Failed to create user" });
    }
  };

  return (
    <Modal title="Add Staff Account" onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.8rem" }}>
        <FormField label={t.username} error={errors.username}>
          <input className={`input ${errors.username ? "has-error" : ""}`} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        </FormField>
        <FormField label="Full Name" error={errors.full_name}>
          <input className={`input ${errors.full_name ? "has-error" : ""}`} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
        </FormField>
        <CustomSelect
          label="Role"
          value={form.role}
          onChange={(v) => setForm({ ...form, role: v })}
          options={[
            { value: "cashier", label: "Cashier" },
            { value: "inventory_manager", label: "Inventory Manager" },
            { value: "owner", label: "Owner" },
          ]}
        />
        <FormField label={t.password} error={errors.password}>
          <input type="password" className={`input ${errors.password ? "has-error" : ""}`} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </FormField>
        {errors.form && <div className="field-error">{errors.form}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Create Account</button>
        </div>
      </form>
    </Modal>
  );
}
