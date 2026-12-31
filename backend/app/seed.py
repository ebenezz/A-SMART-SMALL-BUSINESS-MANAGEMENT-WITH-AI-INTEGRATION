import random
from datetime import datetime, timedelta, timezone
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session
from .auth import hash_password
from .database import Base, SessionLocal, engine
from .models import Expense, Product, Sale, SaleItem, StockPurchase, Supplier, User


def seed_database(db: Session) -> None:
    """Populate initial users, suppliers, bilingual products, expenses, and 60 days of sales."""
    if db.query(User).first():
        return

    # 1. Three RBAC roles
    owner = User(
        username="owner",
        full_name="Abebe Kebede (Owner)",
        role="owner",
        password_hash=hash_password("owner123"),
    )
    manager = User(
        username="manager",
        full_name="Tigist Haile (Inventory Manager)",
        role="inventory_manager",
        password_hash=hash_password("manager123"),
    )
    cashier = User(
        username="cashier",
        full_name="Dawit Tadesse (Cashier)",
        role="cashier",
        password_hash=hash_password("cashier123"),
    )
    db.add_all([owner, manager, cashier])
    db.flush()

    # 2. Suppliers
    sup1 = Supplier(name="Addis Wholesale Trading", phone="+251911223344", address="Merkato, Addis Ababa")
    sup2 = Supplier(name="Ethio Food & Beverage Dist.", phone="+251922334455", address="Bole, Addis Ababa")
    sup3 = Supplier(name="Sheba Consumer Goods", phone="+251933445566", address="Piassa, Addis Ababa")
    db.add_all([sup1, sup2, sup3])
    db.flush()

    # 3. 16 Bilingual Products (English + Amharic)
    catalog = [
        ("SKU-001", "Teff Flour (5kg)", "የጤፍ ዱቄት (5 ኪ.ግ)", "Grains", "bag", 420.0, 500.0, 18, 10, sup1.id, 4.5),
        ("SKU-002", "Cooking Oil (5L)", "የምግብ ዘይት (5 ሊትር)", "Groceries", "bottle", 780.0, 920.0, 7, 10, sup1.id, 3.8),
        ("SKU-003", "White Sugar (1kg)", "ነጭ ስኳር (1 ኪ.ግ)", "Groceries", "pack", 95.0, 120.0, 42, 15, sup1.id, 7.2),
        ("SKU-004", "Bottled Water (1L)", "የታሸገ ውሃ (1 ሊትር)", "Beverages", "bottle", 16.0, 25.0, 110, 30, sup2.id, 14.0),
        ("SKU-005", "Roast Coffee (500g)", "የተቆላ ቡና (500 ግ)", "Beverages", "pack", 260.0, 340.0, 8, 12, sup2.id, 3.2),
        ("SKU-006", "Pasta / Macaroni (500g)", "ማካሮኒ (500 ግ)", "Grains", "pack", 48.0, 65.0, 55, 20, sup1.id, 6.5),
        ("SKU-007", "Laundry Soap Bar", "የልብስ ሳሙና", "Household", "pcs", 38.0, 55.0, 64, 20, sup3.id, 5.5),
        ("SKU-008", "Shampoo (400ml)", "ሻምፖ (400 ሚ.ሊ)", "Personal Care", "bottle", 145.0, 195.0, 5, 8, sup3.id, 1.8),
        ("SKU-009", "Toothpaste (100ml)", "የጥርስ ሳሙና", "Personal Care", "tube", 68.0, 95.0, 28, 10, sup3.id, 2.5),
        ("SKU-010", "UHT Milk (1L)", "የታሸገ ወተት (1 ሊትር)", "Dairy", "carton", 75.0, 98.0, 14, 15, sup2.id, 4.8),
        ("SKU-011", "Wheat Flour (2kg)", "የስንዴ ዱቄት (2 ኪ.ግ)", "Grains", "bag", 140.0, 180.0, 32, 12, sup1.id, 3.6),
        ("SKU-012", "Tomato Paste (400g)", "የቲማቲም ድልህ (400 ግ)", "Groceries", "tin", 62.0, 85.0, 9, 12, sup1.id, 4.1),
        ("SKU-013", "Soft Drink (300ml)", "ለስላሳ መጠጥ (300 ሚ.ሊ)", "Beverages", "bottle", 24.0, 35.0, 85, 24, sup2.id, 11.0),
        ("SKU-014", "Biscuits Pack", "ብስኩት", "Snacks", "pack", 22.0, 35.0, 48, 15, sup2.id, 6.0),
        ("SKU-015", "Dishwashing Liquid (500ml)", "የእቃ ማጠቢያ ፈሳሽ", "Household", "bottle", 85.0, 120.0, 19, 10, sup3.id, 2.4),
        ("SKU-016", "Black Tea Leaves (100g)", "የሻይ ቅጠል (100 ግ)", "Beverages", "pack", 42.0, 60.0, 27, 10, sup2.id, 3.0),
    ]

    products = []
    avg_demands = {}
    for sku, en, am, cat, unit, cost, sell, stock, thresh, sup_id, avg_d in catalog:
        p = Product(
            sku=sku,
            name_en=en,
            name_am=am,
            category=cat,
            unit=unit,
            cost_price=cost,
            selling_price=sell,
            stock_qty=stock,
            min_stock_threshold=thresh,
            image_url=f"/products/{sku.lower()}.svg",
            supplier_id=sup_id,
        )
        products.append(p)
        avg_demands[sku] = avg_d
    db.add_all(products)
    db.flush()

    # 4. Initial StockPurchases log
    for p in products:
        db.add(
            StockPurchase(
                product_id=p.id,
                supplier_id=p.supplier_id,
                quantity=p.stock_qty + 30,
                unit_cost=p.cost_price,
                total_cost=(p.stock_qty + 30) * p.cost_price,
                recorded_by=manager.id,
                notes="Initial inventory stock-in",
            )
        )

    # 5. Generate 60 days of realistic historical sales (with weekend peaks)
    rng = random.Random(42)
    now = datetime.now(timezone.utc)
    payment_methods = ["cash", "cash", "cash", "telebirr", "bank_transfer"]
    receipt_counter = 1000

    for days_ago in range(60, 0, -1):
        day_dt = now - timedelta(days=days_ago)
        weekday_mult = 1.3 if day_dt.weekday() in (4, 5) else 0.95
        num_txns = rng.randint(6, 12)

        for _ in range(num_txns):
            receipt_counter += 1
            txn_dt = day_dt.replace(
                hour=rng.randint(8, 20),
                minute=rng.randint(0, 59),
                second=rng.randint(0, 59),
            )
            chosen_products = rng.sample(products, k=rng.randint(1, 4))
            subtotal = 0.0
            sale_items = []
            for prod in chosen_products:
                base_qty = max(1, int(round(avg_demands[prod.sku] * weekday_mult * rng.uniform(0.2, 0.5))))
                line_total = round(base_qty * prod.selling_price, 2)
                subtotal += line_total
                sale_items.append(
                    SaleItem(
                        product_id=prod.id,
                        quantity=base_qty,
                        unit_price=prod.selling_price,
                        unit_cost=prod.cost_price,
                        line_total=line_total,
                    )
                )
            discount = round(subtotal * 0.05, 2) if rng.random() < 0.1 else 0.0
            sale = Sale(
                receipt_no=f"RCP-{receipt_counter}",
                cashier_id=cashier.id,
                payment_method=rng.choice(payment_methods),
                subtotal=round(subtotal, 2),
                discount=discount,
                total_amount=round(subtotal - discount, 2),
                status="completed",
                created_at=txn_dt,
                items=sale_items,
            )
            db.add(sale)

    # 6. Sample operating expenses
    expenses = [
        Expense(category="rent", description="Monthly Shop Rent", amount=15000.0, recorded_by=owner.id, expense_date=now - timedelta(days=25)),
        Expense(category="utilities", description="Electricity & Water Bill", amount=2400.0, recorded_by=owner.id, expense_date=now - timedelta(days=15)),
        Expense(category="salary", description="Staff Monthly Salaries", amount=18000.0, recorded_by=owner.id, expense_date=now - timedelta(days=5)),
        Expense(category="transport", description="Wholesale Delivery Transport", amount=1200.0, recorded_by=owner.id, expense_date=now - timedelta(days=3)),
    ]
    db.add_all(expenses)
    db.commit()


def _ensure_product_image_column(db: Session) -> None:
    cols = [c["name"] for c in inspect(engine).get_columns("products")]
    if "image_url" not in cols:
        db.execute(text("ALTER TABLE products ADD COLUMN image_url VARCHAR(500)"))
        db.commit()
    # Backfill seeded products that lack an image_url
    products = db.query(Product).filter(Product.image_url.is_(None)).all()
    for p in products:
        p.image_url = f"/products/{p.sku.lower()}.svg"
    if products:
        db.commit()


def _ensure_user_email_column(db: Session) -> None:
    cols = [c["name"] for c in inspect(engine).get_columns("users")]
    if "email" not in cols:
        db.execute(text("ALTER TABLE users ADD COLUMN email VARCHAR(120)"))
        db.commit()


def init_and_seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        _ensure_user_email_column(db)
        _ensure_product_image_column(db)
        seed_database(db)
    finally:
        db.close()
