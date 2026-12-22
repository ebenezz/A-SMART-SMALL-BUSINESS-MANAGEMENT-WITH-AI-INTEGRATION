import { useState } from "react";
import { Clock, Receipt, Search, ShoppingCart, Trash2 } from "lucide-react";
import { api } from "../api";
import { CustomSelect, FormField } from "../components/CustomUI";
import { ReceiptModal } from "../components/modals/ReceiptModal";
import { ShiftSummaryModal } from "../components/modals/ShiftSummaryModal";
import { translations, type Lang } from "../i18n";
import type { Product, Sale } from "../types";

interface CartItem {
  product: Product;
  quantity: number;
}

export function PosPage({
  lang,
  products,
  search,
  onSearchChange,
  onSaleComplete,
}: {
  lang: Lang;
  products: Product[];
  search: string;
  onSearchChange: (s: string) => void;
  onSaleComplete: () => Promise<void>;
}) {
  const t = translations[lang];
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "telebirr" | "bank_transfer">("cash");
  const [discount, setDiscount] = useState("0");
  const [posError, setPosError] = useState("");
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [showShift, setShowShift] = useState(false);
  const [category, setCategory] = useState("All");

  const categories = ["All", ...Array.from(new Set(products.map((p) => p.category)))];
  const visibleProducts = category === "All" ? products : products.filter((p) => p.category === category);

  const addToCart = (product: Product) => {
    setPosError("");
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) {
          setPosError(`Max stock reached: ${product.name_en}`);
          return prev;
        }
        return prev.map((c) => (c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((c) => (c.product.id === productId ? { ...c, quantity: Math.min(qty, c.product.stock_qty) } : c))
    );
  };

  const subtotal = cart.reduce((sum, c) => sum + c.product.selling_price * c.quantity, 0);
  const discNum = Number(discount) || 0;
  const total = Math.max(0, subtotal - discNum);

  const checkout = async () => {
    setPosError("");
    if (cart.length === 0) return;
    if (discNum < 0) {
      setPosError(t.errNonNeg);
      return;
    }
    if (discNum > subtotal) {
      setPosError(t.errDiscount);
      return;
    }
    try {
      const sale = await api.createSale({
        items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
        payment_method: paymentMethod,
        discount: discNum,
      });
      setCart([]);
      setDiscount("0");
      setReceipt(sale);
      await onSaleComplete();
    } catch (err) {
      setPosError(err instanceof Error ? err.message : "Checkout failed");
    }
  };

  return (
    <>
      <div className="pos-grid">
        <div className="card pos-pane">
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", marginBottom: "0.65rem" }}>
            <Search size={17} color="var(--ink-muted)" />
            <input
              className="input"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            <button type="button" className="btn btn-secondary" style={{ whiteSpace: "nowrap" }} onClick={() => setShowShift(true)}>
              <Clock size={15} /> {t.myShift}
            </button>
          </div>
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.65rem" }}>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`subtab-btn ${category === cat ? "active" : ""}`}
                style={{ border: "1px solid var(--ink-subtle)" }}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="pos-scroll">
            <div className="product-grid">
              {visibleProducts.map((p) => (
                <button
                  key={p.id}
                  className="product-tile"
                  disabled={p.stock_qty <= 0}
                  onClick={() => addToCart(p)}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{lang === "am" ? p.name_am : p.name_en}</div>
                    <div style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>{lang === "am" ? p.name_en : p.name_am}</div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong style={{ color: "var(--accent)", fontSize: "0.92rem" }}>{p.selling_price.toFixed(2)} ETB</strong>
                    <span className={`badge ${p.is_low_stock ? "badge-ink" : "badge-accent"}`}>
                      {p.stock_qty} {p.unit}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="card pos-pane">
          <h3 style={{ margin: "0 0 0.85rem", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "1.02rem" }}>
            <ShoppingCart size={18} color="var(--accent)" /> {t.currentSale}
          </h3>
          <div className="pos-scroll">
            {cart.length === 0 ? (
              <p style={{ color: "var(--ink-muted)", fontSize: "0.88rem" }}>{t.selectProducts}</p>
            ) : (
              <div style={{ display: "grid", gap: "0.6rem" }}>
                {cart.map((c) => (
                  <div key={c.product.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--ink-subtle)", paddingBottom: "0.5rem" }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "0.86rem" }}>{lang === "am" ? c.product.name_am : c.product.name_en}</div>
                      <div style={{ fontSize: "0.76rem", color: "var(--ink-muted)" }}>{c.product.selling_price.toFixed(2)} ETB × {c.quantity}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                      <input
                        type="number"
                        className="input"
                        value={c.quantity}
                        onChange={(e) => updateCartQty(c.product.id, Number(e.target.value))}
                        style={{ width: 64, padding: "0.35rem 0.5rem" }}
                      />
                      <button className="btn btn-secondary" onClick={() => updateCartQty(c.product.id, 0)} style={{ padding: "0.4rem 0.55rem" }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ marginTop: "1rem", display: "grid", gap: "0.8rem", borderTop: "1px solid var(--ink-subtle)", paddingTop: "0.85rem" }}>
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
            <FormField label={t.discount}>
              <input className="input" type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </FormField>
            <div style={{ fontSize: "0.92rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", color: "var(--ink-muted)" }}>
                <span>{t.subtotal}</span>
                <span>{subtotal.toFixed(2)} ETB</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "1.12rem", marginTop: "0.35rem" }}>
                <span>{t.total}</span>
                <span style={{ color: "var(--accent)" }}>{total.toFixed(2)} ETB</span>
              </div>
            </div>
            {posError && <div className="field-error">{posError}</div>}
            <button className="btn btn-primary" disabled={cart.length === 0} onClick={checkout} style={{ padding: "0.7rem" }}>
              <Receipt size={16} /> {t.completeSale}
            </button>
          </div>
        </div>
      </div>

      {receipt && <ReceiptModal sale={receipt} onClose={() => setReceipt(null)} />}
      {showShift && <ShiftSummaryModal lang={lang} onClose={() => setShowShift(false)} />}
    </>
  );
}
