import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../api";
import { Pagination } from "../components/Pagination";
import { AddSupplierModal } from "../components/modals/AddSupplierModal";
import { translations, type Lang } from "../i18n";
import type { Supplier } from "../types";

const PAGE_SIZE = 8;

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
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.suppliersTab}</h3>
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

        <div style={{ overflow: "auto", flex: 1 }}>
          <table className="table">
            <thead>
              <tr><th>ID</th><th>Name</th><th>Phone</th><th>Email</th><th>Address</th></tr>
            </thead>
            <tbody>
              {paged.map((s) => (
                <tr key={s.id}>
                  <td>{s.id}</td>
                  <td><strong>{s.name}</strong></td>
                  <td>{s.phone || "-"}</td>
                  <td>{s.email || "-"}</td>
                  <td>{s.address || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {showAdd && <AddSupplierModal lang={lang} onClose={() => setShowAdd(false)} onCreated={load} />}
    </>
  );
}
