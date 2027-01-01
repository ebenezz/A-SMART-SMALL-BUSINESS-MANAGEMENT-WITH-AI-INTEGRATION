"""Plain rules that point the owner at money stuck on shelves and at odd till activity."""
from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from sqlalchemy.orm import Session, joinedload

from .models import CashierShift, Product, Sale

SLOW_AFTER_DAYS = 21
TOO_MANY_DAYS_OF_STOCK = 60
RECENT_DAYS = 14
BIG_DISCOUNT = 0.15
BIG_SHORTAGE_ETB = 50
MANY_VOIDS = 3


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def slow_stock(db: Session) -> List[Dict[str, Any]]:
    """Products not sold for weeks, or holding more than two months of stock."""
    now = datetime.now(timezone.utc)
    since = now - timedelta(days=28)
    sold: Counter = Counter()
    sold_lately: Counter = Counter()
    sales = db.query(Sale).options(joinedload(Sale.items)).filter(Sale.status == "completed", Sale.created_at >= since)
    for sale in sales.all():
        for item in sale.items:
            sold[item.product_id] += item.quantity
            if _aware(sale.created_at) >= now - timedelta(days=SLOW_AFTER_DAYS):
                sold_lately[item.product_id] += item.quantity

    rows = []
    for p in db.query(Product).filter(Product.is_active.is_(True), Product.stock_qty > 0).all():
        # a product added recently has not had a fair chance to sell
        if _aware(p.created_at) > now - timedelta(days=SLOW_AFTER_DAYS) and not sold[p.id]:
            continue
        days_of_stock = int(p.stock_qty * 28 / sold[p.id]) if sold[p.id] else None
        if sold_lately[p.id] and (days_of_stock is None or days_of_stock <= TOO_MANY_DAYS_OF_STOCK):
            continue
        rows.append({
            "product_id": p.id,
            "name_en": p.name_en,
            "name_am": p.name_am,
            "stock": p.stock_qty,
            "unit": p.unit,
            "value": round(p.stock_qty * p.cost_price, 2),
            "days_of_stock": days_of_stock if sold_lately[p.id] else None,
        })
    return sorted(rows, key=lambda r: -r["value"])


def unusual_activity(db: Session) -> List[Dict[str, Any]]:
    """Cash shortages, large discounts and repeated voids in the last two weeks. Things to check, not proof."""
    since = datetime.now(timezone.utc) - timedelta(days=RECENT_DAYS)
    found: List[Dict[str, Any]] = []

    shifts = db.query(CashierShift).options(joinedload(CashierShift.cashier)).filter(CashierShift.closed_at >= since)
    for shift in shifts.all():
        if shift.variance is not None and shift.variance <= -BIG_SHORTAGE_ETB:
            found.append({"kind": "shortage", "who": shift.cashier.full_name, "amount": round(-shift.variance, 2),
                          "when": _aware(shift.closed_at)})

    voids: Counter = Counter()
    for sale in db.query(Sale).options(joinedload(Sale.cashier)).filter(Sale.created_at >= since).all():
        if sale.status == "voided":
            voids[sale.cashier.full_name] += 1
        elif sale.subtotal > 0 and sale.discount / sale.subtotal >= BIG_DISCOUNT:
            found.append({"kind": "discount", "who": sale.cashier.full_name, "amount": round(sale.discount, 2),
                          "receipt_no": sale.receipt_no, "when": _aware(sale.created_at)})

    found.sort(key=lambda r: r["when"], reverse=True)
    repeated = [{"kind": "voids", "who": who, "count": n} for who, n in voids.items() if n >= MANY_VOIDS]
    return repeated + found
