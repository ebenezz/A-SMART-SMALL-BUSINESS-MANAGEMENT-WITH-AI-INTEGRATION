import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  History,
  LogOut,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  Store,
  Trash2,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import type { Product, Sale, User } from "./types";

type Tab = "pos" | "inventory" | "sales";

interface CartItem {
  product: Product;
  quantity: number;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [tab, setTab] = useState<Tab>("pos");
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // POS state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "telebirr" | "bank_transfer">("cash");
  const [discount, setDiscount] = useState(0);
  const [posError, setPosError] = useState("");
  const [receiptModal, setReceiptModal] = useState<Sale | null>(null);

  // Inventory modals
  const [stockInProduct, setStockInProduct] = useState<Product | null>(null);
  const [stockInQty, setStockInQty] = useState(10);
  const [stockInNotes, setStockInNotes] = useState("");
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newProd, setNewProd] = useState({
    sku: "",
    name_en: "",
    name_am: "",
    category: "Groceries",
    unit: "pcs",
    cost_price: 0,
    selling_price: 0,
    stock_qty: 0,
    min_stock_threshold: 10,
  });

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        if (u.role === "inventory_manager") setTab("inventory");
      })
      .catch(() => setStoredToken(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const loadProducts = async () => {
    try {
      const data = await api.getProducts(search, lowStockOnly);
      setProducts(data);
    } catch (e) {
      console.error(e);
    }
  };

  const loadSales = async () => {
    try {
      const data = await api.getSales(30);
      setSales(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (user) {
      loadProducts();
    }
  }, [user, search, lowStockOnly]);

  useEffect(() => {
    if (user && tab === "sales") {
      loadSales();
    }
  }, [user, tab]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    try {
      const res = await api.login(username, password);
      setStoredToken(res.access_token);
      setUser(res.user);
      setTab(res.user.role === "inventory_manager" ? "inventory" : "pos");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "Login failed");
    }
  };

  const quickLogin = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setCart([]);
  };

  const addToCart = (product: Product) => {
    setPosError("");
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_qty) {
          setPosError(`Max available stock reached for ${product.name_en}`);
          return prev;
        }
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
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
      prev.map((c) => {
        if (c.product.id !== productId) return c;
        const clamped = Math.min(qty, c.product.stock_qty);
        return { ...c, quantity: clamped };
      })
    );
  };

  const subtotal = cart.reduce((sum, c) => sum + c.product.selling_price * c.quantity, 0);
  const total = Math.max(0, subtotal - discount);

  const checkout = async () => {
    setPosError("");
    if (cart.length === 0) return;
    try {
      const sale = await api.createSale({
        items: cart.map((c) => ({ product_id: c.product.id, quantity: c.quantity })),
        payment_method: paymentMethod,
        discount,
      });
      setCart([]);
      setDiscount(0);
      setReceiptModal(sale);
      await loadProducts();
    } catch (err) {
      setPosError(err instanceof Error ? err.message : "Checkout failed");
    }
  };

  const handleStockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockInProduct) return;
    await api.stockIn({
      product_id: stockInProduct.id,
      quantity: stockInQty,
      notes: stockInNotes || "Manual restock",
    });
    setStockInProduct(null);
    setStockInQty(10);
    setStockInNotes("");
    await loadProducts();
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createProduct(newProd);
    setShowAddProduct(false);
    setNewProd({
      sku: "",
      name_en: "",
      name_am: "",
      category: "Groceries",
      unit: "pcs",
      cost_price: 0,
      selling_price: 0,
      stock_qty: 0,
      min_stock_threshold: 10,
    });
    await loadProducts();
  };

  const handleVoidSale = async (saleId: number) => {
    await api.voidSale(saleId);
    await loadSales();
    await loadProducts();
  };

  if (authLoading) {
    return <div className="container">Loading...</div>;
  }

  if (!user) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1rem" }}>
        <div className="card" style={{ maxWidth: 420, width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.75rem" }}>
            <Store size={24} color="#2563eb" />
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Smart Business System</h2>
          </div>
          <p style={{ color: "#475569", fontSize: "0.88rem", marginTop: 0 }}>
            Sign in with your role account (Day 1 MVP).
          </p>
          <form onSubmit={handleLogin} style={{ display: "grid", gap: "0.75rem" }}>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Username</label>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Password</label>
              <input
                className="input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            {loginError && <div style={{ color: "#dc2626", fontSize: "0.85rem" }}>{loginError}</div>}
            <button className="btn btn-primary" type="submit" style={{ justifyContent: "center" }}>
              Sign In
            </button>
          </form>
          <div style={{ marginTop: "1rem", borderTop: "1px solid #e2e8f0", paddingTop: "0.75rem" }}>
            <div style={{ fontSize: "0.78rem", color: "#64748b", marginBottom: "0.4rem" }}>
              Quick-fill demo roles:
            </div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              <button className="btn btn-secondary" type="button" onClick={() => quickLogin("owner", "owner123")}>
                Owner
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => quickLogin("manager", "manager123")}>
                Inv. Manager
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => quickLogin("cashier", "cashier123")}>
                Cashier
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const canManageInventory = user.role === "owner" || user.role === "inventory_manager";

  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">
          <Store size={20} />
          <span>Smart Business</span>
        </div>

        <nav className="nav-tabs">
          <button className={`tab-btn ${tab === "pos" ? "active" : ""}`} onClick={() => setTab("pos")}>
            <ShoppingCart size={16} /> POS / Sales
          </button>
          {canManageInventory && (
            <button
              className={`tab-btn ${tab === "inventory" ? "active" : ""}`}
              onClick={() => setTab("inventory")}
            >
              <Package size={16} /> Inventory
            </button>
          )}
          <button className={`tab-btn ${tab === "sales" ? "active" : ""}`} onClick={() => setTab("sales")}>
            <History size={16} /> Sales History
          </button>
        </nav>

        <div className="user-pill">
          <span>{user.full_name}</span>
          <span className="role-badge">{user.role.replace("_", " ")}</span>
          <button className="tab-btn" onClick={logout} title="Logout">
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <main className="container">
        {tab === "pos" && (
          <div className="pos-grid">
            <div className="card">
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <Search size={18} color="#64748b" />
                <input
                  className="input"
                  placeholder="Search product (English / አማርኛ / SKU)..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="product-grid">
                {products.map((p) => (
                  <button
                    key={p.id}
                    className="product-tile"
                    disabled={p.stock_qty <= 0}
                    onClick={() => addToCart(p)}
                  >
                    <div style={{ fontWeight: 600, fontSize: "0.92rem" }}>{p.name_en}</div>
                    <div style={{ fontSize: "0.82rem", color: "#475569", marginBottom: "0.4rem" }}>
                      {p.name_am}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ color: "#2563eb" }}>{p.selling_price.toFixed(2)} ETB</strong>
                      <span className={p.is_low_stock ? "badge-low" : "badge-ok"}>
                        {p.stock_qty} {p.unit}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <ShoppingCart size={18} /> Current Sale
              </h3>
              {cart.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: "0.9rem" }}>Select products to add to cart.</p>
              ) : (
                <div style={{ display: "grid", gap: "0.5rem" }}>
                  {cart.map((c) => (
                    <div
                      key={c.product.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderBottom: "1px solid #e2e8f0",
                        paddingBottom: "0.4rem",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>{c.product.name_en}</div>
                        <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
                          {c.product.selling_price.toFixed(2)} ETB × {c.quantity}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                        <input
                          type="number"
                          min={1}
                          max={c.product.stock_qty}
                          value={c.quantity}
                          onChange={(e) => updateCartQty(c.product.id, Number(e.target.value))}
                          style={{ width: 56, padding: "0.25rem" }}
                        />
                        <button
                          className="btn btn-secondary"
                          onClick={() => updateCartQty(c.product.id, 0)}
                          style={{ padding: "0.3rem 0.5rem" }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginTop: "1rem", display: "grid", gap: "0.6rem" }}>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>Payment Method</label>
                  <select
                    className="input"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as "cash" | "telebirr" | "bank_transfer")}
                  >
                    <option value="cash">Cash</option>
                    <option value="telebirr">Telebirr</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>Discount (ETB)</label>
                  <input
                    type="number"
                    min={0}
                    max={subtotal}
                    className="input"
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  />
                </div>
                <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "0.6rem", fontSize: "0.95rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Subtotal:</span>
                    <span>{subtotal.toFixed(2)} ETB</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "1.1rem", marginTop: "0.25rem" }}>
                    <span>Total:</span>
                    <span>{total.toFixed(2)} ETB</span>
                  </div>
                </div>
                {posError && <div style={{ color: "#dc2626", fontSize: "0.85rem" }}>{posError}</div>}
                <button
                  className="btn btn-primary"
                  disabled={cart.length === 0}
                  onClick={checkout}
                  style={{ justifyContent: "center", padding: "0.65rem" }}
                >
                  <Receipt size={16} /> Complete Sale
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "inventory" && canManageInventory && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
              <h3 style={{ margin: 0 }}>Inventory & Stock Control</h3>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                <input
                  className="input"
                  style={{ width: 220 }}
                  placeholder="Search SKU / EN / አማርኛ..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <label style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.85rem" }}>
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => setLowStockOnly(e.target.checked)}
                  />
                  <AlertTriangle size={14} color="#dc2626" /> Low Stock Only
                </label>
                <button className="btn btn-primary" onClick={() => setShowAddProduct(true)}>
                  <Plus size={16} /> Add Product
                </button>
              </div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Name (EN)</th>
                    <th>Name (አማርኛ)</th>
                    <th>Category</th>
                    <th>Cost (ETB)</th>
                    <th>Sell (ETB)</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>{p.sku}</td>
                      <td>{p.name_en}</td>
                      <td>{p.name_am}</td>
                      <td>{p.category}</td>
                      <td>{p.cost_price?.toFixed(2)}</td>
                      <td>{p.selling_price.toFixed(2)}</td>
                      <td>
                        {p.stock_qty} {p.unit}
                      </td>
                      <td>
                        {p.is_low_stock ? (
                          <span className="badge-low">Low Stock (≤{p.min_stock_threshold})</span>
                        ) : (
                          <span className="badge-ok">In Stock</span>
                        )}
                      </td>
                      <td>
                        <button className="btn btn-secondary" onClick={() => setStockInProduct(p)}>
                          + Stock In
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "sales" && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Recent Sales Transactions</h3>
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Receipt #</th>
                    <th>Date</th>
                    <th>Cashier</th>
                    <th>Method</th>
                    <th>Items</th>
                    <th>Total (ETB)</th>
                    <th>Status</th>
                    {user.role === "owner" && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {sales.map((s) => (
                    <tr key={s.id}>
                      <td>{s.receipt_no}</td>
                      <td>{new Date(s.created_at).toLocaleString()}</td>
                      <td>{s.cashier_name}</td>
                      <td style={{ textTransform: "capitalize" }}>{s.payment_method.replace("_", " ")}</td>
                      <td>{s.items.reduce((a, b) => a + b.quantity, 0)}</td>
                      <td>
                        <strong>{s.total_amount.toFixed(2)}</strong>
                      </td>
                      <td>
                        <span className={s.status === "voided" ? "badge-low" : "badge-ok"}>
                          {s.status}
                        </span>
                      </td>
                      {user.role === "owner" && (
                        <td>
                          {s.status === "completed" && (
                            <button className="btn btn-danger" onClick={() => handleVoidSale(s.id)}>
                              Void
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {receiptModal && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>Sale Receipt: {receiptModal.receipt_no}</h3>
            <p style={{ fontSize: "0.85rem", color: "#475569" }}>
              Payment: {receiptModal.payment_method.toUpperCase()} | Cashier: {receiptModal.cashier_name}
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {receiptModal.items.map((it) => (
                  <tr key={it.id}>
                    <td>{it.product_name_en} / {it.product_name_am}</td>
                    <td>{it.quantity}</td>
                    <td>{it.line_total.toFixed(2)} ETB</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: "0.75rem", textAlign: "right", fontWeight: 700 }}>
              Total Paid: {receiptModal.total_amount.toFixed(2)} ETB
            </div>
            <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
              <button className="btn btn-secondary" onClick={() => window.print()}>
                Print
              </button>
              <button className="btn btn-primary" onClick={() => setReceiptModal(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {stockInProduct && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>Stock In: {stockInProduct.name_en}</h3>
            <form onSubmit={handleStockIn} style={{ display: "grid", gap: "0.75rem" }}>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Quantity to Add</label>
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={stockInQty}
                  onChange={(e) => setStockInQty(Number(e.target.value))}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Notes</label>
                <input
                  className="input"
                  value={stockInNotes}
                  onChange={(e) => setStockInNotes(e.target.value)}
                  placeholder="Supplier invoice / batch note"
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStockInProduct(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Stock In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddProduct && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>Add New Bilingual Product</h3>
            <form onSubmit={handleCreateProduct} style={{ display: "grid", gap: "0.6rem" }}>
              <input
                className="input"
                placeholder="SKU (e.g. SKU-017)"
                value={newProd.sku}
                onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })}
                required
              />
              <input
                className="input"
                placeholder="Product Name (English)"
                value={newProd.name_en}
                onChange={(e) => setNewProd({ ...newProd, name_en: e.target.value })}
                required
              />
              <input
                className="input"
                placeholder="Product Name (አማርኛ)"
                value={newProd.name_am}
                onChange={(e) => setNewProd({ ...newProd, name_am: e.target.value })}
                required
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="Cost Price (ETB)"
                  onChange={(e) => setNewProd({ ...newProd, cost_price: Number(e.target.value) })}
                  required
                />
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder="Selling Price (ETB)"
                  onChange={(e) => setNewProd({ ...newProd, selling_price: Number(e.target.value) })}
                  required
                />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <input
                  type="number"
                  className="input"
                  placeholder="Initial Stock Qty"
                  onChange={(e) => setNewProd({ ...newProd, stock_qty: Number(e.target.value) })}
                  required
                />
                <input
                  type="number"
                  className="input"
                  placeholder="Min Stock Alert"
                  defaultValue={10}
                  onChange={(e) => setNewProd({ ...newProd, min_stock_threshold: Number(e.target.value) })}
                  required
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.4rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddProduct(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
