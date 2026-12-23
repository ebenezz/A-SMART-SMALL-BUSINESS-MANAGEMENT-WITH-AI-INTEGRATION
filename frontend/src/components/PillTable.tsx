import React from "react";

export interface PillColumn<T> {
  key: string;
  header: string;
  width?: string;
  render: (row: T, index: number) => React.ReactNode;
}

export function PillTable<T>({
  columns,
  data,
  getRowKey,
  selectedKey,
  onRowClick,
  emptyText = "No records found.",
}: {
  columns: PillColumn<T>[];
  data: T[];
  getRowKey: (row: T) => string | number;
  selectedKey?: string | number | null;
  onRowClick?: (row: T) => void;
  emptyText?: string;
}) {
  const gridTemplateColumns = columns.map((c) => c.width || "1fr").join(" ");

  return (
    <div className="pill-table-scroll" style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div className="pill-header" style={{ gridTemplateColumns }}>
        {columns.map((col) => (
          <span key={col.key}>{col.header}</span>
        ))}
      </div>

      <div className="pill-list">
        {data.length === 0 ? (
          <div className="card" style={{ color: "var(--ink-muted)", fontSize: "0.88rem" }}>
            {emptyText}
          </div>
        ) : (
          data.map((row, idx) => {
            const key = getRowKey(row);
            const isSelected = selectedKey !== undefined && selectedKey !== null && key === selectedKey;
            return (
              <div
                key={key}
                className={`pill-row ${isSelected ? "is-selected" : ""}`}
                style={{ gridTemplateColumns, cursor: onRowClick ? "pointer" : "default" }}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((col) => (
                  <div key={col.key} className="pill-cell" data-label={col.header}>
                    {col.render(row, idx)}
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
