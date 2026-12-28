import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { CustomCheckbox, CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { AddProductModal } from "../components/modals/AddProductModal";
import { EditProductModal } from "../components/modals/EditProductModal";
import { StockInModal } from "../components/modals/StockInModal";
import { translations, type Lang } from "../i18n";
import type { Product } from "../types";

const PAGE_SIZE = 7;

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
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [stockInProduct, setStockInProduct] = useState<Product | null>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [showAddProduct, setShowAddProduct] = useState(false);

  const categories = ["All", ...Array.from(new Set(products.map((p) => p.category)))];
  const filtered = category === "All" ? products : products.filter((p) => p.category === category);
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", flex: 1, minHeight: 0 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h3 className="page-title">{t.inventoryTitle}</h3>
          <div style={{ display: "flex", gap: "0.55rem", alignItems: "center", flexWrap: "wrap" }}>
            <input
              className="input"
              style={{ width: 200 }}
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
            />
            <div style={{ width: 150 }}>
              <CustomSelect
                value={category}
                onChange={(v) => {
                  setCategory(v);
                  setPage(1);
                }}
                options={categories.map((c) => ({ value: c, label: c === "All" ? t.allCategories : c }))}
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

        <PillTable
          data={paged}
          getRowKey={(p) => p.id}
          selectedKey={selectedId}
          onRowClick={(p) => setSelectedId(p.id)}
          columns={[
            {
              key: "img",
              header: t.colItem,
              width: "52px",
              render: (p) => (
                <img
                  src={p.image_url || "/products/default.svg"}
                  alt={p.name_en}
                  style={{ width: 38, height: 34, objectFit: "contain", borderRadius: 8, background: "var(--canvas)" }}
                />
              ),
            },
            {
              key: "name",
              header: t.colProduct,
              width: "1.9fr",
              render: (p) => (
                <>
                  <strong>{lang === "am" ? p.name_am : p.name_en}</strong>
                  <div className="muted-sub">{p.sku} • {p.category}</div>
                </>
              ),
            },
            { key: "cost", header: t.colCost, width: "0.85fr", render: (p) => <span>{p.cost_price?.toFixed(2)} ETB</span> },
            { key: "sell", header: t.colSell, width: "0.85fr", render: (p) => <strong>{p.selling_price.toFixed(2)} ETB</strong> },
            { key: "stock", header: t.colStock, width: "0.8fr", render: (p) => <span>{p.stock_qty} {p.unit}</span> },
            {
              key: "status",
              header: t.status,
              width: "0.9fr",
              render: (p) => (
                <span className={`badge ${p.is_low_stock ? "badge-ink" : "badge-accent"}`}>
                  {p.is_low_stock ? t.lowStock : t.inStock}
                </span>
              ),
            },
            {
              key: "action",
              header: t.colAction,
              width: "1.15fr",
              render: (p) => (
                <div style={{ display: "flex", gap: "0.4rem" }} onClick={(e) => e.stopPropagation()}>
                  <button className="btn btn-secondary" style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }} onClick={() => setStockInProduct(p)}>
                    {t.stockIn}
                  </button>
                  <button className="btn btn-secondary" style={{ padding: "0.35rem 0.5rem" }} onClick={() => setEditProduct(p)} title={t.editProduct}>
                    <Pencil size={13} />
                  </button>
                </div>
              ),
            },
          ]}
        />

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
