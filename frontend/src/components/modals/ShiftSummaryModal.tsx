import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import type { ShiftSummary } from "../../types";
import { FormField } from "../CustomUI";
import { Modal } from "../Modal";

export function ShiftSummaryModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = translations[lang];
  const [shift, setShift] = useState<ShiftSummary | null>(null);
  const [openingCash, setOpeningCash] = useState("0");
  const [closingCash, setClosingCash] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await api.getMyShift();
    setShift(data);
    if (data.active_shift && !closingCash) {
      setClosingCash(String(data.active_shift.expected_cash ?? data.active_shift.opening_cash));
    }
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const handleOpenShift = async (e: FormEvent) => {
    e.preventDefault();
    const val = Number(openingCash);
    if (Number.isNaN(val) || val < 0) {
      setErr(t.errNonNeg);
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await api.openShift(val);
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to open shift");
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (e: FormEvent) => {
    e.preventDefault();
    const val = Number(closingCash);
    if (Number.isNaN(val) || val < 0) {
      setErr(t.errNonNeg);
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await api.closeShift(val, notes.trim() || undefined);
      setNotes("");
      await load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to close shift");
    } finally {
      setBusy(false);
    }
  };

  const active = shift?.active_shift;
  const expected = active?.expected_cash ?? active?.opening_cash ?? 0;
  const liveVariance = active && closingCash !== "" && !Number.isNaN(Number(closingCash))
    ? Number(closingCash) - expected
    : null;

  return (
    <Modal title={t.myShift} onClose={onClose}>
      {!shift ? (
        <p style={{ color: "var(--ink-muted)" }}>Loading shift summary...</p>
      ) : (
        <div style={{ display: "grid", gap: "0.85rem" }}>
          <div style={{ fontSize: "0.84rem", color: "var(--ink-muted)" }}>
            {shift.cashier_name} • {shift.date}
          </div>

          <div className="kpi-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <div className="kpi-card">
              <div className="kpi-label">Transactions</div>
              <div className="kpi-value">{shift.transaction_count}</div>
            </div>
            <div className="kpi-card is-accent">
              <div className="kpi-label">{t.total}</div>
              <div className="kpi-value">{shift.total_sales.toFixed(2)} ETB</div>
            </div>
          </div>

          <table className="table">
            <thead>
              <tr><th>{t.paymentMethod}</th><th>Amount (ETB)</th></tr>
            </thead>
            <tbody>
              <tr><td>Cash</td><td><strong>{shift.by_payment_method.cash.toFixed(2)}</strong></td></tr>
              <tr><td>Telebirr</td><td><strong>{shift.by_payment_method.telebirr.toFixed(2)}</strong></td></tr>
              <tr><td>Bank Transfer</td><td><strong>{shift.by_payment_method.bank_transfer.toFixed(2)}</strong></td></tr>
            </tbody>
          </table>

          {active ? (
            <form onSubmit={handleCloseShift} style={{ display: "grid", gap: "0.65rem", borderTop: "1px solid var(--ink-subtle)", paddingTop: "0.75rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
                <span className="muted-sub">Shift Open Since {new Date(active.opened_at).toLocaleTimeString()}</span>
                <span className="badge badge-accent">Opening: {active.opening_cash.toFixed(2)} ETB</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.88rem", fontWeight: 700 }}>
                <span>Expected Cash Drawer</span>
                <span>{expected.toFixed(2)} ETB</span>
              </div>
              <FormField label="Counted Cash in Drawer (ETB)" error={err}>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={closingCash}
                  onChange={(e) => setClosingCash(e.target.value)}
                  required
                />
              </FormField>
              {liveVariance !== null && (
                <div style={{ fontSize: "0.82rem", fontWeight: 600, color: liveVariance === 0 ? "var(--accent)" : "var(--rose)" }}>
                  Variance: {liveVariance >= 0 ? `+${liveVariance.toFixed(2)}` : liveVariance.toFixed(2)} ETB{" "}
                  ({liveVariance === 0 ? "Balanced" : liveVariance > 0 ? "Over" : "Short"})
                </div>
              )}
              <input
                className="input"
                placeholder="Shift close notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "..." : "Close Shift & Reconcile"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleOpenShift} style={{ display: "grid", gap: "0.65rem", borderTop: "1px solid var(--ink-subtle)", paddingTop: "0.75rem" }}>
              {shift.last_closed_shift && (
                <div style={{ background: "var(--canvas)", padding: "0.6rem 0.75rem", borderRadius: "8px", fontSize: "0.8rem" }}>
                  Last Shift Closed ({new Date(shift.last_closed_shift.closed_at || "").toLocaleDateString()}):{" "}
                  Counted <strong>{(shift.last_closed_shift.closing_cash ?? 0).toFixed(2)} ETB</strong> • Variance{" "}
                  <strong>
                    {(shift.last_closed_shift.variance ?? 0) >= 0
                      ? `+${(shift.last_closed_shift.variance ?? 0).toFixed(2)}`
                      : (shift.last_closed_shift.variance ?? 0).toFixed(2)}{" "}
                    ETB
                  </strong>
                </div>
              )}
              <FormField label="Opening Cash Float (ETB)" error={err}>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  required
                />
              </FormField>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button type="button" className="btn btn-secondary" onClick={onClose}>Done</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? "..." : "Start Shift"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}
