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
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem", flex: 1, minHeight: 0 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h4 style={{ margin: 0, fontSize: "1rem", display: "flex", alignItems: "center", gap: "0.45rem" }}>
            <TrendingUp size={18} color="var(--rose)" /> {title}
          </h4>
          {hovered && (
            <div className="muted-sub" style={{ marginTop: "0.2rem" }}>
              {hovered.date}: <strong>{hovered.revenue.toLocaleString()} ETB</strong> rev •{" "}
              <strong style={{ color: "var(--rose)" }}>{hovered.gross_profit.toLocaleString()} ETB</strong> profit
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

            <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "flex-end", gap: "8px", height: "190px", padding: "0 4px" }}>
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
                      <div style={{ width: "42%", maxWidth: 18, height: `${hRev}px`, background: "var(--ink)", borderRadius: "5px 5px 0 0" }} />
                      <div style={{ width: "42%", maxWidth: 18, height: `${hProf}px`, background: "var(--rose)", borderRadius: "5px 5px 0 0" }} />
                    </div>
                    <span style={{ fontSize: "0.64rem", color: "var(--ink-muted)", fontWeight: isActive ? 700 : 500 }}>
                      {idx % 2 === 0 ? d.date.slice(5) : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: "1.25rem", fontSize: "0.78rem", color: "var(--ink-muted)" }}>
        <span style={{ color: "var(--ink)", fontWeight: 600 }}>■ {t.revenue}</span>
        <span style={{ color: "var(--rose)", fontWeight: 600 }}>■ {t.grossProfit}</span>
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

  if (!pnl) return <div className="card">Loading financial reports...</div>;

  const marginPct = pnl.revenue > 0 ? ((pnl.net_profit / pnl.revenue) * 100).toFixed(1) : "0.0";
  const breakdownEntries = Object.entries(pnl.expense_breakdown).sort((a, b) => b[1] - a[1]);
  const maxExp = Math.max(1, ...breakdownEntries.map(([, amt]) => amt));

  return (
    <div className="workspace-split">
      <div style={{ display: "flex", flexDirection: "column", gap: "1rem", minHeight: 0 }}>
        <div className="kpi-banner-row">
          <div className="kpi-strip">
            <div>
              <div className="kpi-label">{t.revenue}</div>
              <div className="kpi-value">{pnl.revenue.toLocaleString()}</div>
              <span className="badge badge-accent" style={{ marginTop: "0.25rem" }}>ETB</span>
            </div>
            <div>
              <div className="kpi-label">{t.cogs}</div>
              <div className="kpi-value">{pnl.cogs.toLocaleString()}</div>
              <span className="badge badge-accent" style={{ marginTop: "0.25rem" }}>ETB</span>
            </div>
            <div>
              <div className="kpi-label">{t.grossProfit}</div>
              <div className="kpi-value">{pnl.gross_profit.toLocaleString()}</div>
              <span className="badge badge-accent" style={{ marginTop: "0.25rem" }}>ETB</span>
            </div>
            <div>
              <div className="kpi-label">{t.expenses}</div>
              <div className="kpi-value">{pnl.total_expenses.toLocaleString()}</div>
              <span className="badge badge-ink" style={{ marginTop: "0.25rem" }}>ETB</span>
            </div>
          </div>

          <div className="accent-promo-card">
            <div style={{ fontSize: "0.78rem", fontWeight: 700, opacity: 0.9 }}>{t.netProfit}</div>
            <div style={{ fontSize: "1.65rem", fontWeight: 800, letterSpacing: "-0.02em" }}>
              {pnl.net_profit.toLocaleString()} ETB
            </div>
            <div style={{ fontSize: "0.76rem", opacity: 0.9 }}>
              Margin: <strong>{marginPct}%</strong> • {pnl.transaction_count} txns
            </div>
          </div>
        </div>

        <RevenueTrendChart
          trend={pnl.daily_trend}
          title={t.revenueTrend}
          period={period}
          onPeriodChange={setPeriod}
          t={t}
        />
      </div>

      <aside className="inspector-panel">
        <div style={{ display: "grid", gap: "1rem" }}>
          <div>
            <h4 style={{ margin: "0 0 0.25rem", fontSize: "0.95rem" }}>{t.expenses}</h4>
            <p className="muted-sub" style={{ margin: 0 }}>
              {pnl.start_date} → {pnl.end_date}
            </p>
          </div>

          {breakdownEntries.length === 0 ? (
            <p className="muted-sub">No operating expenses in this period.</p>
          ) : (
            <div style={{ display: "grid", gap: "0.7rem" }}>
              {breakdownEntries.map(([cat, amt]) => (
                <div key={cat} style={{ display: "grid", gap: "0.25rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
                    <span style={{ textTransform: "capitalize", fontWeight: 600 }}>{cat}</span>
                    <strong>{amt.toLocaleString()} ETB</strong>
                  </div>
                  <div style={{ height: 7, borderRadius: 999, background: "var(--canvas)", overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${Math.round((amt / maxExp) * 100)}%`,
                        height: "100%",
                        background: "var(--ink)",
                        borderRadius: 999,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "grid", gap: "0.5rem" }}>
          <button
            type="button"
            className="btn btn-primary"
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
      </aside>
    </div>
  );
}
