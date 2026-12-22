import { useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { api } from "../api";
import { CustomCheckbox } from "../components/CustomUI";
import { AddProductModal } from "../components/modals/AddProductModal";
import { AddSupplierModal } from "../components/modals/AddSupplierModal";
import { EditProductModal } from "../components/modals/EditProductModal";
import { StockInModal } from "../components/modals/StockInModal";
import { translations, type Lang } from "../i18n";
import type { Product, Supplier } from "../types";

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
  const [subTab, setSubTab] = useState<"products" | "suppliers">("products");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [stockInProduct, setStockInProduct] = useState<Product | null>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showAddSupplier, setShowAddSupplier] = useState(false);

  const loadSuppliers = async () => {
    setSuppliers(await api.getSuppliers());
  };

  useEffect(() => {
    loadSuppliers().catch(console.error);
  }, []);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.inventoryTitle}</h3>
            <div className="subtabs">
              <button type="button" className={`subtab-btn ${subTab === "products" ? "active" : ""}`} onClick={() => setSubTab("products")}>
                {t.inventoryTab} ({products.length})
              </button>
              <button type="button" className={`subtab-btn ${subTab === "suppliers" ? "active" : ""}`} onClick={() => setSubTab("suppliers")}>
                {t.suppliers} ({suppliers.length})
              </button>
            </div>
          </div>

          {subTab === "products" ? (
            <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
              <input className="input" style={{ width: 220 }} placeholder={t.searchPlaceholder} value={search} onChange={(e) => onSearchChange(e.target.value)} />
              <CustomCheckbox checked={lowStockOnly} onChange={onLowStockChange} label={t.lowStockOnly} />
              <button className="btn btn-primary" onClick={() => setShowAddProduct(true)}>
                <Plus size={16} /> {t.addProduct}
              </button>
            </div>
          ) : (
            <button className="btn btn-primary" onClick={() => setShowAddSupplier(true)}>
              <Plus size={16} /> {t.addSupplier}
            </button>
          )}
        </div>

        <div style={{ overflow: "auto", flex: 1 }}>
          {subTab === "products" ? (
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
          ) : (
            <table className="table">
              <thead>
                <tr><th>ID</th><th>Name</th><th>Phone</th><th>Email</th><th>Address</th></tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td>{s.id}</td>
                    <td><strong>{s.name}</strong></td>
                    <td>{s.phone || "-"}</td>
                    <td>{s.email || "-"}</td>
                    <td>{s.address || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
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
      {showAddSupplier && (
        <AddSupplierModal lang={lang} onClose={() => setShowAddSupplier(false)} onCreated={loadSuppliers} />
      )}
    </>
  );
}
