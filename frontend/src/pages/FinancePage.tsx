import { useEffect, useState } from "react";
import { Download, TrendingUp } from "lucide-react";
import { api, downloadWithAuth } from "../api";
import { translations, type Lang } from "../i18n";
import type { PnLReport } from "../types";

function formatShortEtb(val: number): string {
  if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return String(Math.round(val));
}

function RevenueTrendChart({
  trend,
  title,
  period,
  onPeriodChange,
  t,
}: {
  trend: PnLReport["daily_trend"];
  title: string;
  period: "daily" | "weekly" | "monthly";
  onPeriodChange: (p: "daily" | "weekly" | "monthly") => void;
  t: (typeof translations)[Lang];
}) {
  const recent = trend.slice(-14);
  const maxRev = Math.max(100, ...recent.map((x) => x.revenue));
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const hovered = recent.find((d) => d.date === hoveredDate) || recent[recent.length - 1];

  return (
    <div className="card stack">
      <div className="card-title" style={{ margin: 0 }}>
        <div>
          <h4 style={{ margin: 0, fontSize: "1rem", display: "flex", alignItems: "center", gap: "0.45rem" }}>
            <TrendingUp size={18} color="var(--accent)" /> {title}
          </h4>
          {hovered && (
            <div className="muted-sub" style={{ marginTop: "0.2rem" }}>
              {hovered.date}: <strong>{hovered.revenue.toLocaleString()} ETB</strong> rev •{" "}
              <strong style={{ color: "var(--ok)" }}>{hovered.gross_profit.toLocaleString()} ETB</strong> profit
            </div>
          )}
        </div>
        <div className="subtabs">
          {(["daily", "weekly", "monthly"] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`subtab-btn ${period === p ? "active" : ""}`}
              onClick={() => onPeriodChange(p)}
            >
              {t[p]}
            </button>
          ))}
        </div>
      </div>

      {recent.length === 0 ? (
        <div className="muted-sub" style={{ padding: "2rem 0" }}>No sales recorded in this period.</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "42px 1fr", gap: "0.5rem", alignItems: "stretch", flex: 1, minHeight: 200 }}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", fontSize: "0.68rem", color: "var(--ink-muted)", paddingBottom: "22px", textAlign: "right" }}>
            <span>{formatShortEtb(maxRev)}</span>
            <span>{formatShortEtb(maxRev / 2)}</span>
            <span>0</span>
          </div>

          <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
            <div style={{ position: "absolute", inset: "0 0 22px 0", display: "flex", flexDirection: "column", justifyContent: "space-between", pointerEvents: "none" }}>
              <div style={{ borderTop: "1px dashed var(--ink-subtle)" }} />
              <div style={{ borderTop: "1px dashed var(--ink-subtle)" }} />
              <div style={{ borderTop: "1px solid var(--ink-subtle)" }} />
            </div>

            <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "flex-end", gap: "min(8px, 0.6vw)", height: "190px", padding: "0 4px" }}>
              {recent.map((d, idx) => {
                const hRev = Math.max(6, Math.round((d.revenue / maxRev) * 165));
                const hProf = Math.max(4, Math.round((Math.max(0, d.gross_profit) / maxRev) * 165));
                const isActive = hovered?.date === d.date;
                return (
                  <div
                    key={d.date}
                    onMouseEnter={() => setHoveredDate(d.date)}
                    style={{
                      flex: 1,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "5px",
                      cursor: "pointer",
                      opacity: hoveredDate && !isActive ? 0.65 : 1,
                      transition: "opacity 0.15s",
                    }}
                  >
                    <div style={{ width: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center", gap: "3px", height: "168px" }}>
                      <div style={{ width: "42%", maxWidth: 18, height: `${hRev}px`, background: "var(--accent)", borderRadius: "5px 5px 0 0" }} />
                      <div style={{ width: "42%", maxWidth: 18, height: `${hProf}px`, background: "var(--ok)", borderRadius: "5px 5px 0 0" }} />
                    </div>
                    <span style={{ fontSize: "0.64rem", color: "var(--ink-muted)", fontWeight: isActive ? 700 : 500 }}>
                      {idx % 2 === 0 ? d.date.slice(5) : "\u00a0"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: "1.25rem", fontSize: "0.78rem", color: "var(--ink-muted)" }}>
        <span style={{ color: "var(--accent)", fontWeight: 600 }}>■ {t.revenue}</span>
        <span style={{ color: "var(--ok)", fontWeight: 600 }}>■ {t.grossProfit}</span>
      </div>
    </div>
  );
}

export function FinancePage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [pnl, setPnl] = useState<PnLReport | null>(null);

  useEffect(() => {
    api.getPnL(period).then(setPnl).catch(console.error);
  }, [period]);

  if (!pnl) return <div className="empty-state">Loading financial reports...</div>;

  const marginPct = pnl.revenue > 0 ? ((pnl.net_profit / pnl.revenue) * 100).toFixed(1) : "0.0";
  const breakdownEntries = Object.entries(pnl.expense_breakdown).sort((a, b) => b[1] - a[1]);
  const maxExp = Math.max(1, ...breakdownEntries.map(([, amt]) => amt));

  const stats = [
    { label: t.revenue, value: pnl.revenue },
    { label: t.cogs, value: pnl.cogs },
    { label: t.grossProfit, value: pnl.gross_profit },
    { label: t.expenses, value: pnl.total_expenses },
    { label: t.netProfit, value: pnl.net_profit },
  ];

  return (
    <>
      <div className="toolbar">
        <span className="muted-sub">
          {pnl.start_date} → {pnl.end_date} • {pnl.transaction_count} transactions • margin {marginPct}%
        </span>
        <span className="spacer" />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => downloadWithAuth(`/api/finance/export/pdf?period=${period}`, `pnl_${period}.pdf`)}
        >
          <Download size={15} /> {t.downloadPdf}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => downloadWithAuth(`/api/finance/export/csv?period=${period}`, `pnl_${period}.csv`)}
        >
          <Download size={15} /> {t.downloadCsv}
        </button>
      </div>

      <div className="stat-row">
        {stats.map((stat) => (
          <div className="card" key={stat.label}>
            <div className="kpi-label">{stat.label}</div>
            <div className={`kpi-value ${stat.value < 0 ? "is-bad" : ""}`}>
              {stat.value.toLocaleString()} <small>ETB</small>
            </div>
          </div>
        ))}
      </div>

      <div className="split">
        <RevenueTrendChart
          trend={pnl.daily_trend}
          title={t.revenueTrend}
          period={period}
          onPeriodChange={setPeriod}
          t={t}
        />

        <div className="card stack">
          <h3 className="card-title" style={{ margin: 0 }}>{t.expenses}</h3>
          {breakdownEntries.length === 0 ? (
            <p className="muted-sub">No operating expenses in this period.</p>
          ) : (
            breakdownEntries.map(([cat, amt]) => (
              <div key={cat} className="stack" style={{ gap: "0.25rem" }}>
                <div className="line">
                  <span style={{ textTransform: "capitalize" }}>{cat}</span>
                  <strong>{amt.toLocaleString()} ETB</strong>
                </div>
                <div className="meter">
                  <i style={{ width: `${Math.round((amt / maxExp) * 100)}%` }} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
