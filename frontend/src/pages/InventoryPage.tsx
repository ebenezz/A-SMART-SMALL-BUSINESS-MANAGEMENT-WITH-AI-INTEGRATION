import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { CustomCheckbox, CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { AddProductModal } from "../components/modals/AddProductModal";
import { EditProductModal } from "../components/modals/EditProductModal";
import { StockInModal } from "../components/modals/StockInModal";
import { translations, type Lang } from "../i18n";
import type { Product } from "../types";

const PAGE_SIZE = 8;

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
  const [category, setCategory] = useState("All");
  const [page, setPage] = useState(1);
  const [stockInProduct, setStockInProduct] = useState<Product | null>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [showAddProduct, setShowAddProduct] = useState(false);

  const categories = ["All", ...Array.from(new Set(products.map((p) => p.category)))];
  const filtered = category === "All" ? products : products.filter((p) => p.category === category);
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.inventoryTitle}</h3>
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <input
              className="input"
              style={{ width: 210 }}
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
            />
            <div style={{ width: 155 }}>
              <CustomSelect
                value={category}
                onChange={(v) => {
                  setCategory(v);
                  setPage(1);
                }}
                options={categories.map((c) => ({ value: c, label: c === "All" ? "All Categories" : c }))}
              />
            </div>
            <CustomCheckbox
              checked={lowStockOnly}
              onChange={(v) => {
                onLowStockChange(v);
                setPage(1);
              }}
              label={t.lowStockOnly}
            />
            <button className="btn btn-primary" onClick={() => setShowAddProduct(true)}>
              <Plus size={16} /> {t.addProduct}
            </button>
          </div>
        </div>

        <div style={{ overflow: "auto", flex: 1 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Image</th><th>SKU</th><th>Name (EN)</th><th>Name (አማርኛ)</th><th>Category</th><th>Cost (ETB)</th><th>Sell (ETB)</th><th>Stock</th><th>{t.status}</th><th>Action</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((p) => (
                <tr key={p.id}>
                  <td>
                    <img
                      src={p.image_url || "/products/default.svg"}
                      alt={p.name_en}
                      style={{ width: 38, height: 34, objectFit: "contain", borderRadius: 6, background: "var(--canvas)" }}
                    />
                  </td>
                  <td>{p.sku}</td>
                  <td>{p.name_en}</td>
                  <td>{p.name_am}</td>
                  <td>{p.category}</td>
                  <td>{p.cost_price?.toFixed(2)}</td>
                  <td>{p.selling_price.toFixed(2)}</td>
                  <td>{p.stock_qty} {p.unit}</td>
                  <td>
                    <span className={`badge ${p.is_low_stock ? "badge-ink" : "badge-accent"}`}>
                      {p.is_low_stock ? t.lowStock : t.inStock}
                    </span>
                  </td>
                  <td style={{ display: "flex", gap: "0.4rem" }}>
                    <button className="btn btn-secondary" onClick={() => setStockInProduct(p)}>{t.stockIn}</button>
                    <button className="btn btn-secondary" onClick={() => setEditProduct(p)} title={t.editProduct}>
                      <Pencil size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {stockInProduct && (
        <StockInModal product={stockInProduct} lang={lang} onClose={() => setStockInProduct(null)} onSaved={onRefresh} />
      )}
      {editProduct && (
        <EditProductModal product={editProduct} lang={lang} onClose={() => setEditProduct(null)} onSaved={onRefresh} />
      )}
      {showAddProduct && (
        <AddProductModal lang={lang} onClose={() => setShowAddProduct(false)} onCreated={onRefresh} />
      )}
    </>
  );
}
