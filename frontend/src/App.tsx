import { useEffect, useState } from "react";
import {
  BarChart3,
  BrainCircuit,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldCheck,
  ShoppingCart,
  Store,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import { translations, type Lang } from "./i18n";
import { AuditPage } from "./pages/AuditPage";
import { FinancePage } from "./pages/FinancePage";
import { ForecastPage } from "./pages/ForecastPage";
import { InventoryPage } from "./pages/InventoryPage";
import { LoginPage } from "./pages/LoginPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PosPage } from "./pages/PosPage";
import { SalesHistoryPage } from "./pages/SalesHistoryPage";
import type { Product, User } from "./types";

type Tab = "overview" | "pos" | "inventory" | "sales" | "finance" | "forecast" | "audit";

function defaultTabForRole(role: User["role"]): Tab {
  if (role === "owner") return "overview";
  if (role === "inventory_manager") return "inventory";
  return "pos";
}

export default function App() {
  const [lang, setLang] = useState<Lang>("en");
  const t = translations[lang];

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("pos");

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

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
        setTab(defaultTabForRole(u.role));
      })
      .catch(() => setStoredToken(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const loadProducts = async () => {
    setProducts(await api.getProducts(search, lowStockOnly));
  };

  useEffect(() => {
    if (user) loadProducts().catch(console.error);
  }, [user, search, lowStockOnly]);

  if (authLoading) return <div className="main-area">Loading...</div>;
  if (!user) {
    return (
      <LoginPage
        lang={lang}
        setLang={setLang}
        onSuccess={(u) => {
          setUser(u);
          setTab(defaultTabForRole(u.role));
        }}
      />
    );
  }

  const canManageInventory = user.role === "owner" || user.role === "inventory_manager";
  const isOwner = user.role === "owner";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div className="brand" style={{ marginBottom: "1.5rem" }}>
            <div className="brand-icon"><Store size={18} /></div>
            <div>
              <div className="brand-title">{t.appTitle}</div>
              <div className="brand-sub">Retail & AI Suite</div>
            </div>
          </div>

          <nav className="nav-list">
            {isOwner && (
              <button className={`nav-item ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
                <LayoutDashboard size={17} /> {t.overviewTab}
              </button>
            )}
            <button className={`nav-item ${tab === "pos" ? "active" : ""}`} onClick={() => setTab("pos")}>
              <ShoppingCart size={17} /> {t.posTab}
            </button>
            {canManageInventory && (
              <button className={`nav-item ${tab === "inventory" ? "active" : ""}`} onClick={() => setTab("inventory")}>
                <Package size={17} /> {t.inventoryTab}
              </button>
            )}
            {canManageInventory && (
              <button className={`nav-item ${tab === "forecast" ? "active" : ""}`} onClick={() => setTab("forecast")}>
                <BrainCircuit size={17} /> {t.forecastTab}
              </button>
            )}
            {isOwner && (
              <button className={`nav-item ${tab === "finance" ? "active" : ""}`} onClick={() => setTab("finance")}>
                <BarChart3 size={17} /> {t.financeTab}
              </button>
            )}
            {isOwner && (
              <button className={`nav-item ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>
                <ShieldCheck size={17} /> {t.auditTab}
              </button>
            )}
            <button className={`nav-item ${tab === "sales" ? "active" : ""}`} onClick={() => setTab("sales")}>
              <History size={17} /> {t.salesTab}
            </button>
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="user-card">
            <span className="user-name">{user.full_name}</span>
            <span className="role-pill">{user.role.replace("_", " ")}</span>
          </div>
          <div className="sidebar-actions">
            <button className="ghost-dark-btn" onClick={() => setLang(lang === "en" ? "am" : "en")}>
              <Languages size={14} /> {lang === "en" ? "አማርኛ" : "English"}
            </button>
            <button className="ghost-dark-btn" onClick={() => { setStoredToken(null); setUser(null); }}>
              <LogOut size={14} /> Exit
            </button>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {tab === "overview" && isOwner && <OverviewPage lang={lang} />}
        {tab === "pos" && (
          <PosPage
            lang={lang}
            products={products}
            search={search}
            onSearchChange={setSearch}
            onSaleComplete={loadProducts}
          />
        )}
        {tab === "inventory" && canManageInventory && (
          <InventoryPage
            lang={lang}
            products={products}
            search={search}
            onSearchChange={setSearch}
            lowStockOnly={lowStockOnly}
            onLowStockChange={setLowStockOnly}
            onRefresh={loadProducts}
          />
        )}
        {tab === "forecast" && canManageInventory && <ForecastPage lang={lang} onRestocked={loadProducts} />}
        {tab === "finance" && isOwner && <FinancePage lang={lang} />}
        {tab === "audit" && isOwner && <AuditPage lang={lang} />}
        {tab === "sales" && (
          <SalesHistoryPage lang={lang} isOwner={isOwner} onVoided={loadProducts} />
        )}
      </main>
    </div>
  );
}
