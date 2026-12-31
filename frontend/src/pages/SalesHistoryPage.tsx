import { useEffect, useState } from "react";
import { AlertTriangle, Printer, Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { ConfirmModal } from "../components/modals/ConfirmModal";
import { CreateReportModal } from "../components/modals/CreateReportModal";
import { translations, type Lang } from "../i18n";
import type { Sale } from "../types";

const PAGE_SIZE = 7;

export function SalesHistoryPage({
  lang,
  isOwner,
  onVoided,
  onReportCreated,
}: {
  lang: Lang;
  isOwner: boolean;
  onVoided: () => Promise<void>;
  onReportCreated?: () => Promise<void>;
}) {
  const t = translations[lang];
  const [sales, setSales] = useState<Sale[]>([]);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [requestVoidSale, setRequestVoidSale] = useState<Sale | null>(null);

  const load = async () => {
    const data = await api.getSales(200);
    setSales(data);
    if (data.length > 0) {
      setSelectedSale((prev) => (prev ? data.find((s) => s.id === prev.id) || data[0] : data[0]));
    }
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
    <div className="workspace-split">
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", minHeight: 0 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h3 className="page-title">{t.recentSales}</h3>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <Search size={14} color="var(--ink-muted)" />
              <input
                className="input"
                style={{ width: 175 }}
                placeholder="Receipt # / Cashier..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div style={{ width: 145 }}>
              <CustomSelect
                value={methodFilter}
                onChange={(v) => {
                  setMethodFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: t.allMethods },
                  { value: "cash", label: "Cash" },
                  { value: "telebirr", label: "Telebirr" },
                  { value: "bank_transfer", label: "Bank Transfer" },
                ]}
              />
            </div>
            <div style={{ width: 135 }}>
              <CustomSelect
                value={statusFilter}
                onChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: t.allStatus },
                  { value: "completed", label: "Completed" },
                  { value: "voided", label: "Voided" },
                ]}
              />
            </div>
          </div>
        </div>

        <PillTable
          data={paged}
          getRowKey={(s) => s.id}
          selectedKey={selectedSale?.id}
          onRowClick={setSelectedSale}
          columns={[
            {
              key: "receipt",
              header: t.colReceipt,
              width: "1.2fr",
              render: (s) => (
                <>
                  <strong>{s.receipt_no}</strong>
                  <div className="muted-sub">{new Date(s.created_at).toLocaleDateString()}</div>
                </>
              ),
            },
            {
              key: "cashier",
              header: t.colCashier,
              width: "1.3fr",
              render: (s) => (
                <>
                  <span>{s.cashier_name}</span>
                  <div className="muted-sub" style={{ textTransform: "capitalize" }}>{s.payment_method.replace("_", " ")}</div>
                </>
              ),
            },
            { key: "items", header: t.colItems, width: "0.7fr", render: (s) => <span>{s.items.reduce((a, b) => a + b.quantity, 0)}</span> },
            { key: "total", header: t.total, width: "1fr", render: (s) => <strong>{s.total_amount.toFixed(2)} ETB</strong> },
            {
              key: "status",
              header: t.status,
              width: "0.9fr",
              render: (s) => <span className={`badge ${s.status === "voided" ? "badge-ink" : "badge-accent"}`}>{s.status}</span>,
            },
          ]}
        />

        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      <aside className="inspector-panel">
        <div>
          <h4 style={{ margin: "0 0 0.75rem", fontSize: "0.95rem" }}>{t.orderDetails}</h4>
          {selectedSale ? (
            <div style={{ display: "grid", gap: "0.75rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
                {selectedSale.items.slice(0, 2).map((it) => (
                  <div key={it.id} style={{ background: "var(--canvas)", borderRadius: "12px", padding: "0.6rem", textAlign: "center" }}>
                    <img
                      src={`/products/sku-${String(it.product_id).padStart(3, "0")}.svg`}
                      alt={it.product_name_en}
                      style={{ width: "60px", height: "52px", objectFit: "contain" }}
                    />
                    <div style={{ fontSize: "0.74rem", fontWeight: 600, marginTop: "0.25rem" }}>
                      {lang === "am" ? it.product_name_am : it.product_name_en}
                    </div>
                    <div className="muted-sub">× {it.quantity}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: "grid", gap: "0.4rem", fontSize: "0.82rem", borderTop: "1px solid var(--ink-subtle)", paddingTop: "0.65rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted-sub">Receipt #</span><strong>{selectedSale.receipt_no}</strong></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted-sub">Payment</span><strong style={{ textTransform: "uppercase" }}>{selectedSale.payment_method}</strong></div>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span className="muted-sub">Discount</span><span>{selectedSale.discount.toFixed(2)} ETB</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem" }}><span className="muted-sub">Total Paid</span><strong style={{ color: "var(--rose)" }}>{selectedSale.total_amount.toFixed(2)} ETB</strong></div>
              </div>
            </div>
          ) : (
            <p className="muted-sub">Select a receipt row to inspect.</p>
          )}
        </div>

        {selectedSale && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
            <button type="button" className="btn btn-primary" onClick={() => globalThis.print()}>
              <Printer size={15} /> {t.printReceipt}
            </button>
            {isOwner && selectedSale.status === "completed" && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmVoid(true)}
              >
                {t.voidSale}
              </button>
            )}
            {!isOwner && selectedSale.status === "completed" && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRequestVoidSale(selectedSale)}
              >
                <AlertTriangle size={15} /> {t.requestVoid}
              </button>
            )}
          </div>
        )}
      </aside>

      {confirmVoid && selectedSale && (
        <ConfirmModal
          title={`${t.confirmVoidTitle}: ${selectedSale.receipt_no}`}
          message={t.confirmVoidMsg}
          confirmLabel={t.voidSale}
          cancelLabel={t.cancel}
          onClose={() => setConfirmVoid(false)}
          onConfirm={async () => {
            await api.voidSale(selectedSale.id);
            await load();
            await onVoided();
          }}
        />
      )}

      {requestVoidSale && (
        <CreateReportModal
          lang={lang}
          products={[]}
          initialType="void_request"
          initialTarget="owner"
          initialSaleId={requestVoidSale.id}
          initialTitle={`${t.voidRequest}: ${requestVoidSale.receipt_no}`}
          onClose={() => setRequestVoidSale(null)}
          onCreated={async () => {
            if (onReportCreated) await onReportCreated();
          }}
        />
      )}
    </div>
  );
}
