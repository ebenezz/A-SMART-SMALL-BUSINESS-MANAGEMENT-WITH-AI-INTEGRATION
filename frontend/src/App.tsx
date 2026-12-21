import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  Download,
  History,
  Languages,
  LogOut,
  Package,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  ShoppingCart,
  Store,
  Trash2,
} from "lucide-react";
import { api, downloadWithAuth, getStoredToken, setStoredToken } from "./api";
import { translations, type Lang } from "./i18n";
import type { AuditLog, Expense, ForecastResponse, PnLReport, Product, ProductForecast, Sale, User } from "./types";

type Tab = "pos" | "inventory" | "sales" | "finance" | "forecast" | "audit";

function getUrgencyLabel(
  urgency: ProductForecast["urgency"],
  t: (typeof translations)[Lang]
): string {
  if (urgency === "reorder_now") return t.reorderNow;
  if (urgency === "watch") return t.watch;
  return t.ok;
}

function DemandPreviewChart({
  forecast,
  lang,
  title,
}: {
  forecast: ProductForecast;
  lang: Lang;
  title: string;
}) {
  const bars = [
    ...forecast.recent_14_days.map((d) => ({ label: d.date.slice(5), val: d.actual, pred: false })),
    ...forecast.next_7_days.map((d) => ({ label: d.date.slice(5), val: d.predicted, pred: true })),
  ];
  const maxVal = Math.max(1, ...bars.map((a) => a.val));
  return (
    <div className="card">
      <div style={{ fontWeight: 600, marginBottom: "0.6rem" }}>
        {title}: {lang === "am" ? forecast.name_am : forecast.name_en}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", height: "120px", padding: "0.5rem 0", borderBottom: "1px solid #cbd5e1" }}>
        {bars.map((bar, idx) => {
          const h = Math.max(6, Math.round((bar.val / maxVal) * 95));
          return (
            <div key={`${bar.pred ? "p" : "h"}-${bar.label}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }} title={`${bar.label}: ${bar.val}`}>
              <div style={{ width: "100%", height: `${h}px`, background: bar.pred ? "#2563eb" : "#94a3b8", borderRadius: "3px 3px 0 0" }} />
              <span style={{ fontSize: "0.62rem", color: "#64748b" }}>{idx % 3 === 0 ? bar.label : ""}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: "1rem", fontSize: "0.78rem", marginTop: "0.4rem", color: "#475569" }}>
        <span>■ Gray: Historical Daily Sales</span>
        <span style={{ color: "#2563eb" }}>■ Blue: AI Predicted Next 7 Days</span>
      </div>
    </div>
  );
}

function RevenueTrendChart({
  trend,
  title,
}: {
  trend: PnLReport["daily_trend"];
  title: string;
}) {
  const recent = trend.slice(-14);
  const maxRev = Math.max(1, ...recent.map((x) => x.revenue));
  return (
    <div className="card">
      <h4 style={{ marginTop: 0 }}>{title}</h4>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", height: "130px", padding: "0.5rem 0", borderBottom: "1px solid #cbd5e1" }}>
        {recent.map((d, idx) => {
          const hRev = Math.max(8, Math.round((d.revenue / maxRev) * 100));
          const hProf = Math.max(4, Math.round((Math.max(0, d.gross_profit) / maxRev) * 100));
          return (
            <div key={d.date} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }} title={`${d.date}: Rev ${d.revenue} ETB | Profit ${d.gross_profit} ETB`}>
              <div style={{ width: "100%", display: "flex", alignItems: "flex-end", gap: "2px", height: "105px" }}>
                <div style={{ flex: 1, height: `${hRev}px`, background: "#2563eb", borderRadius: "3px 3px 0 0" }} />
                <div style={{ flex: 1, height: `${hProf}px`, background: "#16a34a", borderRadius: "3px 3px 0 0" }} />
              </div>
              <span style={{ fontSize: "0.62rem", color: "#64748b" }}>{idx % 2 === 0 ? d.date.slice(5) : ""}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: "1rem", fontSize: "0.78rem", marginTop: "0.4rem", color: "#475569" }}>
        <span style={{ color: "#2563eb" }}>■ Revenue</span>
        <span style={{ color: "#16a34a" }}>■ Gross Profit</span>
      </div>
    </div>
  );
}

interface CartItem {
  product: Product;
  quantity: number;
}

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const t = translations[lang];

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

  // Finance state (Owner)
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [pnl, setPnl] = useState<PnLReport | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expForm, setExpForm] = useState({ category: "utilities", description: "", amount: 0 });

  // Forecast state (Owner & Inventory Manager)
  const [forecastData, setForecastData] = useState<ForecastResponse | null>(null);
  const [selectedForecast, setSelectedForecast] = useState<ProductForecast | null>(null);
  const [retraining, setRetraining] = useState(false);

  // Audit & Team state (Owner)
  const [usersList, setUsersList] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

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
      setSales(await api.getSales(30));
    } catch (e) {
      console.error(e);
    }
  };

  const loadFinance = async (p = period) => {
    try {
      const [pnlRes, expRes] = await Promise.all([api.getPnL(p), api.getExpenses()]);
      setPnl(pnlRes);
      setExpenses(expRes);
    } catch (e) {
      console.error(e);
    }
  };

  const loadForecast = async () => {
    try {
      const data = await api.getWeeklyForecast();
      setForecastData(data);
      if (data.forecasts.length > 0 && !selectedForecast) {
        setSelectedForecast(data.forecasts[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (user) loadProducts();
  }, [user, search, lowStockOnly]);

  useEffect(() => {
    if (!user) return;
    if (tab === "sales") loadSales();
    if (tab === "finance" && user.role === "owner") loadFinance(period);
    if (tab === "forecast" && (user.role === "owner" || user.role === "inventory_manager")) loadForecast();
    if (tab === "audit" && user.role === "owner") {
      Promise.all([api.getUsers(), api.getAuditLogs(40)])
        .then(([u, logs]) => {
          setUsersList(u);
          setAuditLogs(logs);
        })
        .catch(console.error);
    }
  }, [user, tab, period]);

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
    await api.stockIn({ product_id: stockInProduct.id, quantity: stockInQty, notes: stockInNotes || "Restock" });
    setStockInProduct(null);
    setStockInQty(10);
    setStockInNotes("");
    await loadProducts();
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createProduct(newProd);
    setShowAddProduct(false);
    await loadProducts();
  };

  const handleVoidSale = async (saleId: number) => {
    await api.voidSale(saleId);
    await loadSales();
    await loadProducts();
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createExpense(expForm);
    setExpForm({ category: "utilities", description: "", amount: 0 });
    await loadFinance(period);
  };

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      await api.retrainForecast();
      await loadForecast();
    } finally {
      setRetraining(false);
    }
  };

  if (authLoading) return <div className="container">Loading...</div>;

  if (!user) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "1rem" }}>
        <div className="card" style={{ maxWidth: 430, width: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Store size={24} color="#2563eb" />
              <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{t.loginTitle}</h2>
            </div>
            <button className="btn btn-secondary" type="button" onClick={() => setLang(lang === "en" ? "am" : "en")}>
              <Languages size={15} /> {lang === "en" ? "አማርኛ" : "English"}
            </button>
          </div>
          <p style={{ color: "#475569", fontSize: "0.88rem", marginTop: 0 }}>{t.loginSubtitle}</p>
          <form onSubmit={handleLogin} style={{ display: "grid", gap: "0.75rem" }}>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>{t.username}</label>
              <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div>
              <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>{t.password}</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {loginError && <div style={{ color: "#dc2626", fontSize: "0.85rem" }}>{loginError}</div>}
            <button className="btn btn-primary" type="submit" style={{ justifyContent: "center" }}>
              {t.signIn}
            </button>
          </form>
          <div style={{ marginTop: "1rem", borderTop: "1px solid #e2e8f0", paddingTop: "0.75rem" }}>
            <div style={{ fontSize: "0.78rem", color: "#64748b", marginBottom: "0.4rem" }}>{t.quickFill}</div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              <button className="btn btn-secondary" type="button" onClick={() => { setUsername("owner"); setPassword("owner123"); }}>Owner</button>
              <button className="btn btn-secondary" type="button" onClick={() => { setUsername("manager"); setPassword("manager123"); }}>Inv. Manager</button>
              <button className="btn btn-secondary" type="button" onClick={() => { setUsername("cashier"); setPassword("cashier123"); }}>Cashier</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const canManageInventory = user.role === "owner" || user.role === "inventory_manager";
  const isOwner = user.role === "owner";

  return (
    <div className="layout">
      <header className="topbar">
        <div className="brand">
          <Store size={20} />
          <span>{t.appTitle}</span>
        </div>

        <nav className="nav-tabs" style={{ flexWrap: "wrap" }}>
          <button className={`tab-btn ${tab === "pos" ? "active" : ""}`} onClick={() => setTab("pos")}>
            <ShoppingCart size={16} /> {t.posTab}
          </button>
          {canManageInventory && (
            <button className={`tab-btn ${tab === "inventory" ? "active" : ""}`} onClick={() => setTab("inventory")}>
              <Package size={16} /> {t.inventoryTab}
            </button>
          )}
          {canManageInventory && (
            <button className={`tab-btn ${tab === "forecast" ? "active" : ""}`} onClick={() => setTab("forecast")}>
              <BrainCircuit size={16} /> {t.forecastTab}
            </button>
          )}
          {isOwner && (
            <button className={`tab-btn ${tab === "finance" ? "active" : ""}`} onClick={() => setTab("finance")}>
              <BarChart3 size={16} /> {t.financeTab}
            </button>
          )}
          {isOwner && (
            <button className={`tab-btn ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>
              <ShieldCheck size={16} /> {t.auditTab}
            </button>
          )}
          <button className={`tab-btn ${tab === "sales" ? "active" : ""}`} onClick={() => setTab("sales")}>
            <History size={16} /> {t.salesTab}
          </button>
        </nav>

        <div className="user-pill">
          <button className="tab-btn" onClick={() => setLang(lang === "en" ? "am" : "en")}>
            <Languages size={15} /> {lang === "en" ? "አማርኛ" : "EN"}
          </button>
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
                  placeholder={t.searchPlaceholder}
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
                    <div style={{ fontWeight: 600, fontSize: "0.92rem" }}>
                      {lang === "am" ? p.name_am : p.name_en}
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "#475569", marginBottom: "0.4rem" }}>
                      {lang === "am" ? p.name_en : p.name_am}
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
                <ShoppingCart size={18} /> {t.currentSale}
              </h3>
              {cart.length === 0 ? (
                <p style={{ color: "#64748b", fontSize: "0.9rem" }}>{t.selectProducts}</p>
              ) : (
                <div style={{ display: "grid", gap: "0.5rem" }}>
                  {cart.map((c) => (
                    <div key={c.product.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", paddingBottom: "0.4rem" }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                          {lang === "am" ? c.product.name_am : c.product.name_en}
                        </div>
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
                        <button className="btn btn-secondary" onClick={() => updateCartQty(c.product.id, 0)} style={{ padding: "0.3rem 0.5rem" }}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ marginTop: "1rem", display: "grid", gap: "0.6rem" }}>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>{t.paymentMethod}</label>
                  <select className="input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as "cash" | "telebirr" | "bank_transfer")}>
                    <option value="cash">Cash</option>
                    <option value="telebirr">Telebirr</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: "0.82rem", fontWeight: 600 }}>{t.discount}</label>
                  <input type="number" min={0} max={subtotal} className="input" value={discount} onChange={(e) => setDiscount(Number(e.target.value) || 0)} />
                </div>
                <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "0.6rem", fontSize: "0.95rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>{t.subtotal}:</span>
                    <span>{subtotal.toFixed(2)} ETB</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "1.1rem", marginTop: "0.25rem" }}>
                    <span>{t.total}:</span>
                    <span>{total.toFixed(2)} ETB</span>
                  </div>
                </div>
                {posError && <div style={{ color: "#dc2626", fontSize: "0.85rem" }}>{posError}</div>}
                <button className="btn btn-primary" disabled={cart.length === 0} onClick={checkout} style={{ justifyContent: "center", padding: "0.65rem" }}>
                  <Receipt size={16} /> {t.completeSale}
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "inventory" && canManageInventory && (
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
              <h3 style={{ margin: 0 }}>{t.inventoryTitle}</h3>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                <input className="input" style={{ width: 220 }} placeholder={t.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} />
                <label style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontSize: "0.85rem" }}>
                  <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
                  <AlertTriangle size={14} color="#dc2626" /> {t.lowStockOnly}
                </label>
                <button className="btn btn-primary" onClick={() => setShowAddProduct(true)}>
                  <Plus size={16} /> {t.addProduct}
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
                    <th>Cost (ETB)</th>
                    <th>Sell (ETB)</th>
                    <th>Stock</th>
                    <th>{t.status}</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td>{p.sku}</td>
                      <td>{p.name_en}</td>
                      <td>{p.name_am}</td>
                      <td>{p.cost_price?.toFixed(2)}</td>
                      <td>{p.selling_price.toFixed(2)}</td>
                      <td>{p.stock_qty} {p.unit}</td>
                      <td>
                        <span className={p.is_low_stock ? "badge-low" : "badge-ok"}>
                          {p.is_low_stock ? t.lowStock : t.inStock}
                        </span>
                      </td>
                      <td>
                        <button className="btn btn-secondary" onClick={() => setStockInProduct(p)}>{t.stockIn}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "forecast" && canManageInventory && forecastData && (
          <div style={{ display: "grid", gap: "1rem" }}>
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
                <div>
                  <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <BrainCircuit size={20} color="#2563eb" /> {t.forecastTitle}
                  </h3>
                  {forecastData.model_info && (
                    <div style={{ fontSize: "0.78rem", color: "#475569", marginTop: "0.25rem" }}>
                      Model: <strong>{forecastData.model_info.algorithm}</strong> | Train: {forecastData.model_info.train_samples} rows | Holdout MAE: <strong>{forecastData.model_info.test_mae}</strong> (Baseline MA: {forecastData.model_info.baseline_ma_mae})
                    </div>
                  )}
                </div>
                <button className="btn btn-primary" onClick={handleRetrain} disabled={retraining}>
                  <BrainCircuit size={15} /> {retraining ? t.retraining : t.retrainModel}
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem", marginTop: "1rem" }}>
                <div className="card" style={{ background: "#fef2f2" }}>
                  <div style={{ fontSize: "0.8rem", color: "#991b1b" }}>{t.reorderNowCount}</div>
                  <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "#b91c1c" }}>{forecastData.summary.reorder_now_count}</div>
                </div>
                <div className="card" style={{ background: "#fffbeb" }}>
                  <div style={{ fontSize: "0.8rem", color: "#92400e" }}>{t.watchCount}</div>
                  <div style={{ fontSize: "1.5rem", fontWeight: 700, color: "#b45309" }}>{forecastData.summary.watch_count}</div>
                </div>
                <div className="card" style={{ background: "#f8fafc" }}>
                  <div style={{ fontSize: "0.8rem", color: "#475569" }}>{t.avgMae}</div>
                  <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{forecastData.summary.avg_mae} units/day</div>
                </div>
                <div className="card" style={{ background: "#f8fafc" }}>
                  <div style={{ fontSize: "0.8rem", color: "#475569" }}>{t.avgMape}</div>
                  <div style={{ fontSize: "1.5rem", fontWeight: 700 }}>{forecastData.summary.avg_mape}%</div>
                </div>
              </div>
            </div>

            {selectedForecast && (
              <DemandPreviewChart forecast={selectedForecast} lang={lang} title={t.trendPreview} />
            )}

            <div className="card" style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>{t.currentStock}</th>
                    <th>{t.predictedDemand}</th>
                    <th>{t.safetyStock}</th>
                    <th>{t.suggestedReorder}</th>
                    <th>MAE</th>
                    <th>{t.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {forecastData.forecasts.map((f) => (
                    <tr key={f.product_id} onClick={() => setSelectedForecast(f)} style={{ cursor: "pointer", background: selectedForecast?.product_id === f.product_id ? "#eff6ff" : undefined }}>
                      <td>
                        <strong>{lang === "am" ? f.name_am : f.name_en}</strong>
                        <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{f.sku} • {f.method}</div>
                      </td>
                      <td>{f.current_stock} {f.unit}</td>
                      <td><strong>{f.predicted_weekly_demand}</strong> {f.unit}</td>
                      <td>{f.safety_stock} {f.unit}</td>
                      <td><strong style={{ color: f.suggested_reorder_qty > 0 ? "#dc2626" : "#15803d" }}>{f.suggested_reorder_qty} {f.unit}</strong></td>
                      <td>{f.mae}</td>
                      <td>
                        <span className={f.urgency === "ok" ? "badge-ok" : "badge-low"}>
                          {getUrgencyLabel(f.urgency, t)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "finance" && isOwner && pnl && (
          <div style={{ display: "grid", gap: "1rem" }}>
            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem" }}>
                <h3 style={{ margin: 0 }}>{t.financeTitle}</h3>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  {(["daily", "weekly", "monthly"] as const).map((p) => (
                    <button key={p} className={`btn ${period === p ? "btn-primary" : "btn-secondary"}`} onClick={() => setPeriod(p)}>
                      {t[p]}
                    </button>
                  ))}
                  <button className="btn btn-secondary" onClick={() => downloadWithAuth(`/api/finance/export/csv?period=${period}`, `pnl_${period}.csv`)}>
                    <Download size={15} /> {t.downloadCsv}
                  </button>
                  <button className="btn btn-secondary" onClick={() => downloadWithAuth(`/api/finance/export/pdf?period=${period}`, `pnl_${period}.pdf`)}>
                    <Download size={15} /> {t.downloadPdf}
                  </button>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "0.75rem", marginTop: "1rem" }}>
                <div className="card"><div style={{ fontSize: "0.8rem", color: "#64748b" }}>{t.revenue}</div><div style={{ fontSize: "1.3rem", fontWeight: 700 }}>{pnl.revenue.toLocaleString()} ETB</div></div>
                <div className="card"><div style={{ fontSize: "0.8rem", color: "#64748b" }}>{t.cogs}</div><div style={{ fontSize: "1.3rem", fontWeight: 700 }}>{pnl.cogs.toLocaleString()} ETB</div></div>
                <div className="card"><div style={{ fontSize: "0.8rem", color: "#64748b" }}>{t.grossProfit}</div><div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#2563eb" }}>{pnl.gross_profit.toLocaleString()} ETB</div></div>
                <div className="card"><div style={{ fontSize: "0.8rem", color: "#64748b" }}>{t.expenses}</div><div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#dc2626" }}>{pnl.total_expenses.toLocaleString()} ETB</div></div>
                <div className="card" style={{ background: pnl.net_profit >= 0 ? "#f0fdf4" : "#fef2f2" }}>
                  <div style={{ fontSize: "0.8rem", color: "#475569" }}>{t.netProfit}</div>
                  <div style={{ fontSize: "1.3rem", fontWeight: 700, color: pnl.net_profit >= 0 ? "#15803d" : "#b91c1c" }}>{pnl.net_profit.toLocaleString()} ETB</div>
                </div>
              </div>
            </div>

            {pnl.daily_trend.length > 0 && (
              <RevenueTrendChart trend={pnl.daily_trend} title={t.revenueTrend} />
            )}

            <div className="pos-grid">
              <div className="card">
                <h4 style={{ marginTop: 0 }}>{t.logExpense}</h4>
                <form onSubmit={handleAddExpense} style={{ display: "grid", gap: "0.6rem" }}>
                  <select className="input" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
                    <option value="rent">Rent</option>
                    <option value="utilities">Utilities</option>
                    <option value="salary">Salary</option>
                    <option value="transport">Transport</option>
                    <option value="other">Other</option>
                  </select>
                  <input className="input" placeholder="Description" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} required />
                  <input type="number" step="0.01" min={1} className="input" placeholder="Amount (ETB)" value={expForm.amount || ""} onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })} required />
                  <button className="btn btn-primary" type="submit">{t.addExpense}</button>
                </form>
              </div>
              <div className="card" style={{ overflowX: "auto" }}>
                <h4 style={{ marginTop: 0 }}>{t.expenses}</h4>
                <table className="table">
                  <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th></tr></thead>
                  <tbody>
                    {expenses.map((ex) => (
                      <tr key={ex.id}>
                        <td>{new Date(ex.expense_date).toLocaleDateString()}</td>
                        <td style={{ textTransform: "capitalize" }}>{ex.category}</td>
                        <td>{ex.description}</td>
                        <td><strong>{ex.amount.toFixed(2)} ETB</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === "audit" && isOwner && (
          <div style={{ display: "grid", gap: "1rem" }}>
            <div className="card" style={{ overflowX: "auto" }}>
              <h3 style={{ marginTop: 0 }}>{t.teamMembers}</h3>
              <table className="table">
                <thead><tr><th>ID</th><th>Username</th><th>Full Name</th><th>Role</th><th>Status</th></tr></thead>
                <tbody>
                  {usersList.map((u) => (
                    <tr key={u.id}>
                      <td>{u.id}</td>
                      <td>{u.username}</td>
                      <td>{u.full_name}</td>
                      <td><span className="role-badge" style={{ color: "#fff" }}>{u.role.replace("_", " ")}</span></td>
                      <td><span className="badge-ok">{u.is_active ? "Active" : "Inactive"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card" style={{ overflowX: "auto" }}>
              <h3 style={{ marginTop: 0 }}>{t.auditLogs}</h3>
              <table className="table">
                <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
                <tbody>
                  {auditLogs.map((lg) => (
                    <tr key={lg.id}>
                      <td>{new Date(lg.created_at).toLocaleString()}</td>
                      <td>{lg.username}</td>
                      <td><strong>{lg.action}</strong></td>
                      <td>{lg.entity_type} #{lg.entity_id ?? "-"}</td>
                      <td>{lg.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "sales" && (
          <div className="card">
            <h3 style={{ marginTop: 0 }}>{t.recentSales}</h3>
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Receipt #</th><th>Date</th><th>Cashier</th><th>Method</th><th>Items</th><th>Total (ETB)</th><th>{t.status}</th>
                    {isOwner && <th>Action</th>}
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
                      <td><strong>{s.total_amount.toFixed(2)}</strong></td>
                      <td><span className={s.status === "voided" ? "badge-low" : "badge-ok"}>{s.status}</span></td>
                      {isOwner && (
                        <td>
                          {s.status === "completed" && (
                            <button className="btn btn-danger" onClick={() => handleVoidSale(s.id)}>{t.voidSale}</button>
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
              <thead><tr><th>Item</th><th>Qty</th><th>Total</th></tr></thead>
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
              <button className="btn btn-secondary" onClick={() => globalThis.print()}>Print</button>
              <button className="btn btn-primary" onClick={() => setReceiptModal(null)}>Done</button>
            </div>
          </div>
        </div>
      )}

      {stockInProduct && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>Stock In: {stockInProduct.name_en}</h3>
            <form onSubmit={handleStockIn} style={{ display: "grid", gap: "0.75rem" }}>
              <input type="number" min={1} className="input" value={stockInQty} onChange={(e) => setStockInQty(Number(e.target.value))} required />
              <input className="input" value={stockInNotes} onChange={(e) => setStockInNotes(e.target.value)} placeholder="Supplier invoice / batch note" />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStockInProduct(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Stock In</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddProduct && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>{t.addProduct}</h3>
            <form onSubmit={handleCreateProduct} style={{ display: "grid", gap: "0.6rem" }}>
              <input className="input" placeholder="SKU (e.g. SKU-017)" value={newProd.sku} onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })} required />
              <input className="input" placeholder="Product Name (English)" value={newProd.name_en} onChange={(e) => setNewProd({ ...newProd, name_en: e.target.value })} required />
              <input className="input" placeholder="Product Name (አማርኛ)" value={newProd.name_am} onChange={(e) => setNewProd({ ...newProd, name_am: e.target.value })} required />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <input type="number" step="0.01" className="input" placeholder="Cost Price (ETB)" onChange={(e) => setNewProd({ ...newProd, cost_price: Number(e.target.value) })} required />
                <input type="number" step="0.01" className="input" placeholder="Selling Price (ETB)" onChange={(e) => setNewProd({ ...newProd, selling_price: Number(e.target.value) })} required />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                <input type="number" className="input" placeholder="Initial Stock Qty" onChange={(e) => setNewProd({ ...newProd, stock_qty: Number(e.target.value) })} required />
                <input type="number" className="input" placeholder="Min Stock Alert" defaultValue={10} onChange={(e) => setNewProd({ ...newProd, min_stock_threshold: Number(e.target.value) })} required />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.4rem" }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddProduct(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Product</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
