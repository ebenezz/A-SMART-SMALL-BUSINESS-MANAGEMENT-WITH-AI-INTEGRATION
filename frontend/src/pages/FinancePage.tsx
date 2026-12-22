import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { api, downloadWithAuth } from "../api";
import { translations, type Lang } from "../i18n";
import type { PnLReport } from "../types";

function RevenueTrendChart({ trend, title }: { trend: PnLReport["daily_trend"]; title: string }) {
  const recent = trend.slice(-14);
  const maxRev = Math.max(1, ...recent.map((x) => x.revenue));
  return (
    <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <h4 style={{ margin: "0 0 0.75rem", fontSize: "0.94rem" }}>{title}</h4>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", height: "160px", padding: "0.5rem 0", borderBottom: "1px solid var(--ink-subtle)" }}>
        {recent.map((d, idx) => {
          const hRev = Math.max(8, Math.round((d.revenue / maxRev) * 130));
          const hProf = Math.max(4, Math.round((Math.max(0, d.gross_profit) / maxRev) * 130));
          return (
            <div key={d.date} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }} title={`${d.date}: Rev ${d.revenue} ETB | Profit ${d.gross_profit} ETB`}>
              <div style={{ width: "100%", display: "flex", alignItems: "flex-end", gap: "2px", height: "135px" }}>
                <div style={{ flex: 1, height: `${hRev}px`, background: "var(--ink)", borderRadius: "3px 3px 0 0" }} />
                <div style={{ flex: 1, height: `${hProf}px`, background: "var(--accent)", borderRadius: "3px 3px 0 0" }} />
              </div>
              <span style={{ fontSize: "0.64rem", color: "var(--ink-muted)" }}>{idx % 2 === 0 ? d.date.slice(5) : ""}</span>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: "1.25rem", fontSize: "0.78rem", marginTop: "0.6rem", color: "var(--ink-muted)" }}>
        <span style={{ color: "var(--ink)", fontWeight: 600 }}>■ Revenue</span>
        <span style={{ color: "var(--accent)", fontWeight: 600 }}>■ Gross Profit</span>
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem", flex: 1, minHeight: 0 }}>
      <div className="card">
        <div className="page-header" style={{ marginBottom: "1rem" }}>
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.financeTitle}</h3>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {(["daily", "weekly", "monthly"] as const).map((p) => (
              <button key={p} className={`btn ${period === p ? "btn-primary" : "btn-secondary"}`} onClick={() => setPeriod(p)}>
                {t[p]}
              </button>
            ))}
            <button className="btn btn-ink" onClick={() => downloadWithAuth(`/api/finance/export/csv?period=${period}`, `pnl_${period}.csv`)}>
              <Download size={14} /> {t.downloadCsv}
            </button>
            <button className="btn btn-ink" onClick={() => downloadWithAuth(`/api/finance/export/pdf?period=${period}`, `pnl_${period}.pdf`)}>
              <Download size={14} /> {t.downloadPdf}
            </button>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-card"><div className="kpi-label">{t.revenue}</div><div className="kpi-value">{pnl.revenue.toLocaleString()} ETB</div></div>
          <div className="kpi-card"><div className="kpi-label">{t.cogs}</div><div className="kpi-value">{pnl.cogs.toLocaleString()} ETB</div></div>
          <div className="kpi-card"><div className="kpi-label">{t.grossProfit}</div><div className="kpi-value">{pnl.gross_profit.toLocaleString()} ETB</div></div>
          <div className="kpi-card"><div className="kpi-label">{t.expenses}</div><div className="kpi-value">{pnl.total_expenses.toLocaleString()} ETB</div></div>
          <div className="kpi-card is-accent"><div className="kpi-label">{t.netProfit}</div><div className="kpi-value">{pnl.net_profit.toLocaleString()} ETB</div></div>
        </div>
      </div>

      {pnl.daily_trend.length > 0 && <RevenueTrendChart trend={pnl.daily_trend} title={t.revenueTrend} />}
    </div>
  );
}
