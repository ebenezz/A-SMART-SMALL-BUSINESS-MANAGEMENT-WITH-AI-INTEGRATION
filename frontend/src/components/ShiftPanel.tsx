import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import { translations, type Lang } from "../i18n";
import type { ShiftSummary } from "../types";
import { FormField } from "./CustomUI";

export function formatVariance(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

/** Start/close the signed-in user's shift. Used by the Shifts page and the POS shortcut. */
export function ShiftPanel({ lang, onChanged }: { lang: Lang; onChanged?: () => Promise<void> }) {
  const t = translations[lang];
  const [shift, setShift] = useState<ShiftSummary | null>(null);
  const [openingCash, setOpeningCash] = useState("");
  const [closingCash, setClosingCash] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => setShift(await api.getMyShift());

  useEffect(() => {
    load().catch((e) => setErr(e instanceof Error ? e.message : "Failed to load shift"));
  }, []);

  const submit = async (e: FormEvent, raw: string, action: (amount: number) => Promise<unknown>) => {
    e.preventDefault();
    const amount = Number(raw);
    if (!raw.trim()) {
      setErr(t.errRequired);
      return;
    }
    if (Number.isNaN(amount) || amount < 0) {
      setErr(t.errNonNeg);
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await action(amount);
      setOpeningCash("");
      setClosingCash("");
      setNotes("");
      await load();
      await onChanged?.();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  if (!shift) {
    return <p className={err ? "field-error" : "muted-sub"}>{err || t.shiftLoading}</p>;
  }

  const active = shift.active_shift;
  const last = shift.last_closed_shift;
  const row = { display: "flex", justifyContent: "space-between", gap: "0.5rem", fontSize: "0.84rem" } as const;
  const section = { display: "grid", gap: "0.7rem", borderTop: "1px solid var(--ink-subtle)", paddingTop: "0.8rem" } as const;

  return (
    <div style={{ display: "grid", gap: "0.85rem" }}>
      <div style={{ display: "grid", gap: "0.4rem" }}>
        <div style={row}><span className="muted-sub">{t.shiftTransactions}</span><strong>{shift.transaction_count}</strong></div>
        <div style={row}><span className="muted-sub">{t.payCash}</span><span>{shift.by_payment_method.cash.toFixed(2)} ETB</span></div>
        <div style={row}><span className="muted-sub">{t.payTelebirr}</span><span>{shift.by_payment_method.telebirr.toFixed(2)} ETB</span></div>
        <div style={row}><span className="muted-sub">{t.payBank}</span><span>{shift.by_payment_method.bank_transfer.toFixed(2)} ETB</span></div>
        <div style={row}><span className="muted-sub">{t.shiftSalesToday}</span><strong>{shift.total_sales.toFixed(2)} ETB</strong></div>
      </div>

      {active ? (
        <form
          noValidate
          onSubmit={(e) => submit(e, closingCash, (amount) => api.closeShift(amount, notes.trim() || undefined))}
          style={section}
        >
          <div style={row}><span className="muted-sub">{t.shiftOpenSince}</span><span>{new Date(active.opened_at).toLocaleString()}</span></div>
          <div style={row}><span className="muted-sub">{t.shiftOpening}</span><span>{active.opening_cash.toFixed(2)} ETB</span></div>
          <div style={row}><span className="muted-sub">{t.shiftExpectedCash}</span><strong>{(active.expected_cash ?? active.opening_cash).toFixed(2)} ETB</strong></div>
          <FormField label={t.shiftCountedLabel} error={err}>
            <input
              type="number"
              min="0"
              step="0.01"
              className={`input ${err ? "has-error" : ""}`}
              value={closingCash}
              onChange={(e) => setClosingCash(e.target.value)}
            />
          </FormField>
          <input
            className="input"
            maxLength={500}
            placeholder={t.shiftNotesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "..." : t.shiftClose}
          </button>
        </form>
      ) : (
        <form noValidate onSubmit={(e) => submit(e, openingCash, api.openShift)} style={section}>
          {last && (
            <div style={{ background: "var(--canvas)", padding: "0.6rem 0.75rem", borderRadius: "10px", display: "grid", gap: "0.3rem" }}>
              <div style={row}>
                <span className="muted-sub">{t.shiftLastClosed}</span>
                <span>{last.closed_at ? new Date(last.closed_at).toLocaleDateString() : "—"}</span>
              </div>
              <div style={row}><span className="muted-sub">{t.shiftCounted}</span><span>{(last.closing_cash ?? 0).toFixed(2)} ETB</span></div>
              <div style={row}>
                <span className="muted-sub">{t.shiftVariance}</span>
                <strong style={{ color: (last.variance ?? 0) < 0 ? "var(--rose)" : "var(--ink)" }}>
                  {formatVariance(last.variance ?? 0)} ETB
                </strong>
              </div>
            </div>
          )}
          <FormField label={t.shiftOpeningLabel} error={err}>
            <input
              type="number"
              min="0"
              step="0.01"
              className={`input ${err ? "has-error" : ""}`}
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
            />
          </FormField>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "..." : t.shiftStart}
          </button>
        </form>
      )}
    </div>
  );
}
