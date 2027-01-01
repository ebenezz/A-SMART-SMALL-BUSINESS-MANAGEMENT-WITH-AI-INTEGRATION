import { useState, type ReactNode } from "react";

export interface Point {
  label: string;
  value: number;
}

const compact = (n: number) => (Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));

/** Round the top of an axis up to a clean number. */
function niceMax(value: number) {
  if (value <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 2.5, 5, 10].find((m) => m * step >= value) ?? 10) * step;
}

export function ChartCard({ title, empty, emptyText, children }: { title: string; empty: boolean; emptyText: string; children: ReactNode }) {
  return (
    <section className="card stack">
      <h3 className="card-title" style={{ margin: 0 }}>{title}</h3>
      {empty ? <p className="muted-sub">{emptyText}</p> : children}
    </section>
  );
}

/** Horizontal bars for comparing named things. */
export function BarList({ data, format }: { data: Point[]; format: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="bar-list">
      {data.map((d) => (
        <li key={d.label} title={`${d.label}: ${format(d.value)}`}>
          <span>{d.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${(d.value / max) * 100}%` }} />
          </span>
          <strong>{format(d.value)}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Vertical bars for values over the hours of a day. */
export function ColumnChart({ data, format }: { data: Point[]; format: (n: number) => string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.value)));
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const shown = data[active ?? peak];
  return (
    <div>
      <p className="chart-readout">
        <strong>{shown.label}:00</strong> · {format(shown.value)}
      </p>
      <div className="columns">
        {data.map((d, i) => (
          <button
            key={d.label}
            type="button"
            className={`column ${(active ?? peak) === i ? "is-active" : ""}`}
            aria-label={`${d.label}:00, ${format(d.value)}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
          >
            <span className="column-plot">
              <span className="column-fill" style={{ height: `${(d.value / max) * 100}%` }} />
            </span>
            <span className="column-label">{d.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Two lines sharing one money axis, with a crosshair that follows the pointer. */
export function TrendChart({
  data,
  names,
  format,
  tableLabel,
}: {
  data: { date: string; revenue: number; profit: number }[];
  names: [string, string];
  format: (n: number) => string;
  tableLabel: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.revenue, d.profit))));
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * 100;
  const y = (v: number) => 100 - (Math.max(0, v) / max) * 100;
  const line = (key: "revenue" | "profit") => data.map((d, i) => `${x(i)},${y(d[key])}`).join(" ");
  const shown = data[active ?? data.length - 1];

  return (
    <div>
      <div className="chart-legend">
        <span><i style={{ background: "var(--chart-1)" }} />{names[0]}: <strong>{format(shown.revenue)}</strong></span>
        <span><i style={{ background: "var(--chart-2)" }} />{names[1]}: <strong>{format(shown.profit)}</strong></span>
        <span className="muted-sub">{shown.date}</span>
      </div>
      <div className="trend">
        <div className="trend-axis">
          <span>{compact(max)}</span>
          <span>{compact(max / 2)}</span>
          <span>0</span>
        </div>
        <div
          className="trend-plot"
          onPointerLeave={() => setActive(null)}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - box.left) / box.width;
            setActive(Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1)))));
          }}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`${names[0]}, ${names[1]}`}>
            {[0, 50, 100].map((g) => (
              <line key={g} x1="0" x2="100" y1={g} y2={g} stroke="var(--ink-subtle)" vectorEffect="non-scaling-stroke" />
            ))}
            {active !== null && (
              <line x1={x(active)} x2={x(active)} y1="0" y2="100" stroke="var(--sage)" vectorEffect="non-scaling-stroke" />
            )}
            <polyline points={line("revenue")} fill="none" stroke="var(--chart-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <polyline points={line("profit")} fill="none" stroke="var(--chart-2)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      </div>
      <div className="trend-dates">
        <span>{data[0].date.slice(5)}</span>
        <span>{data[data.length - 1].date.slice(5)}</span>
      </div>
      <details className="chart-table">
        <summary>{tableLabel}</summary>
        <table>
          <thead>
            <tr><th /><th>{names[0]}</th><th>{names[1]}</th></tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.date}><th>{d.date}</th><td>{format(d.revenue)}</td><td>{format(d.profit)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
