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

  useEffect(() => {
    api.getOverview().then(setData).catch(console.error);
  }, []);

  if (!data) return <div className="empty-state">Loading overview...</div>;

  const stats = [
    { label: t.todayRevenue, value: data.today_revenue, unit: "ETB" },
    { label: t.todayNetProfit, value: data.today_net_profit, unit: "ETB" },
    { label: "Sales today", value: data.today_transactions, unit: "" },
    { label: "Revenue this month", value: data.monthly_revenue, unit: "ETB" },
    { label: "Net profit this month", value: data.monthly_net_profit, unit: "ETB" },
  ];

  return (
    <>
      <div className="stat-row">
        {stats.map((stat) => (
          <div className="card" key={stat.label}>
            <div className="kpi-label">{stat.label}</div>
            <div className={`kpi-value ${stat.value < 0 ? "is-bad" : ""}`}>
              {stat.value.toLocaleString()} <small>{stat.unit}</small>
            </div>
          </div>
        ))}
      </div>

      <div className="split">
        <div className="stack">
          <h3 className="card-title" style={{ margin: 0 }}>{t.topProducts}</h3>
          <PillTable
            data={data.top_products}
            getRowKey={(p) => p.product_id}
            columns={[
              {
                key: "product",
                header: "Product",
                render: (p) => (
                  <>
                    <strong>{lang === "am" ? p.name_am : p.name_en}</strong>
                    <div className="muted-sub">{lang === "am" ? p.name_en : p.name_am}</div>
                  </>
                ),
              },
              { key: "units", header: "Units sold", render: (p) => p.units_sold },
              { key: "rev", header: "Revenue", render: (p) => <strong>{p.revenue.toLocaleString()} ETB</strong> },
            ]}
          />
        </div>

        <div className="card stack">
          <h3 className="card-title" style={{ margin: 0 }}>Needs attention</h3>
          <div className="line">
            <span>{t.lowStock}</span>
            <strong>{data.low_stock_count}</strong>
          </div>
          <div className="line">
            <span>To reorder this week</span>
            <strong>{data.urgent_reorder_count}</strong>
          </div>
          <button type="button" className="btn btn-primary" onClick={onOpenForecast}>
            <BrainCircuit size={15} /> {t.viewAiPlan} <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </>
  );
}
