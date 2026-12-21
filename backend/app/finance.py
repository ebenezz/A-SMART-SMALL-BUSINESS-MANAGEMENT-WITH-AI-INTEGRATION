import csv
import io
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Dict, List
from fpdf import FPDF
from sqlalchemy.orm import Session, joinedload
from .models import Expense, Sale


def get_period_start(period: str) -> datetime:
    now = datetime.now(timezone.utc)
    if period == "daily":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    if period == "weekly":
        return (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
    # monthly (last 30 days)
    return (now - timedelta(days=29)).replace(hour=0, minute=0, second=0, microsecond=0)


def compute_pnl(db: Session, period: str = "monthly") -> Dict:
    """Compute Revenue, COGS, Gross Profit, Expenses, Net Profit, and daily trend."""
    start_dt = get_period_start(period)
    sales = (
        db.query(Sale)
        .options(joinedload(Sale.items))
        .filter(Sale.status == "completed", Sale.created_at >= start_dt)
        .all()
    )
    expenses = db.query(Expense).filter(Expense.expense_date >= start_dt).all()

    revenue = 0.0
    cogs = 0.0
    daily_map: Dict[str, Dict[str, float]] = defaultdict(lambda: {"revenue": 0.0, "cogs": 0.0, "expenses": 0.0})

    for s in sales:
        day_key = s.created_at.date().isoformat()
        revenue += s.total_amount
        daily_map[day_key]["revenue"] += s.total_amount
        sale_cogs = sum(it.unit_cost * it.quantity for it in s.items)
        cogs += sale_cogs
        daily_map[day_key]["cogs"] += sale_cogs

    total_expenses = 0.0
    expense_by_cat: Dict[str, float] = defaultdict(float)
    for exp in expenses:
        total_expenses += exp.amount
        expense_by_cat[exp.category] += exp.amount
        day_key = exp.expense_date.date().isoformat()
        daily_map[day_key]["expenses"] += exp.amount

    gross_profit = round(revenue - cogs, 2)
    net_profit = round(gross_profit - total_expenses, 2)

    trend = []
    for d in sorted(daily_map.keys()):
        row = daily_map[d]
        trend.append(
            {
                "date": d,
                "revenue": round(row["revenue"], 2),
                "gross_profit": round(row["revenue"] - row["cogs"], 2),
                "expenses": round(row["expenses"], 2),
            }
        )

    return {
        "period": period,
        "start_date": start_dt.date().isoformat(),
        "end_date": datetime.now(timezone.utc).date().isoformat(),
        "transaction_count": len(sales),
        "revenue": round(revenue, 2),
        "cogs": round(cogs, 2),
        "gross_profit": gross_profit,
        "total_expenses": round(total_expenses, 2),
        "net_profit": net_profit,
        "expense_breakdown": {k: round(v, 2) for k, v in expense_by_cat.items()},
        "daily_trend": trend,
    }


def export_pnl_csv(pnl: Dict) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Smart Small Business Management System - Profit & Loss Report"])
    writer.writerow(["Period", pnl["period"], "From", pnl["start_date"], "To", pnl["end_date"]])
    writer.writerow([])
    writer.writerow(["Metric", "Amount (ETB)"])
    writer.writerow(["Total Revenue", f"{pnl['revenue']:.2f}"])
    writer.writerow(["Cost of Goods Sold (COGS)", f"{pnl['cogs']:.2f}"])
    writer.writerow(["Gross Profit", f"{pnl['gross_profit']:.2f}"])
    writer.writerow(["Operating Expenses", f"{pnl['total_expenses']:.2f}"])
    writer.writerow(["Net Profit", f"{pnl['net_profit']:.2f}"])
    writer.writerow([])
    writer.writerow(["Date", "Revenue (ETB)", "Gross Profit (ETB)", "Expenses (ETB)"])
    for row in pnl["daily_trend"]:
        writer.writerow([row["date"], row["revenue"], row["gross_profit"], row["expenses"]])
    return buf.getvalue().encode("utf-8-sig")


def export_pnl_pdf(pnl: Dict) -> bytes:
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 15)
    pdf.cell(0, 10, "Smart Small Business Management System", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(
        0,
        8,
        f"Profit & Loss Report ({pnl['period'].capitalize()}: {pnl['start_date']} to {pnl['end_date']})",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(4)

    rows = [
        ("Transactions", str(pnl["transaction_count"])),
        ("Total Revenue", f"{pnl['revenue']:,.2f} ETB"),
        ("Cost of Goods Sold (COGS)", f"{pnl['cogs']:,.2f} ETB"),
        ("Gross Profit", f"{pnl['gross_profit']:,.2f} ETB"),
        ("Operating Expenses", f"{pnl['total_expenses']:,.2f} ETB"),
        ("Net Profit", f"{pnl['net_profit']:,.2f} ETB"),
    ]
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(95, 8, "Metric", border=1)
    pdf.cell(95, 8, "Value", border=1, new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    for label, val in rows:
        pdf.cell(95, 8, label, border=1)
        pdf.cell(95, 8, val, border=1, new_x="LMARGIN", new_y="NEXT")

    pdf.ln(6)
    if pnl["expense_breakdown"]:
        pdf.set_font("Helvetica", "B", 11)
        pdf.cell(0, 8, "Expense Breakdown", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        for cat, amt in pnl["expense_breakdown"].items():
            pdf.cell(95, 7, cat.capitalize(), border=1)
            pdf.cell(95, 7, f"{amt:,.2f} ETB", border=1, new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())
