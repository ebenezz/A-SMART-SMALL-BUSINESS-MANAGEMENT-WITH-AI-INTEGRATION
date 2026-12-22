import React, { useState } from "react";
import { api } from "../../api";
import type { Lang } from "../../i18n";
import { translations } from "../../i18n";
import { FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function StockInModal({
  product,
  lang,
  defaultQty = 10,
  onClose,
  onSaved,
}: {
  product: { id: number; name_en: string; name_am: string };
  lang: Lang;
  defaultQty?: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = translations[lang];
  const [qty, setQty] = useState(String(defaultQty));
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(qty);
    if (!Number.isFinite(num) || num <= 0) {
      setErr(t.errPositive);
      return;
    }
    setErr("");
    await api.stockIn({ product_id: product.id, quantity: num, notes: notes || "Restock" });
    await onSaved();
    onClose();
  };

  return (
    <Modal title={`Stock In: ${lang === "am" ? product.name_am : product.name_en}`} onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.85rem" }}>
        <FormField label="Quantity to Add" error={err}>
          <input type="number" className={`input ${err ? "has-error" : ""}`} value={qty} onChange={(e) => setQty(e.target.value)} />
        </FormField>
        <FormField label="Notes">
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Supplier invoice / batch note" />
        </FormField>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Stock In</button>
        </div>
      </form>
    </Modal>
  );
}
