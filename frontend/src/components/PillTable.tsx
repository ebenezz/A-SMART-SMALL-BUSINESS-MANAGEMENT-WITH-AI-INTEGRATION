import React from "react";

export interface PillColumn<T> {
  key: string;
  header: string;
  width?: string;
  render: (row: T, index: number) => React.ReactNode;
}

/** The one data table used across the app. Rows become stacked cards on phones. */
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
  return (
    <div className="data-card">
      {data.length === 0 ? (
        <div className="empty-state">{emptyText}</div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => {
              const key = getRowKey(row);
              return (
                <tr
                  key={key}
                  className={`${onRowClick ? "is-clickable" : ""} ${key === selectedKey ? "is-selected" : ""}`}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === "Enter" && e.target === e.currentTarget) onRowClick(row);
                        }
                      : undefined
                  }
                >
                  {columns.map((col) => (
                    <td key={col.key} data-label={col.header}>
                      <div>{col.render(row, idx)}</div>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
