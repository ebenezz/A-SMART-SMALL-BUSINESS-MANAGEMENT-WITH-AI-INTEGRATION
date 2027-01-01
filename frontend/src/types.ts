export type Role = "owner" | "inventory_manager" | "cashier";

export interface User {
  id: number;
  username: string;
  full_name: string;
  email?: string | null;
  role: Role;
  is_active: boolean;
}

export interface Product {
  id: number;
  sku: string;
  name_en: string;
  name_am: string;
  category: string;
  unit: string;
  cost_price: number | null;
  selling_price: number;
  stock_qty: number;
  min_stock_threshold: number;
  image_url: string | null;
  supplier_id: number | null;
  is_active: boolean;
  is_low_stock: boolean;
}

export interface SaleItem {
  id: number;
  product_id: number;
  product_name_en: string;
  product_name_am: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface Sale {
  id: number;
  receipt_no: string;
  cashier_id: number;
  cashier_name: string;
  payment_method: "cash" | "telebirr" | "bank_transfer";
  subtotal: number;
  discount: number;
  total_amount: number;
  status: "completed" | "voided";
  created_at: string;
  items: SaleItem[];
}

export interface Expense {
  id: number;
  category: string;
  description: string;
  amount: number;
  recorded_by: number;
  expense_date: string;
}

export interface PnLReport {
  period: "daily" | "weekly" | "monthly";
  start_date: string;
  end_date: string;
  transaction_count: number;
  revenue: number;
  cogs: number;
  gross_profit: number;
  total_expenses: number;
  net_profit: number;
  expense_breakdown: Record<string, number>;
  daily_trend: { date: string; revenue: number; gross_profit: number; expenses: number }[];
}

export interface ProductForecast {
  product_id: number;
  sku: string;
  name_en: string;
  name_am: string;
  unit: string;
  current_stock: number;
  min_stock_threshold: number;
  predicted_weekly_demand: number;
  safety_stock: number;
  suggested_reorder_qty: number;
  urgency: "reorder_now" | "watch" | "ok";
  method: string;
  days_of_stock: number | null;
  typical_weekly_miss: number | null;
  recent_14_days: { date: string; actual: number }[];
  next_7_days: { date: string; predicted: number }[];
}

export interface ForecastResponse {
  generated_at: string;
  model_info?: {
    algorithm: string;
    train_samples: number;
    test_samples: number;
    test_mae: number;
    test_mape: number;
    baseline_ma_mae: number;
    method: "average" | "random_forest";
    trained_at: string;
  };
  summary: {
    total_products: number;
    reorder_now_count: number;
    watch_count: number;
    typical_weekly_miss: number | null;
  };
  forecasts: ProductForecast[];
}

export interface AuditLog {
  id: number;
  user_id: number;
  username: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: string | null;
  created_at: string;
}

export interface Supplier {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export interface CashierShift {
  id: number;
  cashier_id: number;
  cashier_name: string;
  opening_cash: number;
  closing_cash: number | null;
  expected_cash: number | null;
  variance: number | null;
  notes: string | null;
  status: "open" | "closed";
  opened_at: string;
  closed_at: string | null;
}

export interface ShiftSummary {
  cashier_name: string;
  date: string;
  transaction_count: number;
  total_sales: number;
  by_payment_method: {
    cash: number;
    telebirr: number;
    bank_transfer: number;
  };
  active_shift?: CashierShift | null;
  last_closed_shift?: CashierShift | null;
}

export interface OwnerOverview {
  today_revenue: number;
  today_net_profit: number;
  today_transactions: number;
  monthly_revenue: number;
  monthly_net_profit: number;
  low_stock_count: number;
  urgent_reorder_count: number;
  top_products: {
    product_id: number;
    name_en: string;
    name_am: string;
    units_sold: number;
    revenue: number;
  }[];
}

export interface NotificationItem {
  id: string;
  type: "low_stock" | "ai_reorder" | "staff_report";
  title: string;
  message: string;
  target_tab: string;
}

export type StaffReportType = "low_stock" | "void_request" | "damaged_stock" | "shift_note" | "general";
export type StaffReportTarget = "all" | "owner" | "inventory_manager" | "cashier";
export type StaffReportStatus = "open" | "acknowledged" | "resolved" | "rejected";

export interface StaffReport {
  id: number;
  sender_id: number;
  sender_name: string;
  sender_role: Role;
  target_role: StaffReportTarget;
  report_type: StaffReportType;
  title: string;
  message: string;
  product_id: number | null;
  product_name: string | null;
  sale_id: number | null;
  receipt_no: string | null;
  status: StaffReportStatus;
  resolution_note: string | null;
  resolved_by: number | null;
  resolver_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessSettings {
  shop_name: string;
  phone: string;
  address: string;
  currency: string;
  default_safety_pct: number;
  auto_lock_minutes: number;
}

export interface Insights {
  slow_stock: {
    product_id: number;
    name_en: string;
    name_am: string;
    stock: number;
    unit: string;
    value: number;
    days_of_stock: number | null;
  }[];
  unusual: {
    kind: "shortage" | "discount" | "voids";
    who: string;
    amount?: number;
    count?: number;
    receipt_no?: string;
  }[];
}

export type OverviewCharts =
  | {
      role: "owner";
      daily: { date: string; revenue: number; profit: number }[];
      by_category: { label: string; value: number }[];
      by_hour: { label: string; value: number }[];
    }
  | {
      role: "inventory_manager";
      days_left: { label: string; label_am: string; value: number }[];
      units_by_category: { label: string; value: number }[];
    }
  | {
      role: "cashier";
      sales_count: number;
      sales_total: number;
      by_hour: { label: string; value: number }[];
      by_payment: { label: string; value: number }[];
    };
