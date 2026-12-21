import React, { useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import { CustomDatePicker, CustomSelect, FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function AddExpenseModal({
  lang,
  onClose,
  onSaved,
}: {
  lang: Lang;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = translations[lang];
  const [form, setForm] = useState({
    category: "utilities",
    description: "",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.description.trim()) errs.description = t.errRequired;
    if (!(Number(form.amount) > 0)) errs.amount = t.errPositive;
    if (!form.expense_date) errs.expense_date = t.errRequired;
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    await api.createExpense({
      category: form.category,
      description: form.description.trim(),
      amount: Number(form.amount),
    });
    await onSaved();
    onClose();
  };

  return (
    <Modal title={t.logExpense} onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.85rem" }}>
        <CustomSelect
          label="Category"
          value={form.category}
          onChange={(v) => setForm({ ...form, category: v })}
          options={[
            { value: "rent", label: "Rent" },
            { value: "utilities", label: "Utilities" },
            { value: "salary", label: "Salary" },
            { value: "transport", label: "Transport" },
            { value: "other", label: "Other" },
          ]}
        />
        <CustomDatePicker
          label={t.expenseDate}
          value={form.expense_date}
          onChange={(v) => setForm({ ...form, expense_date: v })}
          error={errors.expense_date}
        />
        <FormField label="Description" error={errors.description}>
          <input className={`input ${errors.description ? "has-error" : ""}`} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </FormField>
        <FormField label="Amount (ETB)" error={errors.amount}>
          <input className={`input ${errors.amount ? "has-error" : ""}`} type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </FormField>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">{t.addExpense}</button>
        </div>
      </form>
    </Modal>
  );
}
