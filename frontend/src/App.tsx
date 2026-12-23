import { useEffect, useState } from "react";
import {
  BarChart3,
  BrainCircuit,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  Package,
  ReceiptText,
  Search,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import { translations, type Lang } from "./i18n";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { ExpensesPage } from "./pages/ExpensesPage";
import { FinancePage } from "./pages/FinancePage";
import { ForecastPage } from "./pages/ForecastPage";
import { InventoryPage } from "./pages/InventoryPage";
import { LoginPage } from "./pages/LoginPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PosPage } from "./pages/PosPage";
import { SalesHistoryPage } from "./pages/SalesHistoryPage";
import { SuppliersPage } from "./pages/SuppliersPage";
import { TeamPage } from "./pages/TeamPage";
import type { Product, User } from "./types";

type Tab =
  | "overview"
  | "pos"
  | "inventory"
  | "suppliers"
  | "forecast"
  | "finance"
  | "expenses"
  | "team"
  | "audit"
  | "sales";

function defaultTabForRole(role: User["role"]): Tab {
  if (role === "owner") return "overview";
  if (role === "inventory_manager") return "inventory";
  return "pos";
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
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
  const nowLabel = new Date().toLocaleString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <div className="app-shell">
      <div className="rail-wrap">
        <div className="rail-brand">{lang === "am" ? "ብልጥ ንግድ" : "SMARTBIZ"}</div>
        <aside className="sidebar">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem", width: "100%" }}>
            <div className="avatar-circle" title={`${user.full_name} (${user.role})`}>
              {getInitials(user.full_name)}
            </div>

            <nav className="nav-list">
              {isOwner && (
                <button className={`nav-item ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
                  <LayoutDashboard size={18} />
                  <span>{t.overviewTab}</span>
                </button>
              )}
              <button className={`nav-item ${tab === "pos" ? "active" : ""}`} onClick={() => setTab("pos")}>
                <ShoppingCart size={18} />
                <span>POS</span>
              </button>
              <button className={`nav-item ${tab === "sales" ? "active" : ""}`} onClick={() => setTab("sales")}>
                <History size={18} />
                <span>{t.salesTab}</span>
              </button>
              {canManageInventory && (
                <button className={`nav-item ${tab === "inventory" ? "active" : ""}`} onClick={() => setTab("inventory")}>
                  <Package size={18} />
                  <span>{t.inventoryTab}</span>
                </button>
              )}
              {canManageInventory && (
                <button className={`nav-item ${tab === "suppliers" ? "active" : ""}`} onClick={() => setTab("suppliers")}>
                  <Truck size={18} />
                  <span>{t.suppliersTab}</span>
                </button>
              )}
              {canManageInventory && (
                <button className={`nav-item ${tab === "forecast" ? "active" : ""}`} onClick={() => setTab("forecast")}>
                  <BrainCircuit size={18} />
                  <span>AI</span>
                </button>
              )}
              {isOwner && (
                <button className={`nav-item ${tab === "finance" ? "active" : ""}`} onClick={() => setTab("finance")}>
                  <BarChart3 size={18} />
                  <span>P&amp;L</span>
                </button>
              )}
              {isOwner && (
                <button className={`nav-item ${tab === "expenses" ? "active" : ""}`} onClick={() => setTab("expenses")}>
                  <ReceiptText size={18} />
                  <span>{t.expensesTab}</span>
                </button>
              )}
              {isOwner && (
                <button className={`nav-item ${tab === "team" ? "active" : ""}`} onClick={() => setTab("team")}>
                  <Users size={18} />
                  <span>Team</span>
                </button>
              )}
              {isOwner && (
                <button className={`nav-item ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>
                  <ShieldCheck size={18} />
                  <span>Audit</span>
                </button>
              )}
            </nav>
          </div>

          <div className="sidebar-footer">
            <button className="ghost-dark-btn" onClick={() => setLang(lang === "en" ? "am" : "en")}>
              <Languages size={13} /> {lang === "en" ? "አማ" : "EN"}
            </button>
            <button className="ghost-dark-btn" onClick={() => { setStoredToken(null); setUser(null); }}>
              <LogOut size={13} /> Exit
            </button>
          </div>
        </aside>
      </div>

      <main className="main-area">
        <div className="top-utility-bar">
          <div className="search-pill">
            <input
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="button" className="search-pill-btn" aria-label="Search">
              <Search size={15} />
            </button>
          </div>
          <div className="date-pill">
            <span>{nowLabel}</span>
            <span className="badge badge-accent">{user.role.replace("_", " ")}</span>
          </div>
        </div>

        {tab === "overview" && isOwner && (
          <OverviewPage lang={lang} onOpenForecast={() => setTab("forecast")} />
        )}
        {tab === "pos" && (
          <PosPage
            lang={lang}
            products={products}
            search={search}
            onSearchChange={setSearch}
            onSaleComplete={loadProducts}
          />
        )}
        {tab === "sales" && (
          <SalesHistoryPage lang={lang} isOwner={isOwner} onVoided={loadProducts} />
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
        {tab === "suppliers" && canManageInventory && <SuppliersPage lang={lang} />}
        {tab === "forecast" && canManageInventory && (
          <ForecastPage lang={lang} onRestocked={loadProducts} />
        )}
        {tab === "finance" && isOwner && <FinancePage lang={lang} />}
        {tab === "expenses" && isOwner && <ExpensesPage lang={lang} />}
        {tab === "team" && isOwner && <TeamPage lang={lang} />}
        {tab === "audit" && isOwner && <AuditLogsPage lang={lang} />}
      </main>
    </div>
  );
}
