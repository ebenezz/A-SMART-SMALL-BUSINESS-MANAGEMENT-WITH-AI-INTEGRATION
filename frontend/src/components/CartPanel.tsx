import { useState } from "react";
import { Minus, PauseCircle, Plus, Receipt, Trash2 } from "lucide-react";
import { api } from "../api";
import { translations, type Lang } from "../i18n";
import type { Product, Sale } from "../types";

export interface CartItem {
  product: Product;
  quantity: number;
}

type PaymentMethod = "cash" | "telebirr" | "bank_transfer";

/** The order being rung up: always visible beside the product grid. */
export function CartPanel({
  lang,
  items,
  heldCount,
  paying,
  onPayingChange,
  onUpdateQty,
  onHold,
  onShowHeld,
  onCompleted,
}: {
  lang: Lang;
  items: CartItem[];
  heldCount: number;
  paying: boolean;
  onPayingChange: (paying: boolean) => void;
  onUpdateQty: (productId: number, qty: number) => void;
  onHold: (note: string) => void;
  onShowHeld: () => void;
  onCompleted: (sale: Sale) => Promise<void>;
}) {
  const t = translations[lang];
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [discount, setDiscount] = useState("");
  const [holdNote, setHoldNote] = useState("");
  const [err, setErr] = useState("");

  const subtotal = items.reduce((sum, c) => sum + c.product.selling_price * c.quantity, 0);
  const discNum = Number(discount) || 0;
  const total = Math.max(0, subtotal - discNum);
  const count = items.reduce((sum, c) => sum + c.quantity, 0);
  const empty = items.length === 0;

  const methods: { value: PaymentMethod; label: string }[] = [
    { value: "cash", label: t.payCash },
    { value: "telebirr", label: t.payTelebirr },
    { value: "bank_transfer", label: t.payBank },
  ];

  // Deliberately not a <form>: pressing Enter in a field must never take a payment.
  const pay = async () => {
    if (discNum < 0) return setErr(t.errNonNeg);
    if (discNum > subtotal) return setErr(t.errDiscount);
    setErr("");
    onPayingChange(true);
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
      onPayingChange(false);
    }
  };

  return (
    <aside className="cart-panel" id="pos-cart">
      <div className="cart-head">
        <h4>{t.cart} ({count})</h4>
        <button type="button" className="btn btn-secondary" disabled={paying} onClick={onShowHeld}>
          <PauseCircle size={15} /> {t.heldCarts} ({heldCount})
        </button>
      </div>

      <div className="cart-lines">
        {empty && <p className="muted-sub">{t.cartEmpty}</p>}
        {items.map(({ product, quantity }) => (
          <div className="cart-line" key={product.id}>
            <div className="cart-line-row">
              <strong>{lang === "am" ? product.name_am : product.name_en}</strong>
              <strong>{(product.selling_price * quantity).toFixed(2)}</strong>
            </div>
            <div className="cart-line-row">
              <span className="muted-sub">{product.selling_price.toFixed(2)} ETB</span>
              <div className="qty-stepper">
                <button type="button" aria-label="Decrease quantity" disabled={paying} onClick={() => onUpdateQty(product.id, quantity - 1)}>
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  aria-label="Quantity"
                  value={quantity}
                  disabled={paying}
                  onChange={(e) => {
                    const next = Math.floor(Number(e.target.value));
                    if (next >= 1) onUpdateQty(product.id, next);
                  }}
                />
                <button type="button" aria-label="Increase quantity" disabled={paying || quantity >= product.stock_qty} onClick={() => onUpdateQty(product.id, quantity + 1)}>
                  <Plus size={14} />
                </button>
                <button type="button" aria-label="Remove item" disabled={paying} onClick={() => onUpdateQty(product.id, 0)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="cart-footer">
        <div className="pay-methods" role="group" aria-label={t.paymentMethod}>
          {methods.map((m) => (
            <button
              key={m.value}
              type="button"
              className={paymentMethod === m.value ? "active" : ""}
              aria-pressed={paymentMethod === m.value}
              onClick={() => setPaymentMethod(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>

        <label className="cart-line-row">
          <span className="muted-sub">{t.discount}</span>
          <input
            className={`input cart-discount ${err ? "has-error" : ""}`}
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
        </label>
        {err && <div className="field-error">{err}</div>}

        <div className="cart-line-row">
          <span className="muted-sub">{t.subtotal}</span>
          <span>{subtotal.toFixed(2)} ETB</span>
        </div>
        <div className="cart-line-row cart-total">
          <span>{t.total}</span>
          <span>{total.toFixed(2)} ETB</span>
        </div>

        <button type="button" className="btn btn-primary cart-pay" disabled={empty || paying} onClick={pay}>
          <Receipt size={16} /> {paying ? "..." : t.confirmPay}
        </button>

        {!empty && (
          <div className="cart-line-row">
            <input
              className="input"
              placeholder={t.holdNotePlaceholder}
              value={holdNote}
              onChange={(e) => setHoldNote(e.target.value)}
            />
            <button type="button" className="btn btn-secondary" disabled={paying} onClick={() => onHold(holdNote.trim())}>
              {t.holdCart}
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
