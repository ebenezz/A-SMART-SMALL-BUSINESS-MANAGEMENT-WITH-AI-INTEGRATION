import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { CreateUserModal } from "../components/modals/CreateUserModal";
import { translations, type Lang } from "../i18n";
import type { User } from "../types";

const PAGE_SIZE = 8;

export function TeamPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [showCreateUser, setShowCreateUser] = useState(false);

  const load = async () => {
    setUsers(await api.getUsers());
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || u.username.toLowerCase().includes(q) || u.full_name.toLowerCase().includes(q);
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.teamTab}</h3>
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <Search size={15} color="var(--ink-muted)" />
              <input
                className="input"
                style={{ width: 200 }}
                placeholder="Search name / username..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div style={{ width: 175 }}>
              <CustomSelect
                value={roleFilter}
                onChange={(v) => {
                  setRoleFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: "All Roles" },
                  { value: "owner", label: "Owner" },
                  { value: "inventory_manager", label: "Inventory Manager" },
                  { value: "cashier", label: "Cashier" },
                ]}
              />
            </div>
            <button className="btn btn-primary" onClick={() => setShowCreateUser(true)}>
              <Plus size={15} /> Add Staff
            </button>
          </div>
        </div>

        <div style={{ overflow: "auto", flex: 1 }}>
          <table className="table">
            <thead>
              <tr><th>ID</th><th>Username</th><th>Full Name</th><th>Role</th><th>{t.status}</th><th>Action</th></tr>
            </thead>
            <tbody>
              {paged.map((u) => (
                <tr key={u.id}>
                  <td>{u.id}</td>
                  <td>{u.username}</td>
                  <td>{u.full_name}</td>
                  <td><span className="badge badge-ink">{u.role.replace("_", " ")}</span></td>
                  <td><span className="badge badge-accent">{u.is_active ? "Active" : "Inactive"}</span></td>
                  <td>
                    {u.role !== "owner" && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={async () => {
                          await api.toggleUserActive(u.id);
                          await load();
                        }}
                      >
                        {u.is_active ? "Deactivate" : "Activate"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {showCreateUser && (
        <CreateUserModal lang={lang} onClose={() => setShowCreateUser(false)} onCreated={load} />
      )}
    </>
  );
}
