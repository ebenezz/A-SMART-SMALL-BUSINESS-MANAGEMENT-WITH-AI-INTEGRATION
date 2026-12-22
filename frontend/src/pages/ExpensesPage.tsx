import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { AddExpenseModal } from "../components/modals/AddExpenseModal";
import { translations, type Lang } from "../i18n";
import type { Expense } from "../types";

const PAGE_SIZE = 8;

export function ExpensesPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);

  const load = async () => {
    setExpenses(await api.getExpenses());
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const filtered = expenses.filter((ex) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || ex.description.toLowerCase().includes(q);
    const matchesCat = catFilter === "all" || ex.category === catFilter;
    return matchesSearch && matchesCat;
  });

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.expensesTab}</h3>
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <Search size={15} color="var(--ink-muted)" />
              <input
                className="input"
                style={{ width: 210 }}
                placeholder="Search description..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div style={{ width: 165 }}>
              <CustomSelect
                value={catFilter}
                onChange={(v) => {
                  setCatFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Categories" },
                  { value: "rent", label: "Rent" },
                  { value: "utilities", label: "Utilities" },
                  { value: "salary", label: "Salary" },
                  { value: "transport", label: "Transport" },
                  { value: "other", label: "Other" },
                ]}
              />
            </div>
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              <Plus size={15} /> {t.logExpense}
            </button>
          </div>
        </div>

        <div style={{ overflow: "auto", flex: 1 }}>
          <table className="table">
            <thead>
              <tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th></tr>
            </thead>
            <tbody>
              {paged.map((ex) => (
                <tr key={ex.id}>
                  <td>{new Date(ex.expense_date).toLocaleDateString()}</td>
                  <td style={{ textTransform: "capitalize" }}>{ex.category}</td>
                  <td>{ex.description}</td>
                  <td><strong>{ex.amount.toFixed(2)} ETB</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {showModal && <AddExpenseModal lang={lang} onClose={() => setShowModal(false)} onSaved={load} />}
    </>
  );
}
