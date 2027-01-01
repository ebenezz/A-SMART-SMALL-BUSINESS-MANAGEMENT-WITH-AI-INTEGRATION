"""Figures behind the Overview charts. Each role only gets what its own screen needs."""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from sqlalchemy.orm import Session, joinedload

from .forecasting import generate_weekly_forecasts
from .models import Product, Sale, SaleItem, User

PERIOD_DAYS = 30


def _sales_since(db: Session, first_day, local: timezone, cashier_id=None) -> List[Sale]:
    start = datetime.combine(first_day, datetime.min.time(), tzinfo=local).astimezone(timezone.utc)
    query = (
        db.query(Sale)
        .options(joinedload(Sale.items).joinedload(SaleItem.product))
        .filter(Sale.status == "completed", Sale.created_at >= start)
    )
    if cashier_id is not None:
        query = query.filter(Sale.cashier_id == cashier_id)
    return query.all()


def _local_time(sale: Sale, local: timezone) -> datetime:
    value = sale.created_at if sale.created_at.tzinfo else sale.created_at.replace(tzinfo=timezone.utc)
    return value.astimezone(local)


def _ranked(totals: Dict[str, float]) -> List[Dict[str, Any]]:
    return [{"label": k, "value": round(v, 2)} for k, v in sorted(totals.items(), key=lambda kv: -kv[1])]


def _by_hour(sales: List[Sale], local: timezone) -> List[Dict[str, Any]]:
    totals: Dict[int, float] = defaultdict(float)
    for sale in sales:
        totals[_local_time(sale, local).hour] += sale.total_amount
    if not totals:
        return []
    return [{"label": f"{h:02d}", "value": round(totals[h], 2)} for h in range(min(totals), max(totals) + 1)]


def overview_charts(db: Session, user: User, tz_minutes: int) -> Dict[str, Any]:
    local = timezone(timedelta(minutes=tz_minutes))
    today = datetime.now(local).date()
    first_day = today - timedelta(days=PERIOD_DAYS - 1)

    if user.role == "cashier":
        sales = _sales_since(db, today, local, cashier_id=user.id)
        payments: Dict[str, float] = defaultdict(float)
        for sale in sales:
            payments[sale.payment_method] += sale.total_amount
        return {
            "role": "cashier",
            "sales_count": len(sales),
            "sales_total": round(sum(s.total_amount for s in sales), 2),
            "by_hour": _by_hour(sales, local),
            "by_payment": _ranked(payments),
        }

    sales = _sales_since(db, first_day, local)

    if user.role == "inventory_manager":
        units: Dict[str, float] = defaultdict(float)
        for sale in sales:
            for item in sale.items:
                units[item.product.category] += item.quantity
        forecasts = generate_weekly_forecasts(db)["forecasts"]
        running_out = sorted(
            (f for f in forecasts if f["days_of_stock"] is not None), key=lambda f: f["days_of_stock"]
        )[:8]
        return {
            "role": "inventory_manager",
            "days_left": [
                {"label": f["name_en"], "label_am": f["name_am"], "value": f["days_of_stock"]} for f in running_out
            ],
            "units_by_category": _ranked(units),
        }

    daily = {first_day + timedelta(days=i): [0.0, 0.0] for i in range(PERIOD_DAYS)}
    categories: Dict[str, float] = defaultdict(float)
    for sale in sales:
        day = daily.get(_local_time(sale, local).date())
        if day is None:
            continue
        day[0] += sale.total_amount
        day[1] += sale.total_amount - sum(i.unit_cost * i.quantity for i in sale.items)
        for item in sale.items:
            categories[item.product.category] += item.line_total
    return {
        "role": "owner",
        "daily": [{"date": d.isoformat(), "revenue": round(r, 2), "profit": round(p, 2)} for d, (r, p) in daily.items()],
        "by_category": _ranked(categories),
        "by_hour": _by_hour(sales, local),
    }
