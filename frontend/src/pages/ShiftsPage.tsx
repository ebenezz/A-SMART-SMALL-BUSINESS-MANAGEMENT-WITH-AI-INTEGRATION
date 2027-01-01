import { useEffect, useState } from "react";
import { api } from "../api";
import { CustomSelect } from "../components/CustomUI";
import { Pagination } from "../components/Pagination";
import { PillTable, type PillColumn } from "../components/PillTable";
import { ShiftPanel, formatVariance } from "../components/ShiftPanel";
import { translations, type Lang } from "../i18n";
import type { CashierShift } from "../types";

const PAGE_SIZE = 7;

type ShiftResult = "open" | "balanced" | "short" | "over";

function shiftResult(s: CashierShift): ShiftResult {
  if (s.status === "open") return "open";
  const variance = s.variance ?? 0;
  if (variance === 0) return "balanced";
  return variance < 0 ? "short" : "over";
}

export function ShiftsPage({ lang, isOwner }: { lang: Lang; isOwner: boolean }) {
  const t = translations[lang];
  const [shifts, setShifts] = useState<CashierShift[]>([]);
  const [cashierFilter, setCashierFilter] = useState("all");
  const [resultFilter, setResultFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [err, setErr] = useState("");

  const load = async () => {
    try {
      setShifts(await api.getShifts());
      setErr("");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to load shifts");
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const resultLabel: Record<ShiftResult, string> = {
    open: t.shiftOpen,
    balanced: t.shiftBalanced,
    short: t.shiftShort,
    over: t.shiftOver,
  };

  const cashiers = Array.from(new Map(shifts.map((s) => [String(s.cashier_id), s.cashier_name])));
  const filtered = shifts.filter(
    (s) =>
      (cashierFilter === "all" || String(s.cashier_id) === cashierFilter) &&
      (resultFilter === "all" || shiftResult(s) === resultFilter)
  );
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const money = (value: number | null) => (value === null ? "—" : value.toFixed(2));

  const cashierColumn: PillColumn<CashierShift> = {
    key: "cashier",
    header: t.colCashier,
    width: "1.4fr",
    render: (s) => <strong>{s.cashier_name}</strong>,
  };

  const columns: PillColumn<CashierShift>[] = [
    ...(isOwner ? [cashierColumn] : []),
    {
      key: "time",
      header: t.shiftOpenedAt,
      width: "1.7fr",
      render: (s) => (
        <>
          <span>{new Date(s.opened_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</span>
          {s.closed_at && (
            <div className="muted-sub">
              {t.shiftClosedAt}: {new Date(s.closed_at).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
            </div>
          )}
          {s.notes && <div className="muted-sub">{s.notes}</div>}
        </>
      ),
    },
    { key: "opening", header: t.shiftOpening, width: "0.9fr", render: (s) => <span>{money(s.opening_cash)}</span> },
    { key: "expected", header: t.shiftExpected, width: "0.9fr", render: (s) => <span>{money(s.expected_cash)}</span> },
    { key: "counted", header: t.shiftCounted, width: "0.9fr", render: (s) => <span>{money(s.closing_cash)}</span> },
    {
      key: "variance",
      header: t.shiftVariance,
      width: "1fr",
      render: (s) => {
        const result = shiftResult(s);
        return (
          <>
            {s.variance !== null && (
              <strong style={{ color: result === "short" ? "var(--rose)" : "var(--ink)", marginRight: "0.4rem" }}>
                {formatVariance(s.variance)}
              </strong>
            )}
            <span className={`badge ${result === "short" ? "badge-ink" : "badge-accent"}`}>{resultLabel[result]}</span>
          </>
        );
      },
    },
  ];

  return (
    <div className="workspace-split">
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", minHeight: 0, minWidth: 0 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h3 className="page-title">{isOwner ? t.shiftsTitle : t.myShiftsTitle}</h3>
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            {isOwner && (
              <div style={{ width: 200 }}>
                <CustomSelect
                  value={cashierFilter}
                  onChange={(v) => {
                    setCashierFilter(v);
                    setPage(1);
                  }}
                  options={[{ value: "all", label: t.all }, ...cashiers.map(([value, label]) => ({ value, label }))]}
                />
              </div>
            )}
            <div style={{ width: 150 }}>
              <CustomSelect
                value={resultFilter}
                onChange={(v) => {
                  setResultFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: t.allStatus },
                  { value: "open", label: t.shiftOpen },
                  { value: "balanced", label: t.shiftBalanced },
                  { value: "short", label: t.shiftShort },
                  { value: "over", label: t.shiftOver },
                ]}
              />
            </div>
          </div>
        </div>

        {err && <div className="field-error">{err}</div>}
        <PillTable data={paged} getRowKey={(s) => s.id} columns={columns} emptyText={t.shiftNone} />
        <Pagination page={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
      </div>

      <aside className="inspector-panel" style={{ justifyContent: "flex-start" }}>
        <h4 style={{ margin: 0, fontSize: "0.95rem" }}>{t.myShift}</h4>
        <ShiftPanel lang={lang} onChanged={load} />
      </aside>
    </div>
  );
}
