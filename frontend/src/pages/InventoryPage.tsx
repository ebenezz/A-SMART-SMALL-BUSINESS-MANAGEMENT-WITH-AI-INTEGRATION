import { useState } from "react";
import { Plus } from "lucide-react";
import { CustomCheckbox } from "../components/CustomUI";
import { AddProductModal } from "../components/modals/AddProductModal";
import { StockInModal } from "../components/modals/StockInModal";
import { translations, type Lang } from "../i18n";
import type { Product } from "../types";

export function InventoryPage({
  lang,
  products,
  search,
  onSearchChange,
  lowStockOnly,
  onLowStockChange,
  onRefresh,
}: {
  lang: Lang;
  products: Product[];
  search: string;
  onSearchChange: (s: string) => void;
  lowStockOnly: boolean;
  onLowStockChange: (v: boolean) => void;
  onRefresh: () => Promise<void>;
}) {
  const t = translations[lang];
  const [stockInProduct, setStockInProduct] = useState<Product | null>(null);
  const [showAddProduct, setShowAddProduct] = useState(false);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.inventoryTitle}</h3>
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <input className="input" style={{ width: 230 }} placeholder={t.searchPlaceholder} value={search} onChange={(e) => onSearchChange(e.target.value)} />
            <CustomCheckbox checked={lowStockOnly} onChange={onLowStockChange} label={t.lowStockOnly} />
            <button className="btn btn-primary" onClick={() => setShowAddProduct(true)}>
              <Plus size={16} /> {t.addProduct}
            </button>
          </div>
        </div>
        <div style={{ overflow: "auto", flex: 1 }}>
          <table className="table">
            <thead>
              <tr>
                <th>SKU</th><th>Name (EN)</th><th>Name (አማርኛ)</th><th>Cost (ETB)</th><th>Sell (ETB)</th><th>Stock</th><th>{t.status}</th><th>Action</th>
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
                    <span className={`badge ${p.is_low_stock ? "badge-ink" : "badge-accent"}`}>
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

      {stockInProduct && (
        <StockInModal
          product={stockInProduct}
          lang={lang}
          onClose={() => setStockInProduct(null)}
          onSaved={onRefresh}
        />
      )}
      {showAddProduct && (
        <AddProductModal
          lang={lang}
          onClose={() => setShowAddProduct(false)}
          onCreated={onRefresh}
        />
      )}
    </>
  );
}
