import { useEffect, useState } from "react";
import { Download, Plus } from "lucide-react";
import { api, downloadWithAuth } from "../api";
import { AddExpenseModal } from "../components/modals/AddExpenseModal";
import { translations, type Lang } from "../i18n";
import type { Expense, PnLReport } from "../types";

function RevenueTrendChart({ trend, title }: { trend: PnLReport["daily_trend"]; title: string }) {
  const recent = trend.slice(-14);
  const maxRev = Math.max(1, ...recent.map((x) => x.revenue));
  return (
    <div className="card">
      <h4 style={{ margin: "0 0 0.75rem", fontSize: "0.94rem" }}>{title}</h4>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "6px", height: "130px", padding: "0.5rem 0", borderBottom: "1px solid var(--ink-subtle)" }}>
        {recent.map((d, idx) => {
          const hRev = Math.max(8, Math.round((d.revenue / maxRev) * 100));
          const hProf = Math.max(4, Math.round((Math.max(0, d.gross_profit) / maxRev) * 100));
          return (
            <div key={d.date} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "3px" }} title={`${d.date}: Rev ${d.revenue} ETB | Profit ${d.gross_profit} ETB`}>
              <div style={{ width: "100%", display: "flex", alignItems: "flex-end", gap: "2px", height: "105px" }}>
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
  const [subTab, setSubTab] = useState<"pnl" | "expenses">("pnl");
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("monthly");
  const [pnl, setPnl] = useState<PnLReport | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [showExpenseModal, setShowExpenseModal] = useState(false);

  const load = async (p = period) => {
    const [pnlRes, expRes] = await Promise.all([api.getPnL(p), api.getExpenses()]);
    setPnl(pnlRes);
    setExpenses(expRes);
  };

  useEffect(() => {
    load(period).catch(console.error);
  }, [period]);

  if (!pnl) return <div className="card">Loading financial reports...</div>;

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: "1rem", flex: 1, minHeight: 0 }}>
        <div className="card">
          <div className="page-header" style={{ marginBottom: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
              <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.financeTitle}</h3>
              <div className="subtabs">
                <button type="button" className={`subtab-btn ${subTab === "pnl" ? "active" : ""}`} onClick={() => setSubTab("pnl")}>
                  Profit & Loss
                </button>
                <button type="button" className={`subtab-btn ${subTab === "expenses" ? "active" : ""}`} onClick={() => setSubTab("expenses")}>
                  {t.expenses} ({expenses.length})
                </button>
              </div>
            </div>

            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {subTab === "pnl" ? (
                <>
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
                </>
              ) : (
                <button className="btn btn-primary" onClick={() => setShowExpenseModal(true)}>
                  <Plus size={15} /> {t.logExpense}
                </button>
              )}
            </div>
          </div>
        </div>

        {subTab === "pnl" ? (
          <>
            <div className="kpi-grid">
              <div className="kpi-card"><div className="kpi-label">{t.revenue}</div><div className="kpi-value">{pnl.revenue.toLocaleString()} ETB</div></div>
              <div className="kpi-card"><div className="kpi-label">{t.cogs}</div><div className="kpi-value">{pnl.cogs.toLocaleString()} ETB</div></div>
              <div className="kpi-card"><div className="kpi-label">{t.grossProfit}</div><div className="kpi-value">{pnl.gross_profit.toLocaleString()} ETB</div></div>
              <div className="kpi-card"><div className="kpi-label">{t.expenses}</div><div className="kpi-value">{pnl.total_expenses.toLocaleString()} ETB</div></div>
              <div className="kpi-card is-accent"><div className="kpi-label">{t.netProfit}</div><div className="kpi-value">{pnl.net_profit.toLocaleString()} ETB</div></div>
            </div>
            {pnl.daily_trend.length > 0 && <RevenueTrendChart trend={pnl.daily_trend} title={t.revenueTrend} />}
          </>
        ) : (
          <div className="card" style={{ overflow: "auto", flex: 1 }}>
            <table className="table">
              <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th></tr></thead>
              <tbody>
                {expenses.map((ex) => (
                  <tr key={ex.id}>
                    <td>{new Date(ex.expense_date).toLocaleDateString()}</td>
                    <td style={{ textTransform: "capitalize" }}>{ex.category}</td>
                    <td>{ex.description}</td>
                    <td><strong>{ex.amount.toFixed(2)} ETB</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showExpenseModal && (
        <AddExpenseModal
          lang={lang}
          onClose={() => setShowExpenseModal(false)}
          onSaved={() => load(period)}
        />
      )}
    </>
  );
}
