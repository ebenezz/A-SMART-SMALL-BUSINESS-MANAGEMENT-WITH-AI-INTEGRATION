import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BrainCircuit,
  CheckCheck,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  Package,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import { ProfileModal } from "./components/modals/ProfileModal";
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
import { SettingsPage } from "./pages/SettingsPage";
import { SuppliersPage } from "./pages/SuppliersPage";
import { TeamPage } from "./pages/TeamPage";
import type { BusinessSettings, NotificationItem, Product, User } from "./types";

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
  | "sales"
  | "settings";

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

  const [showProfile, setShowProfile] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    try {
      const raw = localStorage.getItem(`sbms_read_notifs_${user.id}`);
      setReadNotifIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setReadNotifIds([]);
    }
  }, [user]);

  const markRead = (ids: string[]) => {
    if (!user) return;
    setReadNotifIds((prev) => {
      const next = Array.from(new Set([...prev, ...ids]));
      localStorage.setItem(`sbms_read_notifs_${user.id}`, JSON.stringify(next));
      return next;
    });
  };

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

  const loadNotifications = async () => {
    const res = await api.getNotifications();
    setNotifications(res.notifications);
  };

  useEffect(() => {
    if (user) {
      loadProducts().catch(console.error);
      loadNotifications().catch(console.error);
      api.getSettings().then(setSettings).catch(console.error);
    }
  }, [user, search, lowStockOnly]);

  // Close notification popover on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setShowNotifs(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Session auto-lock after inactivity
  useEffect(() => {
    const mins = settings?.auto_lock_minutes ?? 0;
    if (!user || mins <= 0) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setStoredToken(null);
        setUser(null);
      }, mins * 60 * 1000);
    };
    resetTimer();
    const events = ["mousemove", "keydown", "click"] as const;
    events.forEach((ev) => globalThis.addEventListener(ev, resetTimer));
    return () => {
      clearTimeout(timer);
      events.forEach((ev) => globalThis.removeEventListener(ev, resetTimer));
    };
  }, [user, settings?.auto_lock_minutes]);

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
  const unreadCount = notifications.filter((n) => !readNotifIds.includes(n.id)).length;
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
        <div className="rail-brand">{settings?.shop_name ? settings.shop_name.slice(0, 10).toUpperCase() : "SMARTBIZ"}</div>
        <aside className="sidebar">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem", width: "100%" }}>
            <button
              type="button"
              className="avatar-circle"
              style={{ cursor: "pointer" }}
              title={`${user.full_name} — ${t.profileTitle}`}
              onClick={() => setShowProfile(true)}
            >
              {getInitials(user.full_name)}
            </button>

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
              {isOwner && (
                <button className={`nav-item ${tab === "settings" ? "active" : ""}`} onClick={() => setTab("settings")}>
                  <Settings size={18} />
                  <span>{t.settingsTab}</span>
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

          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div ref={bellRef} style={{ position: "relative" }}>
              <button
                type="button"
                className="date-pill"
                style={{ cursor: "pointer", border: "none", padding: "0.58rem 0.8rem" }}
                onClick={() => setShowNotifs((p) => !p)}
                title={t.notifications}
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="badge badge-ink" style={{ padding: "0.1rem 0.45rem" }}>
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifs && (
                <div className="custom-popover" style={{ left: "auto", right: 0, width: 330, maxHeight: 370, overflowY: "auto", padding: "0.7rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.55rem", padding: "0 0.25rem" }}>
                    <span style={{ fontWeight: 700, fontSize: "0.85rem" }}>
                      {t.notifications} ({unreadCount})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="show-pass-btn"
                        style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", color: "var(--rose)" }}
                        onClick={() => markRead(notifications.map((n) => n.id))}
                      >
                        <CheckCheck size={13} /> Mark all as read
                      </button>
                    )}
                  </div>
                  {notifications.length === 0 ? (
                    <div className="muted-sub" style={{ padding: "0.5rem" }}>All caught up!</div>
                  ) : (
                    <div style={{ display: "grid", gap: "0.4rem" }}>
                      {notifications.map((n) => {
                        const isRead = readNotifIds.includes(n.id);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            className="custom-select-option"
                            style={{
                              flexDirection: "column",
                              alignItems: "flex-start",
                              gap: "0.15rem",
                              background: isRead ? "var(--surface)" : "var(--canvas)",
                              opacity: isRead ? 0.65 : 1,
                            }}
                            onClick={() => {
                              markRead([n.id]);
                              setTab(n.target_tab as Tab);
                              setShowNotifs(false);
                            }}
                          >
                            <strong style={{ fontSize: "0.8rem", color: n.type === "ai_reorder" ? "var(--rose)" : "var(--ink)" }}>
                              {n.title}
                            </strong>
                            <span className="muted-sub">{n.message}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="date-pill">
              <span>{nowLabel}</span>
              <span className="badge badge-accent">{user.role.replace("_", " ")}</span>
            </div>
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
            onSaleComplete={async () => {
              await loadProducts();
              await loadNotifications();
            }}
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
            onRefresh={async () => {
              await loadProducts();
              await loadNotifications();
            }}
          />
        )}
        {tab === "suppliers" && canManageInventory && <SuppliersPage lang={lang} />}
        {tab === "forecast" && canManageInventory && (
          <ForecastPage
            lang={lang}
            onRestocked={async () => {
              await loadProducts();
              await loadNotifications();
            }}
          />
        )}
        {tab === "finance" && isOwner && <FinancePage lang={lang} />}
        {tab === "expenses" && isOwner && <ExpensesPage lang={lang} />}
        {tab === "team" && isOwner && <TeamPage lang={lang} />}
        {tab === "audit" && isOwner && <AuditLogsPage lang={lang} />}
        {tab === "settings" && isOwner && <SettingsPage lang={lang} />}
      </main>

      {showProfile && (
        <ProfileModal
          user={user}
          lang={lang}
          onClose={() => setShowProfile(false)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}
    </div>
  );
}
