import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  BrainCircuit,
  CheckCheck,
  Clock,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  X,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api";
import { ConfirmModal } from "./components/modals/ConfirmModal";
import { ProfileModal } from "./components/modals/ProfileModal";
import { translations, type Lang } from "./i18n";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { ExpensesPage } from "./pages/ExpensesPage";
import { FinancePage } from "./pages/FinancePage";
import { ForecastPage } from "./pages/ForecastPage";
import { InventoryPage } from "./pages/InventoryPage";
import { LoginPage } from "./pages/LoginPage";
import { RoleCharts } from "./components/RoleCharts";
import { OverviewPage } from "./pages/OverviewPage";
import { PosPage } from "./pages/PosPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SalesHistoryPage } from "./pages/SalesHistoryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ShiftsPage } from "./pages/ShiftsPage";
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
  | "shifts"
  | "reports"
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

  const goTo = (next: Tab) => {
    // Filters belong to the screen they were typed on.
    setSearch("");
    setLowStockOnly(false);
    setTab(next);
    setShowNotifs(false);
    setMobileMenuOpen(false);
  };

  const [showProfile, setShowProfile] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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

  if (authLoading) return <div className="empty-state">Loading...</div>;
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
  const shopName = settings?.shop_name || "SmartBiz";

  type NavItem = { id: Tab; label: string; icon: React.ReactNode; visible: boolean };
  const navGroups: { title: string; items: NavItem[] }[] = [
    {
      title: "",
      items: [{ id: "overview", label: t.overviewTab, icon: <LayoutDashboard size={18} />, visible: true }],
    },
    {
      title: t.navSell,
      items: [
        { id: "pos", label: t.navCheckout, icon: <ShoppingCart size={18} />, visible: true },
        { id: "sales", label: t.salesTab, icon: <History size={18} />, visible: true },
        { id: "shifts", label: t.shiftsTab, icon: <Clock size={18} />, visible: true },
      ],
    },
    {
      title: t.navStock,
      items: [
        { id: "inventory", label: t.inventoryTab, icon: <Package size={18} />, visible: canManageInventory },
        { id: "suppliers", label: t.suppliersTab, icon: <Truck size={18} />, visible: canManageInventory },
        { id: "forecast", label: t.navForecast, icon: <BrainCircuit size={18} />, visible: canManageInventory },
      ],
    },
    {
      title: t.navMoney,
      items: [
        { id: "finance", label: t.financeTab, icon: <BarChart3 size={18} />, visible: isOwner },
        { id: "expenses", label: t.expensesTab, icon: <ReceiptText size={18} />, visible: isOwner },
      ],
    },
    {
      title: t.navTeam,
      items: [
        { id: "reports", label: t.navMessages, icon: <MessageSquareWarning size={18} />, visible: true },
        { id: "team", label: t.navStaff, icon: <Users size={18} />, visible: isOwner },
        { id: "audit", label: t.auditLogsTab, icon: <ShieldCheck size={18} />, visible: isOwner },
        { id: "settings", label: t.settingsTab, icon: <Settings size={18} />, visible: isOwner },
      ],
    },
  ];
  const pageTitle = navGroups.flatMap((g) => g.items).find((item) => item.id === tab)?.label ?? "";

  const sidebar = (
    <aside className="sidebar">
      <div className="brand">
        <span>{shopName}</span>
        <button type="button" className="icon-btn" onClick={() => setLang(lang === "en" ? "am" : "en")}>
          <Languages size={14} /> {lang === "en" ? "አማ" : "EN"}
        </button>
      </div>
      <nav className="nav-list">
        {navGroups.map((group) => {
          const items = group.items.filter((item) => item.visible);
          if (items.length === 0) return null;
          return (
            <div key={group.title || "home"}>
              {group.title && <div className="nav-group">{group.title}</div>}
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${tab === item.id ? "active" : ""}`}
                  onClick={() => goTo(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="sidebar-footer">
        <button type="button" className="user-button" title={t.profileTitle} onClick={() => setShowProfile(true)}>
          <span className="avatar-circle">{getInitials(user.full_name)}</span>
          <span style={{ minWidth: 0 }}>
            <strong>{user.full_name}</strong>
            <span>{user.role.replace("_", " ")}</span>
          </span>
        </button>
        <button type="button" className="icon-btn" title={t.exit} aria-label={t.exit} onClick={() => setShowLogoutConfirm(true)}>
          <LogOut size={15} />
        </button>
      </div>
    </aside>
  );

  return (
    <>
    <div className="app-shell">
      {sidebar}

      {mobileMenuOpen && (
        <div
          className="drawer-nav-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          {sidebar}
        </div>
      )}

      <div className="main-col">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" aria-label="Open menu" onClick={() => setMobileMenuOpen(true)}>
            <Menu size={18} />
          </button>
          <h1>{pageTitle}</h1>
          <div ref={bellRef} className="notif-wrap">
            <button type="button" className="icon-btn" title={t.notifications} onClick={() => setShowNotifs((p) => !p)}>
              <Bell size={16} />
              {unreadCount > 0 && <span className="notif-count">{unreadCount}</span>}
            </button>
            {showNotifs && (
              <div className="custom-popover notif-popover">
                <div className="notif-head">
                  <span>{t.notifications} ({unreadCount})</span>
                  {unreadCount > 0 && (
                    <button type="button" className="link-btn" onClick={() => markRead(notifications.map((n) => n.id))}>
                      <CheckCheck size={13} /> {t.markAllRead}
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div className="empty-state">{t.allCaughtUp}</div>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className={`notif-item ${readNotifIds.includes(n.id) ? "" : "is-unread"}`}
                      onClick={() => {
                        markRead([n.id]);
                        goTo(n.target_tab as Tab);
                      }}
                    >
                      <strong>{n.title}</strong>
                      <span className="muted-sub">{n.message}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </header>

      <main className="main-area">
        {tab === "overview" && !isOwner && <RoleCharts lang={lang} />}
        {tab === "overview" && isOwner && (
          <OverviewPage lang={lang} onOpenForecast={() => goTo("forecast")} />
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
          <SalesHistoryPage
            lang={lang}
            isOwner={isOwner}
            onVoided={loadProducts}
            onReportCreated={loadNotifications}
          />
        )}
        {tab === "shifts" && <ShiftsPage lang={lang} isOwner={isOwner} />}
        {tab === "reports" && (
          <ReportsPage
            lang={lang}
            user={user}
            products={products}
            onChanged={async () => {
              await loadProducts();
              await loadNotifications();
            }}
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
      </div>
    </div>


      {showProfile && (
        <ProfileModal
          user={user}
          lang={lang}
          onClose={() => setShowProfile(false)}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}
      {showLogoutConfirm && (
        <ConfirmModal
          title={t.confirmLogoutTitle}
          message={t.confirmLogoutMsg}
          confirmLabel={t.exit}
          cancelLabel={t.cancel}
          onClose={() => setShowLogoutConfirm(false)}
          onConfirm={() => {
            setStoredToken(null);
            setUser(null);
          }}
        />
      )}
    </>
  );
}
