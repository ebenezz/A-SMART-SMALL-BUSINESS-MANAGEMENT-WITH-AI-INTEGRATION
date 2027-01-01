import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Search, ShoppingCart } from "lucide-react";
import { CartPanel, type CartItem } from "../components/CartPanel";
import { CreateReportModal } from "../components/modals/CreateReportModal";
import { HeldCartsModal, type HeldCart } from "../components/modals/HeldCartsModal";
import { ReceiptModal } from "../components/modals/ReceiptModal";
import { ShiftSummaryModal } from "../components/modals/ShiftSummaryModal";
import { translations, type Lang } from "../i18n";
import type { Product, Sale } from "../types";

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
  const [paying, setPaying] = useState(false);
  // Bumped whenever the cart is swapped out, so discount and note start fresh.
  const [cartVersion, setCartVersion] = useState(0);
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
    setCartVersion((v) => v + 1);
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
    setCartVersion((v) => v + 1);
    setShowHeldCarts(false);
  };

  const categories = ["All", ...Array.from(new Set(products.map((p) => p.category)))];
  const visibleProducts = category === "All" ? products : products.filter((p) => p.category === category);

  const addToCart = (product: Product) => {
    if (paying || product.stock_qty <= 0) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) return prev;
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

  const totalItems = cart.reduce((sum, c) => sum + c.quantity, 0);
  const subtotal = cart.reduce((sum, c) => sum + c.product.selling_price * c.quantity, 0);

  return (
    <>
      <div className="pos-layout">
        <div className="pos-catalog">
          <div className="toolbar">
            <div className="search-box">
              <Search size={15} />
              <input
                className="input"
                placeholder={t.searchPlaceholder}
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
            <span className="spacer" />
            <button type="button" className="btn btn-secondary" onClick={() => setShowLowStockReport(true)}>
              <AlertTriangle size={15} /> {t.reportLowStock}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setShowShift(true)}>
              <Clock size={15} /> {t.myShift}
            </button>
          </div>
          <div className="pos-categories">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`subtab-btn ${category === cat ? "active" : ""}`}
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
                  <button
                    key={p.id}
                    type="button"
                    className={`pos-card ${inCartQty > 0 ? "in-cart" : ""}`}
                    disabled={p.stock_qty <= 0}
                    onClick={() => addToCart(p)}
                  >
                    <span className="pos-card-media">
                      <img src={p.image_url || "/products/default.svg"} alt="" />
                    </span>
                    {inCartQty > 0 && <span className="pos-bucket-count">{inCartQty}</span>}
                    <span className="pos-card-name">{lang === "am" ? p.name_am : p.name_en}</span>
                    <span className="pos-card-foot">
                      <span className="pos-card-price">{p.selling_price.toFixed(2)}</span>
                      <span className={`pos-stock-pill ${p.is_low_stock ? "is-low" : ""}`}>
                        {p.stock_qty} {p.unit}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <CartPanel
          key={cartVersion}
          lang={lang}
          items={cart}
          heldCount={heldCarts.length}
          paying={paying}
          onPayingChange={setPaying}
          onUpdateQty={updateCartQty}
          onHold={holdCurrentCart}
          onShowHeld={() => setShowHeldCarts(true)}
          onCompleted={async (sale) => {
            setCart([]);
            setCartVersion((v) => v + 1);
            setReceipt(sale);
            await onSaleComplete();
          }}
        />

        {cart.length > 0 && (
          <button
            type="button"
            className="btn btn-primary pos-cart-jump"
            onClick={() => document.getElementById("pos-cart")?.scrollIntoView({ behavior: "smooth" })}
          >
            <ShoppingCart size={16} /> {t.cart} ({totalItems}) • {subtotal.toFixed(2)} ETB
          </button>
        )}
      </div>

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
