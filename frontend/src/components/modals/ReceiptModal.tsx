import type { Sale } from "../../types";
import { Modal } from "../Modal";

export function ReceiptModal({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  return (
    <Modal title={`Receipt: ${sale.receipt_no}`} onClose={onClose}>
      <p style={{ fontSize: "0.84rem", color: "var(--ink-muted)", marginTop: 0 }}>
        Payment: {sale.payment_method.toUpperCase()} • Cashier: {sale.cashier_name}
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {sale.items.map((it) => (
            <tr key={it.id}>
              <td>
                {it.product_name_en} / {it.product_name_am}
              </td>
              <td>{it.quantity}</td>
              <td>{it.line_total.toFixed(2)} ETB</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginTop: "0.85rem", textAlign: "right", fontWeight: 700, color: "var(--accent)" }}>
        Total Paid: {sale.total_amount.toFixed(2)} ETB
      </div>
      <div style={{ marginTop: "1.1rem", display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
        <button type="button" className="btn btn-secondary" onClick={() => globalThis.print()}>
          Print
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
