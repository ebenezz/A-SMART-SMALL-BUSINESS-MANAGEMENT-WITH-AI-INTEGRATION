import { useEffect, useState } from "react";
import { AlertTriangle, Printer, Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Modal } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { ConfirmModal } from "../components/modals/ConfirmModal";
import { CreateReportModal } from "../components/modals/CreateReportModal";
import { translations, type Lang } from "../i18n";
import type { Sale } from "../types";

const PAGE_SIZE = 10;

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
    setSelectedSale((prev) => (prev ? data.find((s) => s.id === prev.id) ?? null : null));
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
      <div className="toolbar">
        <div className="search-box">
          <Search size={15} />
          <input
            className="input"
            placeholder="Receipt # / Cashier..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <span className="spacer" />
            <div className="filter">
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
            <div className="filter">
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
              render: (s) => <span className={`badge ${s.status === "voided" ? "badge-danger" : "badge-ok"}`}>{s.status}</span>,
            },
          ]}
        />

        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />

      {selectedSale && (
        <Modal side title={`${t.orderDetails} • ${selectedSale.receipt_no}`} onClose={() => setSelectedSale(null)}>
          <div className="stack">
            <div className="muted-sub">
              {new Date(selectedSale.created_at).toLocaleString()} • {selectedSale.cashier_name}
            </div>
            <table className="table">
              <tbody>
                {selectedSale.items.map((it) => (
                  <tr key={it.id}>
                    <td>{lang === "am" ? it.product_name_am : it.product_name_en}</td>
                    <td>× {it.quantity}</td>
                    <td style={{ textAlign: "right" }}>{it.line_total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="line"><span>Payment</span><span style={{ textTransform: "capitalize" }}>{selectedSale.payment_method.replace("_", " ")}</span></div>
            <div className="line"><span>Discount</span><span>{selectedSale.discount.toFixed(2)} ETB</span></div>
            <div className="line"><span>Total paid</span><strong>{selectedSale.total_amount.toFixed(2)} ETB</strong></div>

            <button type="button" className="btn btn-primary" onClick={() => globalThis.print()}>
              <Printer size={15} /> {t.printReceipt}
            </button>
            {isOwner && selectedSale.status === "completed" && (
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmVoid(true)}>
                {t.voidSale}
              </button>
            )}
            {!isOwner && selectedSale.status === "completed" && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setRequestVoidSale(selectedSale);
                  setSelectedSale(null);
                }}
              >
                <AlertTriangle size={15} /> {t.requestVoid}
              </button>
            )}
          </div>
        </Modal>
      )}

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
    </>
  );
}
