import { useEffect, useState } from "react";
import { BrainCircuit, PackagePlus, Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { ConfirmModal } from "../components/modals/ConfirmModal";
import { StockInModal } from "../components/modals/StockInModal";
import { translations, type Lang } from "../i18n";
import type { ForecastResponse, ProductForecast } from "../types";

const PAGE_SIZE = 5;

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
    <div style={{ background: "var(--canvas)", borderRadius: "14px", padding: "0.85rem" }}>
      <div style={{ fontWeight: 600, fontSize: "0.82rem", marginBottom: "0.55rem" }}>
        {title}: {lang === "am" ? forecast.name_am : forecast.name_en}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "4px", height: "96px", borderBottom: "1px solid var(--ink-subtle)", paddingBottom: "4px" }}>
        {bars.map((bar, idx) => {
          const h = Math.max(5, Math.round((bar.val / maxVal) * 76));
          return (
            <div key={`${bar.pred ? "p" : "h"}-${bar.label}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }} title={`${bar.label}: ${bar.val}`}>
              <div style={{ width: "100%", height: `${h}px`, background: bar.pred ? "var(--rose)" : "var(--ink)", borderRadius: "3px 3px 0 0" }} />
              <span style={{ fontSize: "0.56rem", color: "var(--ink-muted)" }}>{idx % 4 === 0 ? bar.label : ""}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: "0.85rem", fontSize: "0.7rem", marginTop: "0.45rem", color: "var(--ink-muted)" }}>
        <span>■ Historical</span>
        <span style={{ color: "var(--rose)", fontWeight: 600 }}>■ AI Next 7d</span>
      </div>
    </div>
  );
}

export function ForecastPage({ lang, onRestocked }: { lang: Lang; onRestocked?: () => Promise<void> }) {
  const t = translations[lang];
  const [forecastData, setForecastData] = useState<ForecastResponse | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [retraining, setRetraining] = useState(false);
  const [confirmRetrain, setConfirmRetrain] = useState(false);
  const [restockTarget, setRestockTarget] = useState<ProductForecast | null>(null);

  const load = async () => {
    const data = await api.getWeeklyForecast();
    setForecastData(data);
    if (data.forecasts.length > 0 && selectedId === null) {
      setSelectedId(data.forecasts[0].product_id);
    }
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  if (!forecastData) return <div className="card">Loading AI forecasts...</div>;

  const selectedForecast =
    forecastData.forecasts.find((f) => f.product_id === selectedId) || forecastData.forecasts[0];

  const alerts = forecastData.forecasts.filter((f) => {
    if (f.suggested_reorder_qty <= 0) return false;
    const q = search.trim().toLowerCase();
    return !q || f.name_en.toLowerCase().includes(q) || f.name_am.includes(q) || f.sku.toLowerCase().includes(q);
  });
  const pagedAlerts = alerts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="workspace-split">
      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", minHeight: 0 }}>
        <div className="kpi-banner-row">
          <div className="kpi-strip">
            <div><div className="kpi-label">{t.reorderNowCount}</div><div className="kpi-value">{forecastData.summary.reorder_now_count}</div></div>
            <div><div className="kpi-label">{t.watchCount}</div><div className="kpi-value">{forecastData.summary.watch_count}</div></div>
            <div><div className="kpi-label">{t.avgMae}</div><div className="kpi-value">{forecastData.summary.avg_mae}</div></div>
          </div>

          <div className="accent-promo-card">
            <div style={{ fontSize: "0.8rem", fontWeight: 700 }}>
              {forecastData.model_info?.algorithm || "RandomForestRegressor"}
            </div>
            <div style={{ fontSize: "0.75rem", opacity: 0.9 }}>
              Holdout MAE: {forecastData.model_info?.test_mae ?? "-"}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={retraining}
              style={{ alignSelf: "flex-start", padding: "0.35rem 0.7rem", fontSize: "0.76rem" }}
              onClick={() => setConfirmRetrain(true)}
            >
              <BrainCircuit size={13} /> {retraining ? t.retraining : t.retrainModel}
            </button>
          </div>
        </div>

        <div className="page-header" style={{ marginBottom: 0 }}>
          <h3 className="page-title">{t.reorderAlertsOnly} ({alerts.length})</h3>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <Search size={14} color="var(--ink-muted)" />
            <input
              className="input"
              style={{ width: 200 }}
              placeholder={t.searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <PillTable
          data={pagedAlerts}
          getRowKey={(f) => f.product_id}
          selectedKey={selectedForecast?.product_id}
          onRowClick={(f) => setSelectedId(f.product_id)}
          emptyText="All products are sufficiently stocked for next week."
          columns={[
            {
              key: "product",
              header: t.colProduct,
              width: "1.8fr",
              render: (f) => (
                <>
                  <strong>{lang === "am" ? f.name_am : f.name_en}</strong>
                  <div className="muted-sub">{f.sku} • MAE {f.mae}</div>
                </>
              ),
            },
            { key: "stock", header: t.colStock, width: "0.8fr", render: (f) => <span>{f.current_stock} {f.unit}</span> },
            { key: "demand", header: t.predictedDemand, width: "0.9fr", render: (f) => <strong>{f.predicted_weekly_demand} {f.unit}</strong> },
            { key: "reorder", header: t.suggestedReorder, width: "0.9fr", render: (f) => <strong>+{f.suggested_reorder_qty} {f.unit}</strong> },
            { key: "status", header: t.status, width: "0.9fr", render: (f) => <span className="badge badge-ink">{getUrgencyLabel(f.urgency, t)}</span> },
          ]}
        />

        <Pagination page={page} totalItems={alerts.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      <aside className="inspector-panel">
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <CustomSelect
            label={t.colProduct}
            value={String(selectedForecast?.product_id ?? "")}
            onChange={(v) => setSelectedId(Number(v))}
            options={forecastData.forecasts.map((f) => ({
              value: String(f.product_id),
              label: lang === "am" ? f.name_am : f.name_en,
            }))}
          />
          {selectedForecast && (
            <>
              <DemandPreviewChart forecast={selectedForecast} lang={lang} title={t.trendPreview} />
              <div style={{ display: "grid", gap: "0.35rem", fontSize: "0.82rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted-sub">{t.currentStock}</span><strong>{selectedForecast.current_stock} {selectedForecast.unit}</strong></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted-sub">{t.predictedDemand}</span><strong>{selectedForecast.predicted_weekly_demand} {selectedForecast.unit}</strong></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted-sub">{t.safetyStock}</span><span>{selectedForecast.safety_stock} {selectedForecast.unit}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.92rem" }}><span className="muted-sub">{t.suggestedReorder}</span><strong style={{ color: "var(--rose)" }}>{selectedForecast.suggested_reorder_qty} {selectedForecast.unit}</strong></div>
              </div>
            </>
          )}
        </div>

        {selectedForecast && selectedForecast.suggested_reorder_qty > 0 && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: "100%" }}
            onClick={() => setRestockTarget(selectedForecast)}
          >
            <PackagePlus size={15} /> {t.restockSuggested} ({selectedForecast.suggested_reorder_qty})
          </button>
        )}
      </aside>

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

      {confirmRetrain && (
        <ConfirmModal
          title={t.confirmRetrainTitle}
          message={t.confirmRetrainMsg}
          confirmLabel={t.retrainModel}
          cancelLabel={t.cancel}
          onClose={() => setConfirmRetrain(false)}
          onConfirm={async () => {
            setRetraining(true);
            try {
              await api.retrainForecast();
              await load();
            } finally {
              setRetraining(false);
            }
          }}
        />
      )}
    </div>
  );
}
