import { useEffect, useState } from "react";
import { api } from "../api";
import { translations, type Lang } from "../i18n";
import type { OwnerOverview } from "../types";

export function OverviewPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [data, setData] = useState<OwnerOverview | null>(null);

  useEffect(() => {
    api.getOverview().then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="card">Loading overview...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem", flex: 1, minHeight: 0 }}>
      <div className="card">
        <h3 className="page-title" style={{ fontSize: "1.15rem", marginBottom: "1rem" }}>{t.overviewTab}</h3>
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">{t.todayRevenue}</div>
            <div className="kpi-value">{data.today_revenue.toLocaleString()} ETB</div>
          </div>
          <div className="kpi-card is-accent">
            <div className="kpi-label">{t.todayNetProfit}</div>
            <div className="kpi-value">{data.today_net_profit.toLocaleString()} ETB</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t.lowStock}</div>
            <div className="kpi-value">{data.low_stock_count}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t.reorderNowCount}</div>
            <div className="kpi-value" style={{ color: "var(--rose)" }}>{data.urgent_reorder_count}</div>
          </div>
        </div>
      </div>

      <div className="card" style={{ overflow: "auto", flex: 1 }}>
        <h4 style={{ margin: "0 0 0.85rem", fontSize: "0.98rem" }}>{t.topProducts}</h4>
        <table className="table">
          <thead>
            <tr><th>#</th><th>Product</th><th>Units Sold</th><th>Revenue (ETB)</th></tr>
          </thead>
          <tbody>
            {data.top_products.map((p, idx) => (
              <tr key={p.product_id}>
                <td>{idx + 1}</td>
                <td>
                  <strong>{lang === "am" ? p.name_am : p.name_en}</strong>
                  <div style={{ fontSize: "0.75rem", color: "var(--ink-muted)" }}>{lang === "am" ? p.name_en : p.name_am}</div>
                </td>
                <td>{p.units_sold}</td>
                <td><strong>{p.revenue.toLocaleString()} ETB</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
