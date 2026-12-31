import { useEffect, useState } from "react";
import { AlertTriangle, Clock, PauseCircle, Search, ShoppingBag, ShoppingCart } from "lucide-react";
import { CheckoutModal } from "../components/modals/CheckoutModal";
import { CreateReportModal } from "../components/modals/CreateReportModal";
import { HeldCartsModal, type HeldCart } from "../components/modals/HeldCartsModal";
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
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>(() => {
    try {
      const raw = localStorage.getItem("sbms_held_carts");
      return raw ? (JSON.parse(raw) as HeldCart[]) : [];
    } catch {
      return [];
    }
  });
  const [showCheckout, setShowCheckout] = useState(false);
  const [showHeldCarts, setShowHeldCarts] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [showShift, setShowShift] = useState(false);
  const [showLowStockReport, setShowLowStockReport] = useState(false);
  const [category, setCategory] = useState("All");

  useEffect(() => {
    try {
      localStorage.setItem("sbms_held_carts", JSON.stringify(heldCarts));
    } catch {
      // ignore storage quota errors
    }
  }, [heldCarts]);

  const holdCurrentCart = (note = "") => {
    if (cart.length === 0) return;
    const entry: HeldCart = {
      id: `${Date.now()}`,
      note,
      heldAt: new Date().toISOString(),
      items: cart,
    };
    setHeldCarts((prev) => [entry, ...prev]);
    setCart([]);
    setShowCheckout(false);
  };

  const resumeHeldCart = (id: string) => {
    const target = heldCarts.find((h) => h.id === id);
    if (!target) return;
    if (cart.length > 0) {
      const autoHeld: HeldCart = {
        id: `${Date.now()}`,
        note: "Auto-parked",
        heldAt: new Date().toISOString(),
        items: cart,
      };
      setHeldCarts((prev) => [autoHeld, ...prev.filter((h) => h.id !== id)]);
    } else {
      setHeldCarts((prev) => prev.filter((h) => h.id !== id));
    }
    const clamped = target.items
      .map((it) => {
        const latest = products.find((p) => p.id === it.product.id) ?? it.product;
        const qty = Math.min(it.quantity, latest.stock_qty);
        return qty > 0 ? { product: latest, quantity: qty } : null;
      })
      .filter((x): x is CartItem => x !== null);
    setCart(clamped);
    setShowHeldCarts(false);
  };

  const categories = ["All", ...Array.from(new Set(products.map((p) => p.category)))];
  const visibleProducts = category === "All" ? products : products.filter((p) => p.category === category);

  const addToCart = (product: Product) => {
    if (product.stock_qty <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) return prev;
        return prev.map((c) => (c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const openQuickCheckout = (product: Product) => {
    if (product.stock_qty <= 0) return;
    addToCart(product);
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
      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", flex: 1, minHeight: 0 }}>
        <div style={{ display: "flex", gap: "0.65rem", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flex: 1, minWidth: 220 }}>
            <Search size={17} color="var(--ink-muted)" />
            <input
              className="input"
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => setShowLowStockReport(true)}>
            <AlertTriangle size={15} /> {t.reportLowStock}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setShowShift(true)}>
            <Clock size={15} /> {t.myShift}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowHeldCarts(true)}
          >
            <PauseCircle size={15} /> {t.heldCarts} ({heldCarts.length})
          </button>
          {cart.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => holdCurrentCart()}>
              {t.holdCart}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={cart.length === 0}
            onClick={() => setShowCheckout(true)}
          >
            <ShoppingCart size={15} /> {t.cart} ({totalItems}) • {subtotal.toFixed(2)} ETB
          </button>
        </div>

        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`subtab-btn ${category === cat ? "active" : ""}`}
              style={{ border: "1px solid var(--ink-subtle)" }}
              onClick={() => setCategory(cat)}
            >
              {cat === "All" ? t.all : cat}
            </button>
          ))}
        </div>

        <div className="pos-scroll">
          <div className="product-grid">
            {visibleProducts.map((p) => {
              const inCartQty = cart.find((c) => c.product.id === p.id)?.quantity ?? 0;
              return (
                <div
                  key={p.id}
                  className={`pos-card ${p.stock_qty <= 0 ? "is-disabled" : ""}`}
                  onClick={() => openQuickCheckout(p)}
                >
                  <div className="pos-card-media">
                    <img src={p.image_url || "/products/default.svg"} alt={p.name_en} />
                    <span className={`pos-stock-pill ${p.is_low_stock ? "is-low" : ""}`}>
                      {p.stock_qty} {p.unit}
                    </span>
                    <button
                      type="button"
                      className="pos-bucket-btn"
                      disabled={p.stock_qty <= 0}
                      title="Add to Cart"
                      onClick={(e) => {
                        e.stopPropagation();
                        addToCart(p);
                      }}
                    >
                      <ShoppingBag size={15} />
                      {inCartQty > 0 && <span className="pos-bucket-count">{inCartQty}</span>}
                    </button>
                  </div>

                  <div style={{ padding: "0 0.2rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.73rem", color: "var(--ink-muted)" }}>
                      <span>{p.category}</span>
                      <span>{p.sku}</span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: "0.92rem", marginTop: "0.15rem", color: "var(--ink)" }}>
                      {lang === "am" ? p.name_am : p.name_en}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: "0.9rem", marginTop: "0.18rem", color: "var(--rose)" }}>
                      {p.selling_price.toFixed(2)} ETB
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {showCheckout && (
        <CheckoutModal
          lang={lang}
          items={cart}
          onUpdateQty={updateCartQty}
          onHoldCart={holdCurrentCart}
          onClose={() => setShowCheckout(false)}
          onCompleted={async (sale) => {
            setShowCheckout(false);
            setCart([]);
            setReceipt(sale);
            await onSaleComplete();
          }}
        />
      )}
      {showHeldCarts && (
        <HeldCartsModal
          lang={lang}
          heldCarts={heldCarts}
          onResume={resumeHeldCart}
          onDiscard={(id) => setHeldCarts((prev) => prev.filter((h) => h.id !== id))}
          onClose={() => setShowHeldCarts(false)}
        />
      )}
      {receipt && <ReceiptModal sale={receipt} onClose={() => setReceipt(null)} />}
      {showShift && <ShiftSummaryModal lang={lang} onClose={() => setShowShift(false)} />}
      {showLowStockReport && (
        <CreateReportModal
          lang={lang}
          products={products}
          initialType="low_stock"
          initialTarget="inventory_manager"
          onClose={() => setShowLowStockReport(false)}
          onCreated={onSaleComplete}
        />
      )}
    </>
  );
}
