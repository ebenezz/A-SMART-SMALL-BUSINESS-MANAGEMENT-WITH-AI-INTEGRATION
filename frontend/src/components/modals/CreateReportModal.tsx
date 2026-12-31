import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { api } from "../../api";
import { translations, type Lang } from "../../i18n";
import type { Product, StaffReport, StaffReportTarget, StaffReportType } from "../../types";
import { CustomSelect } from "../CustomUI";
import { Modal } from "../Modal";

export function CreateReportModal({
  lang,
  products,
  initialType = "general",
  initialTarget = "all",
  initialProductId = null,
  initialSaleId = null,
  initialTitle = "",
  onClose,
  onCreated,
}: {
  lang: Lang;
  products: Product[];
  initialType?: StaffReportType;
  initialTarget?: StaffReportTarget;
  initialProductId?: number | null;
  initialSaleId?: number | null;
  initialTitle?: string;
  onClose: () => void;
  onCreated: (report: StaffReport) => Promise<void> | void;
}) {
  const t = translations[lang];
  const [reportType, setReportType] = useState<StaffReportType>(initialType);
  const [targetRole, setTargetRole] = useState<StaffReportTarget>(initialTarget);
  const [title, setTitle] = useState(initialTitle);
  const [message, setMessage] = useState("");
  const [productId, setProductId] = useState<string>(initialProductId ? String(initialProductId) : "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2 || message.trim().length < 2) {
      setError(t.errRequired);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.createReport({
        report_type: reportType,
        target_role: targetRole,
        title: title.trim(),
        message: message.trim(),
        product_id: productId ? Number(productId) : null,
        sale_id: initialSaleId,
      });
      await onCreated(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send report");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={t.newReport} onClose={onClose}>
      <form onSubmit={handleSubmit} className="stack">
        <div className="form-grid-2">
          <div className="field">
            <label>{t.reportType}</label>
            <CustomSelect
              value={reportType}
              onChange={(v) => {
                const next = v as StaffReportType;
                setReportType(next);
                if (next === "void_request") setTargetRole("owner");
                if (next === "low_stock" || next === "damaged_stock") setTargetRole("inventory_manager");
              }}
              options={[
                { value: "low_stock", label: t.lowStockReport },
                { value: "void_request", label: t.voidRequest },
                { value: "damaged_stock", label: t.damagedStock },
                { value: "shift_note", label: t.shiftNote },
                { value: "general", label: t.generalMessage },
              ]}
            />
          </div>

          <div className="field">
            <label>{t.targetRole}</label>
            <CustomSelect
              value={targetRole}
              onChange={(v) => setTargetRole(v as StaffReportTarget)}
              options={[
                { value: "all", label: t.all },
                { value: "owner", label: "Owner" },
                { value: "inventory_manager", label: "Inventory Manager" },
                { value: "cashier", label: "Cashier" },
              ]}
            />
          </div>
        </div>

        {(reportType === "low_stock" || reportType === "damaged_stock") && (
          <div className="field">
            <label>{t.linkedProduct}</label>
            <CustomSelect
              value={productId}
              onChange={setProductId}
              options={[
                { value: "", label: "—" },
                ...products.map((p) => ({
                  value: String(p.id),
                  label: `${lang === "am" ? p.name_am : p.name_en} (${p.stock_qty} ${p.unit})`,
                })),
              ]}
            />
          </div>
        )}

        <div className="field">
          <label>{t.reportTitle}</label>
          <input
            className="input"
            placeholder="e.g. Shelf running low on Sugar / Void receipt"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label>{t.reportMessage}</label>
          <textarea
            className="input"
            rows={4}
            style={{ resize: "vertical", paddingTop: "0.5rem" }}
            placeholder="Describe what happened or what action is needed..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            required
          />
        </div>

        {error && <div className="error-text">{error}</div>}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.25rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Send size={15} /> {saving ? "..." : t.sendReport}
          </button>
        </div>
      </form>
    </Modal>
  );
}
