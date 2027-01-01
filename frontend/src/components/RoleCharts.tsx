import { useEffect, useState } from "react";
import { api } from "../api";
import { translations, type Lang } from "../i18n";
import type { OverviewCharts } from "../types";
import { BarList, ChartCard, ColumnChart, TrendChart } from "./Charts";

export function RoleCharts({ lang }: { lang: Lang }) {
  const t = translations[lang];
  const [data, setData] = useState<OverviewCharts | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api.getOverviewCharts().then(setData).catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="muted-sub">{t.chartFailed}</p>;
  if (!data) return <div className="empty-state">...</div>;

  const money = (n: number) => `${Math.round(n).toLocaleString()} ETB`;
  const number = (n: number) => n.toLocaleString();
  const payments: Record<string, string> = { cash: t.payCash, telebirr: t.payTelebirr, bank_transfer: t.payBank };

  if (data.role === "owner") {
    return (
      <>
        <ChartCard title={t.chartTrend} empty={data.daily.every((d) => !d.revenue)} emptyText={t.chartEmpty}>
          <TrendChart data={data.daily} names={[t.chartRevenue, t.chartProfit]} format={money} tableLabel={t.chartTable} />
        </ChartCard>
        <div className="chart-grid">
          <ChartCard title={t.chartCategory} empty={!data.by_category.length} emptyText={t.chartEmpty}>
            <BarList data={data.by_category} format={money} />
          </ChartCard>
          <ChartCard title={t.chartBusyHours} empty={!data.by_hour.length} emptyText={t.chartEmpty}>
            <ColumnChart data={data.by_hour} format={money} />
          </ChartCard>
        </div>
      </>
    );
  }

  if (data.role === "inventory_manager") {
    return (
      <div className="chart-grid">
        <ChartCard title={t.chartDaysLeft} empty={!data.days_left.length} emptyText={t.chartEmpty}>
          <BarList
            data={data.days_left.map((d) => ({ label: lang === "am" ? d.label_am : d.label, value: d.value }))}
            format={(n) => t.chartDays.replace("{n}", String(n))}
          />
        </ChartCard>
        <ChartCard title={t.chartUnits} empty={!data.units_by_category.length} emptyText={t.chartEmpty}>
          <BarList data={data.units_by_category} format={number} />
        </ChartCard>
      </div>
    );
  }

  return (
    <>
      <div className="stat-row">
        <div className="card"><div className="kpi-label">{t.chartMySales}</div><div className="kpi-value">{data.sales_count}</div></div>
        <div className="card"><div className="kpi-label">{t.chartMyTotal}</div><div className="kpi-value">{data.sales_total.toLocaleString()} <small>ETB</small></div></div>
      </div>
      <div className="chart-grid">
        <ChartCard title={t.chartMyHours} empty={!data.by_hour.length} emptyText={t.chartNoSalesToday}>
          <ColumnChart data={data.by_hour} format={money} />
        </ChartCard>
        <ChartCard title={t.chartMyPayments} empty={!data.by_payment.length} emptyText={t.chartNoSalesToday}>
          <BarList data={data.by_payment.map((p) => ({ label: payments[p.label] ?? p.label, value: p.value }))} format={money} />
        </ChartCard>
      </div>
    </>
  );
}
