import { useEffect, useState } from "react";
import { api } from "../api";
import { ReceiptModal } from "../components/modals/ReceiptModal";
import { translations, type Lang } from "../i18n";
import type { Sale } from "../types";

export function SalesHistoryPage({
  lang,
  isOwner,
  onVoided,
}: {
  lang: Lang;
  isOwner: boolean;
  onVoided: () => Promise<void>;
}) {
  const t = translations[lang];
  const [sales, setSales] = useState<Sale[]>([]);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const load = async () => {
    setSales(await api.getSales(50));
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.recentSales}</h3>
        </div>
        <div style={{ overflow: "auto", flex: 1 }}>
          <table className="table">
            <thead>
              <tr><th>Receipt #</th><th>Date</th><th>Cashier</th><th>Method</th><th>Items</th><th>Total (ETB)</th><th>{t.status}</th><th>Action</th></tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td>{s.receipt_no}</td>
                  <td>{new Date(s.created_at).toLocaleString()}</td>
                  <td>{s.cashier_name}</td>
                  <td style={{ textTransform: "capitalize" }}>{s.payment_method.replace("_", " ")}</td>
                  <td>{s.items.reduce((a, b) => a + b.quantity, 0)}</td>
                  <td><strong>{s.total_amount.toFixed(2)}</strong></td>
                  <td><span className={`badge ${s.status === "voided" ? "badge-ink" : "badge-accent"}`}>{s.status}</span></td>
                  <td style={{ display: "flex", gap: "0.4rem" }}>
                    <button className="btn btn-secondary" onClick={() => setSelectedSale(s)}>Receipt</button>
                    {isOwner && s.status === "completed" && (
                      <button
                        className="btn btn-secondary"
                        onClick={async () => {
                          await api.voidSale(s.id);
                          await load();
                          await onVoided();
                        }}
                      >
                        {t.voidSale}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedSale && <ReceiptModal sale={selectedSale} onClose={() => setSelectedSale(null)} />}
    </>
  );
}
