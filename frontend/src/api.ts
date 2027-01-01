import type {
  AuditLog,
  BusinessSettings,
  CashierShift,
  Expense,
  ForecastResponse,
  Insights,
  OverviewCharts,
  NotificationItem,
  OwnerOverview,
  PnLReport,
  Product,
  Sale,
  ShiftSummary,
  StaffReport,
  StaffReportTarget,
  StaffReportType,
  Supplier,
  User,
} from "./types";

const TOKEN_KEY = "sbms_token";
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(apiUrl(path), { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  return res.json() as Promise<T>;
}

export async function downloadWithAuth(path: string, filename: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(apiUrl(path), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("Export failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const api = {
  login: (username: string, password: string) =>
    request<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>("/api/auth/me"),
  getProducts: (search = "", lowStockOnly = false) => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (lowStockOnly) params.set("low_stock_only", "true");
    return request<Product[]>(`/api/products?${params.toString()}`);
  },
  createProduct: (payload: {
    sku: string;
    name_en: string;
    name_am: string;
    category: string;
    unit: string;
    cost_price: number;
    selling_price: number;
    stock_qty: number;
    min_stock_threshold: number;
    image_url?: string;
  }) =>
    request<Product>("/api/products", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  uploadProductImage: async (file: File): Promise<string> => {
    const token = getStoredToken();
    const body = new FormData();
    body.append("file", file);
    const res = await fetch(apiUrl("/api/products/upload-image"), {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Upload failed");
    }
    const data = (await res.json()) as { image_url: string };
    return data.image_url;
  },
  updateProduct: (
    productId: number,
    payload: {
      name_en?: string;
      name_am?: string;
      category?: string;
      unit?: string;
      cost_price?: number;
      selling_price?: number;
      min_stock_threshold?: number;
      image_url?: string;
      supplier_id?: number | null;
    }
  ) =>
    request<Product>(`/api/products/${productId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getSuppliers: () => request<Supplier[]>("/api/suppliers"),
  createSupplier: (payload: { name: string; phone?: string; email?: string; address?: string }) =>
    request<Supplier>("/api/suppliers", { method: "POST", body: JSON.stringify(payload) }),
  stockIn: (payload: { product_id: number; quantity: number; unit_cost?: number; notes?: string }) =>
    request("/api/inventory/stock-in", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createSale: (payload: {
    items: { product_id: number; quantity: number }[];
    payment_method: "cash" | "telebirr" | "bank_transfer";
    discount: number;
  }) =>
    request<Sale>("/api/sales", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSales: (limit = 30) => request<Sale[]>(`/api/sales?limit=${limit}`),
  getMyShift: () => request<ShiftSummary>("/api/sales/my-shift"),
  getShifts: (limit = 200) => request<CashierShift[]>(`/api/sales/shifts?limit=${limit}`),
  openShift: (opening_cash: number) =>
    request<CashierShift>("/api/sales/shift/open", {
      method: "POST",
      body: JSON.stringify({ opening_cash }),
    }),
  closeShift: (closing_cash: number, notes?: string) =>
    request<CashierShift>("/api/sales/shift/close", {
      method: "POST",
      body: JSON.stringify({ closing_cash, notes }),
    }),
  voidSale: (saleId: number) =>
    request<Sale>(`/api/sales/${saleId}/void`, {
      method: "POST",
    }),
  getPnL: (period: "daily" | "weekly" | "monthly") =>
    request<PnLReport>(`/api/finance/pnl?period=${period}`),
  getExpenses: () => request<Expense[]>("/api/finance/expenses"),
  createExpense: (payload: { category: string; description: string; amount: number }) =>
    request<Expense>("/api/finance/expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getOverviewCharts: () => request<OverviewCharts>(`/api/dashboard/charts?tz=${-new Date().getTimezoneOffset()}`),
  getInsights: () => request<Insights>("/api/insights"),
  getWeeklyForecast: () => request<ForecastResponse>("/api/forecast/weekly"),
  retrainForecast: () => request<{ status: string }>("/api/forecast/retrain", { method: "POST" }),
  getUsers: () => request<User[]>("/api/users"),
  createUser: (payload: { username: string; full_name: string; role: string; password: string }) =>
    request<User>("/api/users", { method: "POST", body: JSON.stringify(payload) }),
  toggleUserActive: (userId: number) =>
    request<User>(`/api/users/${userId}/toggle-active`, { method: "PATCH" }),
  getAuditLogs: (limit = 40) => request<AuditLog[]>(`/api/audit-logs?limit=${limit}`),
  getOverview: () => request<OwnerOverview>("/api/dashboard/overview"),
  updateProfile: (full_name: string, email?: string | null) =>
    request<User>("/api/auth/profile", { method: "PATCH", body: JSON.stringify({ full_name, email }) }),
  changePassword: (current_password: string, new_password: string) =>
    request<{ status: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    }),
  forgotPassword: (username: string) =>
    request<{ status: string; demo_code?: string; sent_to?: string; expires_in_minutes: number }>(
      "/api/auth/forgot-password",
      {
        method: "POST",
        body: JSON.stringify({ username }),
      }
    ),
  resetPassword: (username: string, code: string, new_password: string) =>
    request<{ status: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ username, code, new_password }),
    }),
  getNotifications: () =>
    request<{ unread_count: number; notifications: NotificationItem[] }>("/api/notifications"),
  getReports: (statusFilter?: string, reportType?: string) => {
    const params = new URLSearchParams();
    if (statusFilter && statusFilter !== "all") params.set("status_filter", statusFilter);
    if (reportType && reportType !== "all") params.set("report_type", reportType);
    const qs = params.toString();
    return request<StaffReport[]>(`/api/reports${qs ? `?${qs}` : ""}`);
  },
  createReport: (payload: {
    target_role: StaffReportTarget;
    report_type: StaffReportType;
    title: string;
    message: string;
    product_id?: number | null;
    sale_id?: number | null;
  }) =>
    request<StaffReport>("/api/reports", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateReportStatus: (
    reportId: number,
    payload: { status: "acknowledged" | "resolved" | "rejected"; resolution_note?: string; approve_void?: boolean }
  ) =>
    request<StaffReport>(`/api/reports/${reportId}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getSettings: () => request<BusinessSettings>("/api/settings"),
  updateSettings: (payload: Partial<BusinessSettings>) =>
    request<BusinessSettings>("/api/settings", { method: "PATCH", body: JSON.stringify(payload) }),
};
