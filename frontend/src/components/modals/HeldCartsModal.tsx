import { Play, Trash2 } from "lucide-react";
import { translations, type Lang } from "../../i18n";
import type { Product } from "../../types";
import { Modal } from "../Modal";

export interface HeldCart {
  id: string;
  note: string;
  heldAt: string;
  items: { product: Product; quantity: number }[];
}

export function HeldCartsModal({
  lang,
  heldCarts,
  onResume,
  onDiscard,
  onClose,
}: {
  lang: Lang;
  heldCarts: HeldCart[];
  onResume: (id: string) => void;
  onDiscard: (id: string) => void;
  onClose: () => void;
}) {
  const t = translations[lang];

  return (
    <Modal title={t.heldCartsTitle} onClose={onClose}>
      {heldCarts.length === 0 ? (
        <div className="empty-state" style={{ padding: "1.5rem 0.5rem" }}>
          {t.noHeldCarts}
        </div>
      ) : (
        <div style={{ display: "grid", gap: "0.75rem", maxHeight: "360px", overflowY: "auto" }}>
          {heldCarts.map((hc) => {
            const count = hc.items.reduce((s, it) => s + it.quantity, 0);
            const total = hc.items.reduce((s, it) => s + it.product.selling_price * it.quantity, 0);
            return (
              <div
                key={hc.id}
                style={{
                  background: "var(--canvas)",
                  borderRadius: "10px",
                  padding: "0.75rem",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.75rem",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                    {hc.note || `Cart #${hc.id.slice(-4)}`}
                  </div>
                  <div className="muted-sub">
                    {count} items • {total.toFixed(2)} ETB • {new Date(hc.heldAt).toLocaleTimeString()}
                  </div>
                  <div className="muted-sub" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {hc.items.map((it) => `${lang === "am" ? it.product.name_am : it.product.name_en} ×${it.quantity}`).join(", ")}
                  </div>
                </div>
                <div style={{ display: "flex", gap: "0.4rem", flexShrink: 0 }}>
                  <button type="button" className="btn btn-primary" onClick={() => onResume(hc.id)}>
                    <Play size={14} /> {t.resumeCart}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    title={t.discardCart}
                    onClick={() => onDiscard(hc.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
