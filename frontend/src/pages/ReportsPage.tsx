import { useEffect, useState } from "react";
import { Check, CheckCircle2, MessageSquarePlus, ShieldAlert, XCircle } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { CreateReportModal } from "../components/modals/CreateReportModal";
import { translations, type Lang } from "../i18n";
import type { Product, StaffReport, User } from "../types";

const PAGE_SIZE = 7;

export function ReportsPage({
  lang,
  user,
  products,
  onChanged,
}: {
  lang: Lang;
  user: User;
  products: Product[];
  onChanged: () => Promise<void>;
}) {
  const t = translations[lang];
  const [reports, setReports] = useState<StaffReport[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<StaffReport | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    const data = await api.getReports(statusFilter, typeFilter);
    setReports(data);
    if (data.length > 0) {
      setSelected((prev) => (prev ? data.find((r) => r.id === prev.id) || data[0] : data[0]));
    } else {
      setSelected(null);
    }
  };

  useEffect(() => {
    load().catch(console.error);
  }, [statusFilter, typeFilter]);

  const typeLabel = (type: StaffReport["report_type"]) => {
    switch (type) {
      case "low_stock":
        return t.lowStockReport;
      case "void_request":
        return t.voidRequest;
      case "damaged_stock":
        return t.damagedStock;
      case "shift_note":
        return t.shiftNote;
      default:
        return t.generalMessage;
    }
  };

  const statusBadge = (status: StaffReport["status"]) => {
    if (status === "resolved") return "badge-ok";
    if (status === "rejected") return "badge-danger";
    if (status === "acknowledged") return "badge-warn";
    return "badge-info";
  };

  const updateStatus = async (
    status: "acknowledged" | "resolved" | "rejected",
    approveVoid = false
  ) => {
    if (!selected) return;
    setBusy(true);
    setErr(null);
    try {
      const updated = await api.updateReportStatus(selected.id, {
        status,
        resolution_note: resolutionNote.trim() || undefined,
        approve_void: approveVoid,
      });
      setResolutionNote("");
      setSelected(updated);
      await load();
      await onChanged();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to update report");
    } finally {
      setBusy(false);
    }
  };

  const canAct =
    selected &&
    selected.status !== "resolved" &&
    selected.status !== "rejected" &&
    (user.role !== "cashier" || selected.target_role === "all" || selected.target_role === "cashier");

  const paged = reports.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="workspace-split">
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", minHeight: 0 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h3 className="page-title">{t.reportsTitle}</h3>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ width: 155 }}>
              <CustomSelect
                value={typeFilter}
                onChange={(v) => {
                  setTypeFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: t.allTypes },
                  { value: "low_stock", label: t.lowStockReport },
                  { value: "void_request", label: t.voidRequest },
                  { value: "damaged_stock", label: t.damagedStock },
                  { value: "shift_note", label: t.shiftNote },
                  { value: "general", label: t.generalMessage },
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
                  { value: "open", label: "Open" },
                  { value: "acknowledged", label: "Acknowledged" },
                  { value: "resolved", label: "Resolved" },
                  { value: "rejected", label: "Rejected" },
                ]}
              />
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
              <MessageSquarePlus size={15} /> {t.newReport}
            </button>
          </div>
        </div>

        <PillTable
          data={paged}
          getRowKey={(r) => r.id}
          selectedKey={selected?.id}
          onRowClick={(r) => {
            setSelected(r);
            setErr(null);
          }}
          columns={[
            {
              key: "title",
              header: t.reportTitle,
              width: "1.6fr",
              render: (r) => (
                <>
                  <strong>{r.title}</strong>
                  <div className="muted-sub">
                    {r.sender_name} ({r.sender_role.replace("_", " ")}) → {r.target_role.replace("_", " ")}
                  </div>
                </>
              ),
            },
            {
              key: "type",
              header: t.reportType,
              width: "1fr",
              render: (r) => <span className="muted-sub">{typeLabel(r.report_type)}</span>,
            },
            {
              key: "status",
              header: t.status,
              width: "0.75fr",
              render: (r) => <span className={`badge ${statusBadge(r.status)}`}>{r.status}</span>,
            },
            {
              key: "date",
              header: t.colDate,
              width: "0.75fr",
              render: (r) => <span className="muted-sub">{new Date(r.created_at).toLocaleDateString()}</span>,
            },
          ]}
        />

        <Pagination page={page} totalItems={reports.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      <div className="detail-card">
        {selected ? (
          <div className="stack" style={{ gap: "0.85rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
              <div>
                <span className={`badge ${statusBadge(selected.status)}`} style={{ marginBottom: "0.35rem" }}>
                  {selected.status}
                </span>
                <h3 style={{ margin: 0, fontSize: "1.05rem" }}>{selected.title}</h3>
                <div className="muted-sub">
                  {selected.sender_name} • {new Date(selected.created_at).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="info-box">
              <div style={{ fontSize: "0.82rem", color: "var(--ink-muted)", marginBottom: "0.25rem" }}>
                {typeLabel(selected.report_type)} • → {selected.target_role.replace("_", " ")}
              </div>
              <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "0.92rem" }}>{selected.message}</p>
            </div>

            {selected.product_name && (
              <div className="muted-sub">
                <strong>{t.colProduct}:</strong> {selected.product_name}
              </div>
            )}
            {selected.receipt_no && (
              <div className="muted-sub">
                <strong>{t.colReceipt}:</strong> {selected.receipt_no}
              </div>
            )}

            {selected.resolution_note && (
              <div className="info-box" style={{ background: "rgba(179, 207, 200, 0.25)" }}>
                <div style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                  {selected.resolver_name || "Manager"}:
                </div>
                <div style={{ fontSize: "0.88rem" }}>{selected.resolution_note}</div>
              </div>
            )}

            {canAct && (
              <div className="stack" style={{ gap: "0.5rem", marginTop: "0.25rem" }}>
                <input
                  className="input"
                  placeholder={t.resolutionNote}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                />
                {err && <div className="error-text">{err}</div>}
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                  {selected.status === "open" && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => updateStatus("acknowledged")}
                    >
                      <Check size={14} /> {t.acknowledge}
                    </button>
                  )}
                  {selected.report_type === "void_request" && selected.sale_id && user.role === "owner" ? (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={busy}
                      onClick={() => updateStatus("resolved", true)}
                    >
                      <ShieldAlert size={14} /> {t.approveAndVoid}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() => updateStatus("resolved")}
                    >
                      <CheckCircle2 size={14} /> {t.resolve}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => updateStatus("rejected")}
                  >
                    <XCircle size={14} /> {t.reject}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="empty-state">Select a report or send a new message to your team.</div>
        )}
      </div>

      {showCreate && (
        <CreateReportModal
          lang={lang}
          products={products}
          onClose={() => setShowCreate(false)}
          onCreated={async (created) => {
            setSelected(created);
            await load();
            await onChanged();
          }}
        />
      )}
    </div>
  );
}
