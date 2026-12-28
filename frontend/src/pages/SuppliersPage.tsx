import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../api";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { AddSupplierModal } from "../components/modals/AddSupplierModal";
import { translations, type Lang } from "../i18n";
import type { Supplier } from "../types";

const PAGE_SIZE = 7;

export function SuppliersPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const load = async () => {
    setSuppliers(await api.getSuppliers());
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const filtered = suppliers.filter((s) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      s.name.toLowerCase().includes(q) ||
      (s.phone || "").toLowerCase().includes(q) ||
      (s.address || "").toLowerCase().includes(q)
    );
  });

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", flex: 1, minHeight: 0 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h3 className="page-title">{t.suppliersTab}</h3>
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <Search size={15} color="var(--ink-muted)" />
              <input
                className="input"
                style={{ width: 220 }}
                placeholder="Search supplier / address..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
              <Plus size={16} /> {t.addSupplier}
            </button>
          </div>
        </div>

        <PillTable
          data={paged}
          getRowKey={(s) => s.id}
          selectedKey={selectedId}
          onRowClick={(s) => setSelectedId(s.id)}
          columns={[
            { key: "id", header: "ID", width: "0.4fr", render: (s) => <span>#{s.id}</span> },
            { key: "name", header: t.colSupplier, width: "1.6fr", render: (s) => <strong>{s.name}</strong> },
            { key: "phone", header: t.colPhone, width: "1.1fr", render: (s) => <span>{s.phone || "-"}</span> },
            { key: "email", header: t.colEmail, width: "1.1fr", render: (s) => <span>{s.email || "-"}</span> },
            { key: "address", header: t.colAddress, width: "1.4fr", render: (s) => <span className="muted-sub">{s.address || "-"}</span> },
          ]}
        />

        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {showAdd && <AddSupplierModal lang={lang} onClose={() => setShowAdd(false)} onCreated={load} />}
    </>
  );
}
