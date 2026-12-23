import React, { useEffect, useState } from "react";
import { Database, Save } from "lucide-react";
import { api, downloadWithAuth } from "../api";
import { FormField } from "../components/CustomUI";
import { translations, type Lang } from "../i18n";
import type { BusinessSettings } from "../types";

export function SettingsPage({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [form, setForm] = useState<BusinessSettings | null>(null);
  const [savedMsg, setSavedMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    api.getSettings().then(setForm).catch(console.error);
  }, []);

  if (!form) return <div className="card">Loading settings...</div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg("");
    if (form.shop_name.trim().length < 2) {
      setErr(t.errRequired);
      return;
    }
    setErr("");
    const updated = await api.updateSettings({
      shop_name: form.shop_name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      default_safety_pct: Number(form.default_safety_pct),
      auto_lock_minutes: Number(form.auto_lock_minutes),
    });
    setForm(updated);
    setSavedMsg("Settings saved.");
  };

  return (
    <div className="workspace-split">
      <div className="card">
        <div className="page-header">
          <h3 className="page-title">{t.settingsTab}</h3>
          {savedMsg && <span className="badge badge-accent">{savedMsg}</span>}
        </div>
        <form noValidate onSubmit={submit} style={{ display: "grid", gap: "0.85rem", maxWidth: 540 }}>
          <FormField label="Shop / Business Name" error={err}>
            <input
              className={`input ${err ? "has-error" : ""}`}
              value={form.shop_name}
              onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
            />
          </FormField>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
            <FormField label="Phone">
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </FormField>
            <FormField label="Address">
              <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </FormField>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
            <FormField label="Default AI Safety Stock (%)">
              <input
                type="number"
                className="input"
                value={form.default_safety_pct}
                onChange={(e) => setForm({ ...form, default_safety_pct: Number(e.target.value) || 25 })}
              />
            </FormField>
            <FormField label="Session Auto-Lock (minutes, 0 = off)">
              <input
                type="number"
                className="input"
                value={form.auto_lock_minutes}
                onChange={(e) => setForm({ ...form, auto_lock_minutes: Number(e.target.value) || 0 })}
              />
            </FormField>
          </div>
          <div>
            <button type="submit" className="btn btn-primary">
              <Save size={15} /> Save Business Settings
            </button>
          </div>
        </form>
      </div>

      <aside className="inspector-panel">
        <div style={{ display: "grid", gap: "0.75rem" }}>
          <h4 style={{ margin: 0, fontSize: "0.95rem" }}>Database Backup</h4>
          <p className="muted-sub" style={{ margin: 0, lineHeight: 1.5 }}>
            Download a full SQLite snapshot of products, sales, expenses, and audit logs for disaster recovery.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ink"
          style={{ width: "100%" }}
          onClick={() => downloadWithAuth("/api/admin/backup-db", "smart_business_backup.db")}
        >
          <Database size={15} /> Download .db Backup
        </button>
      </aside>
    </div>
  );
}
