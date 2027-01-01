import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../api";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { AddSupplierModal } from "../components/modals/AddSupplierModal";
import { translations, type Lang } from "../i18n";
import type { Supplier } from "../types";

const PAGE_SIZE = 10;

export function SuppliersPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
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
      <div className="stack">
        <div className="toolbar">
            <div className="search-box">
              <Search size={15} />
              <input
                className="input"
                placeholder="Search supplier / address..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <span className="spacer" />
            <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
              <Plus size={16} /> {t.addSupplier}
            </button>
        </div>

        <PillTable
          data={paged}
          getRowKey={(s) => s.id}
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
