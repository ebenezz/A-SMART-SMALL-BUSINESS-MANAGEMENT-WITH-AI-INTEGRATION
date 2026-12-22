import { useEffect, useState } from "react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import type { ShiftSummary } from "../../types";
import { Modal } from "../Modal";

export function ShiftSummaryModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = translations[lang];
  const [shift, setShift] = useState<ShiftSummary | null>(null);

  useEffect(() => {
    api.getMyShift().then(setShift).catch(console.error);
  }, []);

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
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
