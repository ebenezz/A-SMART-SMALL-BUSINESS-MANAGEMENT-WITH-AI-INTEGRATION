import React, { useState } from "react";
import { PauseCircle, Receipt, Trash2 } from "lucide-react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import type { Product, Sale } from "../../types";
import { CustomSelect, FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function CheckoutModal({
  lang,
  items,
  onUpdateQty,
  onHoldCart,
  onClose,
  onCompleted,
}: {
  lang: Lang;
  items: { product: Product; quantity: number }[];
  onUpdateQty: (productId: number, qty: number) => void;
  onHoldCart?: (note: string) => void;
  onClose: () => void;
  onCompleted: (sale: Sale) => Promise<void>;
}) {
  const t = translations[lang];
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "telebirr" | "bank_transfer">("cash");
  const [discount, setDiscount] = useState("0");
  const [holdNote, setHoldNote] = useState("");
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const subtotal = items.reduce((sum, c) => sum + c.product.selling_price * c.quantity, 0);
  const discNum = Number(discount) || 0;
  const total = Math.max(0, subtotal - discNum);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) return;
    if (discNum < 0) {
      setErr(t.errNonNeg);
      return;
    }
    if (discNum > subtotal) {
      setErr(t.errDiscount);
      return;
    }
    setErr("");
    setSubmitting(true);
    try {
      const sale = await api.createSale({
        items: items.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
        payment_method: paymentMethod,
        discount: discNum,
      });
      await onCompleted(sale);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Checkout failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title={t.proceedCheckout} onClose={onClose}>
      <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.85rem" }}>
        <div style={{ maxHeight: "190px", overflowY: "auto", display: "grid", gap: "0.5rem" }}>
          {items.map((c) => (
            <div
              key={c.product.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                borderBottom: "1px solid var(--ink-subtle)",
                paddingBottom: "0.45rem",
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.86rem" }}>
                  {lang === "am" ? c.product.name_am : c.product.name_en}
                </div>
                <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>
                  {c.product.selling_price.toFixed(2)} ETB × {c.quantity}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <input
                  type="number"
                  className="input"
                  value={c.quantity}
                  onChange={(e) => onUpdateQty(c.product.id, Number(e.target.value))}
                  style={{ width: 62, padding: "0.32rem 0.45rem" }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onUpdateQty(c.product.id, 0)}
                  style={{ padding: "0.38rem 0.5rem" }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <CustomSelect
          label={t.paymentMethod}
          value={paymentMethod}
          onChange={(v) => setPaymentMethod(v as "cash" | "telebirr" | "bank_transfer")}
          options={[
            { value: "cash", label: "Cash" },
            { value: "telebirr", label: "Telebirr" },
            { value: "bank_transfer", label: "Bank Transfer" },
          ]}
        />

        <FormField label={t.discount} error={err}>
          <input
            className={`input ${err ? "has-error" : ""}`}
            type="number"
            step="0.01"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
        </FormField>

        <div style={{ background: "var(--canvas)", padding: "0.75rem", borderRadius: "8px", fontSize: "0.86rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", color: "var(--ink-muted)" }}>
            <span>{t.subtotal}</span>
            <span>{subtotal.toFixed(2)} ETB</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "1.12rem", marginTop: "0.3rem" }}>
            <span>{t.total}</span>
            <span style={{ color: "var(--accent)" }}>{total.toFixed(2)} ETB</span>
          </div>
        </div>

        {onHoldCart && (
          <input
            className="input"
            placeholder={t.holdNotePlaceholder}
            value={holdNote}
            onChange={(e) => setHoldNote(e.target.value)}
          />
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", flexWrap: "wrap" }}>
          {onHoldCart && items.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onHoldCart(holdNote.trim())}
            >
              <PauseCircle size={15} /> {t.holdCart}
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Add More Items
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting || items.length === 0}>
            <Receipt size={15} /> {t.confirmPay}
          </button>
        </div>
      </form>
    </Modal>
  );
}
