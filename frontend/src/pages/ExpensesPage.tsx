import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { AddExpenseModal } from "../components/modals/AddExpenseModal";
import { translations, type Lang } from "../i18n";
import type { Expense } from "../types";

const PAGE_SIZE = 10;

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
      <div className="stack">
        <div className="toolbar">
            <div className="search-box">
              <Search size={15} />
              <input
                className="input"
                placeholder="Search description..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="filter">
              <CustomSelect
                value={catFilter}
                onChange={(v) => {
                  setCatFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: t.allCategories },
                  { value: "rent", label: "Rent" },
                  { value: "utilities", label: "Utilities" },
                  { value: "salary", label: "Salary" },
                  { value: "transport", label: "Transport" },
                  { value: "other", label: "Other" },
                ]}
              />
            </div>
            <span className="spacer" />
            <button className="btn btn-primary" onClick={() => setShowModal(true)}>
              <Plus size={15} /> {t.logExpense}
            </button>
        </div>

        <PillTable
          data={paged}
          getRowKey={(ex) => ex.id}
          columns={[
            { key: "date", header: t.colDate, width: "1fr", render: (ex) => <span>{new Date(ex.expense_date).toLocaleDateString()}</span> },
            {
              key: "cat",
              header: t.colCategory,
              width: "1fr",
              render: (ex) => <span className="badge badge-accent" style={{ textTransform: "capitalize" }}>{ex.category}</span>,
            },
            { key: "desc", header: t.colDescription, width: "2fr", render: (ex) => <strong>{ex.description}</strong> },
            { key: "amt", header: t.colAmount, width: "1fr", render: (ex) => <strong>{ex.amount.toFixed(2)} ETB</strong> },
          ]}
        />

        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {showModal && <AddExpenseModal lang={lang} onClose={() => setShowModal(false)} onSaved={load} />}
    </>
  );
}
