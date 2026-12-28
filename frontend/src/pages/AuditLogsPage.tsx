import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { translations, type Lang } from "../i18n";
import type { AuditLog } from "../types";

const PAGE_SIZE = 8;

export function AuditLogsPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);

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
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", flex: 1, minHeight: 0 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <h3 className="page-title">{t.auditLogsTab}</h3>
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
              options={actions.map((a) => ({ value: a, label: a === "all" ? t.allActions : a }))}
            />
          </div>
        </div>
      </div>

      <PillTable
        data={paged}
        getRowKey={(lg) => lg.id}
        selectedKey={selectedId}
        onRowClick={(lg) => setSelectedId(lg.id)}
        columns={[
          { key: "time", header: t.colTime, width: "1.2fr", render: (lg) => <span className="muted-sub">{new Date(lg.created_at).toLocaleString()}</span> },
          { key: "user", header: t.colUser, width: "0.8fr", render: (lg) => <strong>@{lg.username}</strong> },
          { key: "action", header: t.colAction, width: "1fr", render: (lg) => <span className="badge badge-ink">{lg.action}</span> },
          { key: "entity", header: t.colEntity, width: "0.8fr", render: (lg) => <span>{lg.entity_type} #{lg.entity_id ?? "-"}</span> },
          { key: "details", header: t.colDetails, width: "2fr", render: (lg) => <span>{lg.details}</span> },
        ]}
      />

      <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
}
