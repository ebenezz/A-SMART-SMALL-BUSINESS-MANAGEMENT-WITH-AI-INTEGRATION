import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable } from "../components/PillTable";
import { ConfirmModal } from "../components/modals/ConfirmModal";
import { CreateUserModal } from "../components/modals/CreateUserModal";
import { translations, type Lang } from "../i18n";
import type { User } from "../types";

const PAGE_SIZE = 7;

export function TeamPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [confirmToggleUser, setConfirmToggleUser] = useState<User | null>(null);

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
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", flex: 1, minHeight: 0 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h3 className="page-title">{t.teamTab}</h3>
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
                  { value: "all", label: t.allRoles },
                  { value: "owner", label: "Owner" },
                  { value: "inventory_manager", label: "Inventory Manager" },
                  { value: "cashier", label: "Cashier" },
                ]}
              />
            </div>
            <button className="btn btn-primary" onClick={() => setShowCreateUser(true)}>
              <Plus size={15} /> {t.addStaff}
            </button>
          </div>
        </div>

        <PillTable
          data={paged}
          getRowKey={(u) => u.id}
          selectedKey={selectedId}
          onRowClick={(u) => setSelectedId(u.id)}
          columns={[
            { key: "id", header: "ID", width: "0.45fr", render: (u) => <span>#{u.id}</span> },
            {
              key: "name",
              header: t.teamMembers,
              width: "1.8fr",
              render: (u) => (
                <>
                  <strong>{u.full_name}</strong>
                  <div className="muted-sub">@{u.username}</div>
                </>
              ),
            },
            {
              key: "role",
              header: t.colRole,
              width: "1.1fr",
              render: (u) => <span className="badge badge-ink">{u.role.replace("_", " ")}</span>,
            },
            {
              key: "status",
              header: t.status,
              width: "0.8fr",
              render: (u) => <span className="badge badge-accent">{u.is_active ? t.active : t.inactive}</span>,
            },
            {
              key: "action",
              header: t.colAction,
              width: "0.9fr",
              render: (u) =>
                u.role !== "owner" ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: "0.35rem 0.65rem", fontSize: "0.78rem" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setConfirmToggleUser(u);
                    }}
                  >
                    {u.is_active ? t.deactivate : t.activate}
                  </button>
                ) : (
                  <span className="muted-sub">-</span>
                ),
            },
          ]}
        />

        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      {showCreateUser && (
        <CreateUserModal lang={lang} onClose={() => setShowCreateUser(false)} onCreated={load} />
      )}
      {confirmToggleUser && (
        <ConfirmModal
          title={t.confirmUserTitle}
          message={`${t.confirmUserMsg} (@${confirmToggleUser.username})`}
          confirmLabel={confirmToggleUser.is_active ? t.deactivate : t.activate}
          cancelLabel={t.cancel}
          onClose={() => setConfirmToggleUser(null)}
          onConfirm={async () => {
            await api.toggleUserActive(confirmToggleUser.id);
            await load();
          }}
        />
      )}
    </>
  );
}
