import { useEffect, useState } from "react";
import { BrainCircuit, PackagePlus } from "lucide-react";
import { api } from "../api";
import { StockInModal } from "../components/modals/StockInModal";
import { translations, type Lang } from "../i18n";
import type { ForecastResponse, ProductForecast } from "../types";

function getUrgencyLabel(urgency: ProductForecast["urgency"], t: (typeof translations)[Lang]): string {
  if (urgency === "reorder_now") return t.reorderNow;
  if (urgency === "watch") return t.watch;
  return t.ok;
}

function DemandPreviewChart({
  forecast,
  lang,
  title,
}: {
  forecast: ProductForecast;
  lang: Lang;
  title: string;
}) {
  const bars = [
    ...forecast.recent_14_days.map((d) => ({ label: d.date.slice(5), val: d.actual, pred: false })),
    ...forecast.next_7_days.map((d) => ({ label: d.date.slice(5), val: d.predicted, pred: true })),
  ];
  const maxVal = Math.max(1, ...bars.map((a) => a.val));
  return (
    <div className="card">
      <div style={{ fontWeight: 600, fontSize: "0.92rem", marginBottom: "0.75rem" }}>
        {title}: {lang === "am" ? forecast.name_am : forecast.name_en}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", height: "120px", padding: "0.5rem 0", borderBottom: "1px solid var(--ink-subtle)" }}>
        {bars.map((bar, idx) => {
          const h = Math.max(6, Math.round((bar.val / maxVal) * 92));
          return (
            <div key={`${bar.pred ? "p" : "h"}-${bar.label}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }} title={`${bar.label}: ${bar.val}`}>
              <div
                style={{
                  width: "100%",
                  height: `${h}px`,
                  background: bar.pred ? "var(--accent)" : "rgba(15, 23, 42, 0.22)",
                  borderRadius: "4px 4px 0 0",
                }}
              />
              <span style={{ fontSize: "0.65rem", color: "var(--ink-muted)" }}>{idx % 3 === 0 ? bar.label : ""}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: "1.25rem", fontSize: "0.78rem", marginTop: "0.55rem", color: "var(--ink-muted)" }}>
        <span>■ Historical Daily Sales</span>
        <span style={{ color: "var(--accent)", fontWeight: 600 }}>■ AI Predicted Next 7 Days</span>
      </div>
    </div>
  );
}

export function ForecastPage({ lang, onRestocked }: { lang: Lang; onRestocked?: () => Promise<void> }) {
  const t = translations[lang];
  const [forecastData, setForecastData] = useState<ForecastResponse | null>(null);
  const [selectedForecast, setSelectedForecast] = useState<ProductForecast | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [restockTarget, setRestockTarget] = useState<ProductForecast | null>(null);

  const load = async () => {
    const data = await api.getWeeklyForecast();
    setForecastData(data);
    if (data.forecasts.length > 0) {
      setSelectedForecast((prev) => prev || data.forecasts[0]);
    }
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  if (!forecastData) return <div className="card">Loading AI forecasts...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem", flex: 1, minHeight: 0 }}>
      <div className="card">
        <div className="page-header" style={{ marginBottom: "1rem" }}>
          <div>
            <h3 className="page-title" style={{ fontSize: "1.12rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <BrainCircuit size={20} color="var(--accent)" /> {t.forecastTitle}
            </h3>
            {forecastData.model_info && (
              <p className="page-subtitle">
                Model: <strong>{forecastData.model_info.algorithm}</strong> • Train: {forecastData.model_info.train_samples} rows • Holdout MAE: <strong>{forecastData.model_info.test_mae}</strong> (Baseline MA: {forecastData.model_info.baseline_ma_mae})
              </p>
            )}
          </div>
          <button
            className="btn btn-primary"
            disabled={retraining}
            onClick={async () => {
              setRetraining(true);
              try {
                await api.retrainForecast();
                await load();
              } finally {
                setRetraining(false);
              }
            }}
          >
            <BrainCircuit size={15} /> {retraining ? t.retraining : t.retrainModel}
          </button>
        </div>
        <div className="kpi-grid">
          <div className="kpi-card is-accent"><div className="kpi-label">{t.reorderNowCount}</div><div className="kpi-value">{forecastData.summary.reorder_now_count}</div></div>
          <div className="kpi-card"><div className="kpi-label">{t.watchCount}</div><div className="kpi-value">{forecastData.summary.watch_count}</div></div>
          <div className="kpi-card"><div className="kpi-label">{t.avgMae}</div><div className="kpi-value">{forecastData.summary.avg_mae} /day</div></div>
          <div className="kpi-card"><div className="kpi-label">{t.avgMape}</div><div className="kpi-value">{forecastData.summary.avg_mape}%</div></div>
        </div>
      </div>

      {selectedForecast && <DemandPreviewChart forecast={selectedForecast} lang={lang} title={t.trendPreview} />}

      <div className="card" style={{ overflow: "auto", flex: 1 }}>
        <table className="table">
          <thead>
            <tr><th>Product</th><th>{t.currentStock}</th><th>{t.predictedDemand}</th><th>{t.safetyStock}</th><th>{t.suggestedReorder}</th><th>MAE</th><th>{t.status}</th><th>Action</th></tr>
          </thead>
          <tbody>
            {forecastData.forecasts.map((f) => (
              <tr
                key={f.product_id}
                onClick={() => setSelectedForecast(f)}
                style={{ cursor: "pointer", background: selectedForecast?.product_id === f.product_id ? "var(--accent-soft)" : undefined }}
              >
                <td>
                  <strong>{lang === "am" ? f.name_am : f.name_en}</strong>
                  <div style={{ fontSize: "0.74rem", color: "var(--ink-muted)" }}>{f.sku} • {f.method}</div>
                </td>
                <td>{f.current_stock} {f.unit}</td>
                <td><strong>{f.predicted_weekly_demand}</strong> {f.unit}</td>
                <td>{f.safety_stock} {f.unit}</td>
                <td><strong style={{ color: f.suggested_reorder_qty > 0 ? "var(--accent)" : "var(--ink)" }}>{f.suggested_reorder_qty} {f.unit}</strong></td>
                <td>{f.mae}</td>
                <td><span className={`badge ${f.urgency === "ok" ? "badge-accent" : "badge-ink"}`}>{getUrgencyLabel(f.urgency, t)}</span></td>
                <td>
                  {f.suggested_reorder_qty > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setRestockTarget(f);
                      }}
                    >
                      <PackagePlus size={13} /> {t.restockSuggested} ({f.suggested_reorder_qty})
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {restockTarget && (
        <StockInModal
          product={{ id: restockTarget.product_id, name_en: restockTarget.name_en, name_am: restockTarget.name_am }}
          lang={lang}
          defaultQty={restockTarget.suggested_reorder_qty}
          onClose={() => setRestockTarget(null)}
          onSaved={async () => {
            await load();
            if (onRestocked) await onRestocked();
          }}
        />
      )}
    </div>
  );
}
