import React, { useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import { FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function AddSupplierModal({
  lang,
  onClose,
  onCreated,
}: {
  lang: Lang;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const t = translations[lang];
  const [form, setForm] = useState({ name: "", phone: "", email: "", address: "" });
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setErr(t.errRequired);
      return;
    }
    setErr("");
    await api.createSupplier({
      name: form.name.trim(),
      phone: form.phone.trim() || undefined,
      email: form.email.trim() || undefined,
      address: form.address.trim() || undefined,
    });
    await onCreated();
    onClose();
  };

  return (
    <Modal title={t.addSupplier} onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.75rem" }}>
        <FormField label="Supplier Name" error={err}>
          <input className={`input ${err ? "has-error" : ""}`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </FormField>
        <FormField label="Phone">
          <input className="input" placeholder="+2519..." value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </FormField>
        <FormField label="Email">
          <input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </FormField>
        <FormField label="Address">
          <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </FormField>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">{t.addSupplier}</button>
        </div>
      </form>
    </Modal>
  );
}
