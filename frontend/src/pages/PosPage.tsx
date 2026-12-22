import { useState } from "react";
import { Clock, Search, ShoppingCart } from "lucide-react";
import { CheckoutModal } from "../components/modals/CheckoutModal";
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
  const [showCheckout, setShowCheckout] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [showShift, setShowShift] = useState(false);
  const [category, setCategory] = useState("All");

  const categories = ["All", ...Array.from(new Set(products.map((p) => p.category)))];
  const visibleProducts = category === "All" ? products : products.filter((p) => p.category === category);

  const selectProduct = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) return prev;
        return prev.map((c) => (c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { product, quantity: 1 }];
    });
    setShowCheckout(true);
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

  const totalItems = cart.reduce((sum, c) => sum + c.quantity, 0);
  const subtotal = cart.reduce((sum, c) => sum + c.product.selling_price * c.quantity, 0);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div style={{ display: "flex", gap: "0.65rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.75rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flex: 1, minWidth: 220 }}>
            <Search size={17} color="var(--ink-muted)" />
            <input
              className="input"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => setShowShift(true)}>
            <Clock size={15} /> {t.myShift}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={cart.length === 0}
            onClick={() => setShowCheckout(true)}
          >
            <ShoppingCart size={15} /> Cart ({totalItems}) • {subtotal.toFixed(2)} ETB
          </button>
        </div>

        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.85rem" }}>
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
                onClick={() => selectProduct(p)}
              >
                <img
                  src={p.image_url || "/products/default.svg"}
                  alt={p.name_en}
                  style={{
                    width: "100%",
                    height: "112px",
                    objectFit: "contain",
                    borderRadius: "8px",
                    background: "var(--canvas)",
                  }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{lang === "am" ? p.name_am : p.name_en}</div>
                  <div style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>{lang === "am" ? p.name_en : p.name_am}</div>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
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

      {showCheckout && (
        <CheckoutModal
          lang={lang}
          items={cart}
          onUpdateQty={updateCartQty}
          onClose={() => setShowCheckout(false)}
          onCompleted={async (sale) => {
            setShowCheckout(false);
            setCart([]);
            setReceipt(sale);
            await onSaleComplete();
          }}
        />
      )}
      {receipt && <ReceiptModal sale={receipt} onClose={() => setReceipt(null)} />}
      {showShift && <ShiftSummaryModal lang={lang} onClose={() => setShowShift(false)} />}
    </>
  );
}
