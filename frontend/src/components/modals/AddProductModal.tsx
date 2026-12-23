import React, { useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import { FormField, ImageUploader } from "../CustomUI";
import { Modal } from "../Modal";

export function AddProductModal({
  lang,
  onClose,
  onCreated,
}: {
  lang: Lang;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const t = translations[lang];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    sku: "",
    name_en: "",
    name_am: "",
    category: "Groceries",
    unit: "pcs",
    cost_price: "",
    selling_price: "",
    stock_qty: "0",
    min_stock_threshold: "10",
    image_url: "",
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.sku.trim()) errs.sku = t.errRequired;
    if (!form.name_en.trim()) errs.name_en = t.errRequired;
    if (!form.name_am.trim()) errs.name_am = t.errRequired;
    if (!(Number(form.cost_price) > 0)) errs.cost_price = t.errPositive;
    if (!(Number(form.selling_price) > 0)) errs.selling_price = t.errPositive;
    if (Number(form.stock_qty) < 0) errs.stock_qty = t.errNonNeg;
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    await api.createProduct({
      sku: form.sku.trim(),
      name_en: form.name_en.trim(),
      name_am: form.name_am.trim(),
      category: form.category,
      unit: form.unit,
      cost_price: Number(form.cost_price),
      selling_price: Number(form.selling_price),
      stock_qty: Number(form.stock_qty),
      min_stock_threshold: Number(form.min_stock_threshold) || 10,
      image_url: form.image_url.trim() || "/products/default.svg",
    });
    await onCreated();
    onClose();
  };

  return (
    <Modal title={t.addProduct} onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.75rem" }}>
        <FormField label="SKU" error={errors.sku}>
          <input className={`input ${errors.sku ? "has-error" : ""}`} placeholder="SKU-017" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
        </FormField>
        <FormField label="Name (English)" error={errors.name_en}>
          <input className={`input ${errors.name_en ? "has-error" : ""}`} value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} />
        </FormField>
        <FormField label="Name (አማርኛ)" error={errors.name_am}>
          <input className={`input ${errors.name_am ? "has-error" : ""}`} value={form.name_am} onChange={(e) => setForm({ ...form, name_am: e.target.value })} />
        </FormField>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
          <FormField label="Cost Price (ETB)" error={errors.cost_price}>
            <input type="number" step="0.01" className={`input ${errors.cost_price ? "has-error" : ""}`} value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
          </FormField>
          <FormField label="Selling Price (ETB)" error={errors.selling_price}>
            <input type="number" step="0.01" className={`input ${errors.selling_price ? "has-error" : ""}`} value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} />
          </FormField>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
          <FormField label="Initial Stock" error={errors.stock_qty}>
            <input type="number" className={`input ${errors.stock_qty ? "has-error" : ""}`} value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} />
          </FormField>
          <FormField label="Min Stock Alert">
            <input type="number" className="input" value={form.min_stock_threshold} onChange={(e) => setForm({ ...form, min_stock_threshold: e.target.value })} />
          </FormField>
        </div>
        <ImageUploader
          label="Product Image"
          value={form.image_url}
          onUpload={async (file) => {
            const url = await api.uploadProductImage(file);
            setForm((prev) => ({ ...prev, image_url: url }));
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.35rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Create Product</button>
        </div>
      </form>
    </Modal>
  );
}
