export type Role = "owner" | "inventory_manager" | "cashier";

export interface User {
  id: number;
  username: string;
  full_name: string;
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
