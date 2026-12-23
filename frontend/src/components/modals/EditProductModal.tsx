import React, { useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import type { Product } from "../../types";
import { FormField, ImageUploader } from "../CustomUI";
import { Modal } from "../Modal";

export function EditProductModal({
  product,
  lang,
  onClose,
  onSaved,
}: {
  product: Product;
  lang: Lang;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = translations[lang];
  const [form, setForm] = useState({
    name_en: product.name_en,
    name_am: product.name_am,
    cost_price: String(product.cost_price ?? 0),
    selling_price: String(product.selling_price),
    min_stock_threshold: String(product.min_stock_threshold),
    image_url: product.image_url || "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name_en.trim()) errs.name_en = t.errRequired;
    if (!form.name_am.trim()) errs.name_am = t.errRequired;
    if (!(Number(form.cost_price) > 0)) errs.cost_price = t.errPositive;
    if (!(Number(form.selling_price) > 0)) errs.selling_price = t.errPositive;
    if (Number(form.min_stock_threshold) < 0) errs.min_stock_threshold = t.errNonNeg;
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    await api.updateProduct(product.id, {
      name_en: form.name_en.trim(),
      name_am: form.name_am.trim(),
      cost_price: Number(form.cost_price),
      selling_price: Number(form.selling_price),
      min_stock_threshold: Number(form.min_stock_threshold),
      image_url: form.image_url.trim() || "/products/default.svg",
    });
    await onSaved();
    onClose();
  };

  return (
    <Modal title={`${t.editProduct}: ${product.sku}`} onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.75rem" }}>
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
        <FormField label="Min Stock Alert" error={errors.min_stock_threshold}>
          <input type="number" className={`input ${errors.min_stock_threshold ? "has-error" : ""}`} value={form.min_stock_threshold} onChange={(e) => setForm({ ...form, min_stock_threshold: e.target.value })} />
        </FormField>
        <ImageUploader
          label="Product Image"
          value={form.image_url}
          onUpload={async (file) => {
            const url = await api.uploadProductImage(file);
            setForm((prev) => ({ ...prev, image_url: url }));
          }}
        />
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Changes</button>
        </div>
      </form>
    </Modal>
  );
}
