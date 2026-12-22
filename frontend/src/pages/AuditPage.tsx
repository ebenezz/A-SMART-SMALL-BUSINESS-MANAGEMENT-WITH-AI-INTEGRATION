import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { api } from "../api";
import { CreateUserModal } from "../components/modals/CreateUserModal";
import { translations, type Lang } from "../i18n";
import type { AuditLog, User } from "../types";

export function AuditPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [subTab, setSubTab] = useState<"audit" | "team">("audit");
  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [showCreateUser, setShowCreateUser] = useState(false);

  const load = async () => {
    const [u, lg] = await Promise.all([api.getUsers(), api.getAuditLogs(50)]);
    setUsers(u);
    setLogs(lg);
  };

  useEffect(() => {
    load().catch(console.error);
  }, []);

  return (
    <>
      <div className="card" style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className="page-header">
          <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
            <h3 className="page-title" style={{ fontSize: "1.12rem" }}>{t.auditTab}</h3>
            <div className="subtabs">
              <button type="button" className={`subtab-btn ${subTab === "audit" ? "active" : ""}`} onClick={() => setSubTab("audit")}>
                {t.auditLogs}
              </button>
              <button type="button" className={`subtab-btn ${subTab === "team" ? "active" : ""}`} onClick={() => setSubTab("team")}>
                {t.teamMembers} ({users.length})
              </button>
            </div>
          </div>
          {subTab === "team" && (
            <button className="btn btn-primary" onClick={() => setShowCreateUser(true)}>
              <Plus size={15} /> Add Staff
            </button>
          )}
        </div>

        <div style={{ overflow: "auto", flex: 1 }}>
          {subTab === "team" ? (
            <table className="table">
              <thead><tr><th>ID</th><th>Username</th><th>Full Name</th><th>Role</th><th>{t.status}</th><th>Action</th></tr></thead>
              <tbody>
                {users.map((u) => (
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
          ) : (
            <table className="table">
              <thead><tr><th>Time</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
              <tbody>
                {logs.map((lg) => (
                  <tr key={lg.id}>
                    <td>{new Date(lg.created_at).toLocaleString()}</td>
                    <td>{lg.username}</td>
                    <td><strong>{lg.action}</strong></td>
                    <td>{lg.entity_type} #{lg.entity_id ?? "-"}</td>
                    <td>{lg.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {showCreateUser && (
        <CreateUserModal
          lang={lang}
          onClose={() => setShowCreateUser(false)}
          onCreated={load}
        />
      )}
    </>
  );
}
