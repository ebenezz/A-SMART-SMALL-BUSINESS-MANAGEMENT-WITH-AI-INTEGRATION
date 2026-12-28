import { useEffect, useState } from "react";
import { ArrowRight, BrainCircuit } from "lucide-react";
import { api } from "../api";
import { PillTable } from "../components/PillTable";
import { translations, type Lang } from "../i18n";
import type { OwnerOverview } from "../types";

export function OverviewPage({
  lang,
  onOpenForecast,
}: {
  lang: Lang;
  onOpenForecast: () => void;
}) {
  const t = translations[lang];
  const [data, setData] = useState<OwnerOverview | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    api
      .getOverview()
      .then((res) => {
        setData(res);
        if (res.top_products.length > 0) setSelectedId(res.top_products[0].product_id);
      })
      .catch(console.error);
  }, []);

  if (!data) return <div className="card">Loading overview...</div>;

  const selected = data.top_products.find((p) => p.product_id === selectedId) || data.top_products[0];

  return (
    <div className="workspace-split">
      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", minHeight: 0 }}>
        <div className="kpi-banner-row">
          <div className="kpi-strip">
            <div>
              <div className="kpi-label">{t.todayRevenue}</div>
              <div className="kpi-value">{data.today_revenue.toLocaleString()}</div>
              <span className="badge badge-accent" style={{ marginTop: "0.25rem" }}>ETB Today</span>
            </div>
            <div>
              <div className="kpi-label">{t.todayNetProfit}</div>
              <div className="kpi-value">{data.today_net_profit.toLocaleString()}</div>
              <span className="badge badge-accent" style={{ marginTop: "0.25rem" }}>{data.today_transactions} txns</span>
            </div>
            <div>
              <div className="kpi-label">{t.lowStock}</div>
              <div className="kpi-value">{data.low_stock_count}</div>
              <span className="badge badge-ink" style={{ marginTop: "0.25rem" }}>Items</span>
            </div>
          </div>

          <div className="accent-promo-card">
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.82rem", fontWeight: 700 }}>
              <BrainCircuit size={16} /> {t.aiReorderCenter}
            </div>
            <div style={{ fontSize: "0.8rem", opacity: 0.92 }}>
              <strong>{data.urgent_reorder_count}</strong> products need restocking for next week's demand.
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ alignSelf: "flex-start", padding: "0.35rem 0.7rem", fontSize: "0.76rem" }}
              onClick={onOpenForecast}
            >
              {t.viewAiPlan} <ArrowRight size={13} />
            </button>
          </div>
        </div>

        <h3 className="page-title" style={{ marginTop: "0.25rem" }}>{t.topProducts}</h3>
        <PillTable
          data={data.top_products}
          getRowKey={(p) => p.product_id}
          selectedKey={selected?.product_id}
          onRowClick={(p) => setSelectedId(p.product_id)}
          columns={[
            { key: "rank", header: "#", width: "0.45fr", render: (_, idx) => <strong>{idx + 1}</strong> },
            {
              key: "product",
              header: "Product",
              width: "2fr",
              render: (p) => (
                <>
                  <strong>{lang === "am" ? p.name_am : p.name_en}</strong>
                  <div className="muted-sub">{lang === "am" ? p.name_en : p.name_am}</div>
                </>
              ),
            },
            { key: "units", header: "Units Sold", width: "1fr", render: (p) => <span>{p.units_sold}</span> },
            { key: "rev", header: "Revenue", width: "1.2fr", render: (p) => <strong>{p.revenue.toLocaleString()} ETB</strong> },
          ]}
        />
      </div>

      <aside className="inspector-panel">
        <div>
          <h4 style={{ margin: "0 0 0.85rem", fontSize: "0.95rem" }}>{t.productSnapshot}</h4>
          {selected ? (
            <div style={{ display: "grid", gap: "0.85rem" }}>
              <div style={{ background: "var(--canvas)", borderRadius: "14px", padding: "1rem", textAlign: "center" }}>
                <img
                  src={`/products/sku-${String(selected.product_id).padStart(3, "0")}.svg`}
                  alt={selected.name_en}
                  style={{ width: "110px", height: "96px", objectFit: "contain" }}
                />
                <div style={{ fontWeight: 700, marginTop: "0.45rem" }}>
                  {lang === "am" ? selected.name_am : selected.name_en}
                </div>
                <div className="muted-sub">{lang === "am" ? selected.name_en : selected.name_am}</div>
              </div>
              <div style={{ display: "grid", gap: "0.45rem", fontSize: "0.84rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span className="muted-sub">Units Sold (60d)</span>
                  <strong>{selected.units_sold}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span className="muted-sub">Total Revenue</span>
                  <strong>{selected.revenue.toLocaleString()} ETB</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span className="muted-sub">Monthly Revenue</span>
                  <strong>{data.monthly_revenue.toLocaleString()} ETB</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span className="muted-sub">Monthly Net Profit</span>
                  <strong>{data.monthly_net_profit.toLocaleString()} ETB</strong>
                </div>
              </div>
            </div>
          ) : (
            <p className="muted-sub">Select a product row to inspect.</p>
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenForecast} style={{ width: "100%" }}>
          {t.openAiForecast}
        </button>
      </aside>
    </div>
  );
}
