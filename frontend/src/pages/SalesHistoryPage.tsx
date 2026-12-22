import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { ReceiptModal } from "../components/modals/ReceiptModal";
import { translations, type Lang } from "../i18n";
import type { Sale } from "../types";

const PAGE_SIZE = 8;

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
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);

  const load = async () => {
    setSales(await api.getSales(200));
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const filtered = sales.filter((s) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q || s.receipt_no.toLowerCase().includes(q) || s.cashier_name.toLowerCase().includes(q);
    const matchesMethod = methodFilter === "all" || s.payment_method === methodFilter;
    const matchesStatus = statusFilter === "all" || s.status === statusFilter;
    return matchesSearch && matchesMethod && matchesStatus;
  });

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.recentSales}</h3>
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <Search size={15} color="var(--ink-muted)" />
              <input
                className="input"
                style={{ width: 195 }}
                placeholder="Receipt # / Cashier..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div style={{ width: 155 }}>
              <CustomSelect
                value={methodFilter}
                onChange={(v) => {
                  setMethodFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Methods" },
                  { value: "cash", label: "Cash" },
                  { value: "telebirr", label: "Telebirr" },
                  { value: "bank_transfer", label: "Bank Transfer" },
                ]}
              />
            </div>
            <div style={{ width: 145 }}>
              <CustomSelect
                value={statusFilter}
                onChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Status" },
                  { value: "completed", label: "Completed" },
                  { value: "voided", label: "Voided" },
                ]}
              />
            </div>
          </div>
        </div>

        <div style={{ overflow: "auto", flex: 1 }}>
          <table className="table">
            <thead>
              <tr><th>Receipt #</th><th>Date</th><th>Cashier</th><th>Method</th><th>Items</th><th>Total (ETB)</th><th>{t.status}</th><th>Action</th></tr>
            </thead>
            <tbody>
              {paged.map((s) => (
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
        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {selectedSale && <ReceiptModal sale={selectedSale} onClose={() => setSelectedSale(null)} />}
    </>
  );
}
