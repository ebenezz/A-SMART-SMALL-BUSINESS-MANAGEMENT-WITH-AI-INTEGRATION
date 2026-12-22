import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { translations, type Lang } from "../i18n";
import type { AuditLog } from "../types";

const PAGE_SIZE = 10;

export function AuditLogsPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    api.getAuditLogs(200).then(setLogs).catch(console.error);
  }, []);

  const actions = ["all", ...Array.from(new Set(logs.map((l) => l.action)))];
  const filtered = logs.filter((lg) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      lg.username.toLowerCase().includes(q) ||
      (lg.details || "").toLowerCase().includes(q) ||
      lg.entity_type.toLowerCase().includes(q);
    const matchesAction = actionFilter === "all" || lg.action === actionFilter;
    return matchesSearch && matchesAction;
  });

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
      <div className="page-header">
        <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.auditLogsTab}</h3>
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <Search size={15} color="var(--ink-muted)" />
            <input
              className="input"
              style={{ width: 210 }}
              placeholder="Search user / details..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div style={{ width: 190 }}>
            <CustomSelect
              value={actionFilter}
              onChange={(v) => {
                setActionFilter(v);
                setPage(1);
              }}
              options={actions.map((a) => ({ value: a, label: a === "all" ? "All Actions" : a }))}
            />
          </div>
        </div>
      </div>

      <div style={{ overflow: "auto", flex: 1 }}>
        <table className="table">
          <thead>
            <tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr>
          </thead>
          <tbody>
            {paged.map((lg) => (
              <tr key={lg.id}>
                <td>{new Date(lg.created_at).toLocaleString()}</td>
                <td>{lg.username}</td>
                <td><span className="badge badge-ink">{lg.action}</span></td>
                <td>{lg.entity_type} #{lg.entity_id ?? "-"}</td>
                <td>{lg.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
}
