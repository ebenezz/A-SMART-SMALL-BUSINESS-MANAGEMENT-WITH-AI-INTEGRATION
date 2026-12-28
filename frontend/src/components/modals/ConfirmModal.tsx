import { AlertTriangle } from "lucide-react";
import { Modal } from "../Modal";

export function ConfirmModal({
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onClose,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div style={{ display: "grid", gap: "1rem" }}>
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start", background: "var(--rose-soft)", padding: "0.85rem", borderRadius: "12px" }}>
          <AlertTriangle size={20} color="var(--rose)" style={{ flexShrink: 0, marginTop: "2px" }} />
          <p style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.5, color: "var(--ink)" }}>{message}</p>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.55rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              await onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
