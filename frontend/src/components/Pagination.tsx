import { ChevronLeft, ChevronRight } from "lucide-react";

export function Pagination({
  page,
  totalItems,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (p: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "0.85rem", borderTop: "1px solid var(--ink-subtle)", marginTop: "0.75rem", flexWrap: "wrap", gap: "0.5rem" }}>
      <span style={{ fontSize: "0.8rem", color: "var(--ink-muted)" }}>
        Showing {start}–{end} of {totalItems}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          style={{ padding: "0.35rem 0.65rem" }}
        >
          <ChevronLeft size={14} /> Prev
        </button>
        <span style={{ fontSize: "0.82rem", fontWeight: 600, padding: "0 0.35rem" }}>
          {page} / {totalPages}
        </span>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          style={{ padding: "0.35rem 0.65rem" }}
        >
          Next <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
