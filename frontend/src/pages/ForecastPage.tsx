import { useEffect, useState } from "react";
import { BrainCircuit, PackagePlus, Search } from "lucide-react";
import { api } from "../api";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { ConfirmModal } from "../components/modals/ConfirmModal";
import { StockInModal } from "../components/modals/StockInModal";
import { translations, type Lang } from "../i18n";
import type { ForecastResponse, ProductForecast } from "../types";

const PAGE_SIZE = 10;

function getUrgencyLabel(urgency: ProductForecast["urgency"], t: (typeof translations)[Lang]): string {
  if (urgency === "reorder_now") return t.reorderNow;
  if (urgency === "watch") return t.watch;
  return t.ok;
}

function runsOutLabel(f: ProductForecast, t: (typeof translations)[Lang]): string {
  if (f.current_stock <= 0) return t.soldOut;
  if (f.days_of_stock === null) return "-";
  if (f.days_of_stock < 1) return t.runsOutToday;
  if (f.days_of_stock === 1) return t.inOneDay;
  return t.inDays.replace("{n}", String(f.days_of_stock));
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
    <div className="info-box">
      <div style={{ fontWeight: 600, fontSize: "0.82rem", marginBottom: "0.55rem" }}>
        {title}: {lang === "am" ? forecast.name_am : forecast.name_en}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "4px", height: "96px", borderBottom: "1px solid var(--ink-subtle)", paddingBottom: "4px" }}>
        {bars.map((bar, idx) => {
          const h = Math.max(5, Math.round((bar.val / maxVal) * 76));
          return (
            <div key={`${bar.pred ? "p" : "h"}-${bar.label}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "2px" }} title={`${bar.label}: ${bar.val}`}>
              <div style={{ width: "100%", height: `${h}px`, background: bar.pred ? "var(--ok)" : "var(--accent)", borderRadius: "3px 3px 0 0" }} />
              <span style={{ fontSize: "0.56rem", color: "var(--ink-muted)" }}>{idx % 4 === 0 ? bar.label : "\u00a0"}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: "0.85rem", fontSize: "0.7rem", marginTop: "0.45rem", color: "var(--ink-muted)" }}>
        <span style={{ color: "var(--accent)", fontWeight: 600 }}>■ {translations[lang].legendSold}</span>
        <span style={{ color: "var(--ok)", fontWeight: 600 }}>■ {translations[lang].legendForecast}</span>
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
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  if (!forecastData) return <div className="empty-state">Loading AI forecasts...</div>;

  const selectedForecast = forecastData.forecasts.find((f) => f.product_id === selectedId);

  const alerts = forecastData.forecasts.filter((f) => {
    if (f.suggested_reorder_qty <= 0) return false;
    const q = search.trim().toLowerCase();
    return !q || f.name_en.toLowerCase().includes(q) || f.name_am.includes(q) || f.sku.toLowerCase().includes(q);
  });
  const pagedAlerts = alerts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div className="stat-row">
        <div className="card"><div className="kpi-label">{t.reorderNowCount}</div><div className="kpi-value">{forecastData.summary.reorder_now_count}</div></div>
        <div className="card"><div className="kpi-label">{t.watchCount}</div><div className="kpi-value">{forecastData.summary.watch_count}</div></div>
        <div className="card"><div className="kpi-label">{t.avgMae}</div><div className="kpi-value">{forecastData.summary.typical_weekly_miss ?? "-"}</div></div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <Search size={15} />
          <input
            className="input"
            placeholder={t.searchPlaceholder}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <span className="spacer" />
        <span className="muted-sub">
          {forecastData.model_info?.method === "random_forest" ? t.forecastFromModel : t.forecastFromAverage}
        </span>
        <button type="button" className="btn btn-secondary" disabled={retraining} onClick={() => setConfirmRetrain(true)}>
          <BrainCircuit size={15} /> {retraining ? t.retraining : t.retrainModel}
        </button>
      </div>

      <PillTable
        data={pagedAlerts}
        getRowKey={(f) => f.product_id}
        selectedKey={selectedId}
        onRowClick={(f) => setSelectedId(f.product_id)}
        emptyText="All products are sufficiently stocked for next week."
        columns={[
          {
            key: "product",
            header: t.colProduct,
            render: (f) => (
              <>
                <strong>{lang === "am" ? f.name_am : f.name_en}</strong>
                <div className="muted-sub">{f.sku}</div>
              </>
            ),
          },
          { key: "stock", header: t.colStock, render: (f) => <>{f.current_stock} {f.unit}</> },
          { key: "runsOut", header: t.runsOut, render: (f) => <strong>{runsOutLabel(f, t)}</strong> },
          { key: "demand", header: t.predictedDemand, render: (f) => <>{f.predicted_weekly_demand} {f.unit}</> },
          { key: "reorder", header: t.suggestedReorder, render: (f) => <strong>{t.orderAdvice.replace("{q}", `${f.suggested_reorder_qty} ${f.unit}`)}</strong> },
          {
            key: "status",
            header: t.status,
            render: (f) => (
              <span className={`badge ${f.urgency === "reorder_now" ? "badge-danger" : f.urgency === "watch" ? "badge-warn" : "badge-ok"}`}>
                {getUrgencyLabel(f.urgency, t)}
              </span>
            ),
          },
        ]}
      />

      <Pagination page={page} totalItems={alerts.length} pageSize={PAGE_SIZE} onPageChange={setPage} />

      {selectedForecast && (
        <Modal side title={lang === "am" ? selectedForecast.name_am : selectedForecast.name_en} onClose={() => setSelectedId(null)}>
          <div className="stack">
            <div className="line"><span>{t.runsOut}</span><strong>{runsOutLabel(selectedForecast, t)}</strong></div>
            <DemandPreviewChart forecast={selectedForecast} lang={lang} title={t.trendPreview} />
            <div className="line"><span>{t.currentStock}</span><strong>{selectedForecast.current_stock} {selectedForecast.unit}</strong></div>
            <div className="line"><span>{t.predictedDemand}</span><strong>{selectedForecast.predicted_weekly_demand} {selectedForecast.unit}</strong></div>
            <div className="line"><span>{t.safetyStock}</span><span>{selectedForecast.safety_stock} {selectedForecast.unit}</span></div>
            <div className="line"><span>{t.suggestedReorder}</span><strong>{selectedForecast.suggested_reorder_qty} {selectedForecast.unit}</strong></div>
            {selectedForecast.suggested_reorder_qty > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setRestockTarget(selectedForecast);
                  setSelectedId(null);
                }}
              >
                <PackagePlus size={15} /> {t.restockSuggested} ({selectedForecast.suggested_reorder_qty})
              </button>
            )}
          </div>
        </Modal>
      )}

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
    </>
  );
}
