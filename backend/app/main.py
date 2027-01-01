import json
import os
import random
import smtplib
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import List, Optional
from urllib.parse import urlparse
import httpx
from fastapi import Depends, FastAPI, File, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from .auth import create_access_token, get_current_user, hash_password, require_roles, verify_password
from .database import DB_PATH, IS_SQLITE, get_db
from .finance import compute_pnl, export_pnl_csv, export_pnl_pdf
from .charts import overview_charts
from .insights import slow_stock, unusual_activity
from .forecasting import generate_weekly_forecasts, invalidate_forecast_cache, retrain_demand_model
from .models import AuditLog, BusinessSettings, CashierShift, Expense, PasswordResetCode, Product, Sale, SaleItem, StaffReport, StockPurchase, Supplier, User
from .schemas import (
    AuditLogOut,
    BusinessSettingsOut,
    BusinessSettingsUpdate,
    CashierShiftOut,
    ChangePasswordRequest,
    ExpenseCreate,
    ExpenseOut,
    ForgotPasswordRequest,
    LoginRequest,
    ProductCreate,
    ProductOut,
    ProductUpdate,
    ProfileUpdate,
    ResetPasswordRequest,
    SaleCreate,
    SaleItemOut,
    SaleOut,
    ShiftCloseRequest,
    ShiftOpenRequest,
    StaffReportCreate,
    StaffReportOut,
    StaffReportUpdateStatus,
    StockInRequest,
    StockPurchaseOut,
    SupplierCreate,
    SupplierOut,
    TokenResponse,
    UserCreate,
    UserOut,
)
from .seed import init_and_seed

PERIOD_PATTERN = "^(daily|weekly|monthly)$"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_and_seed()
    yield


app = FastAPI(
    title="Smart Small Business Management System API",
    version="1.0.0",
    lifespan=lifespan,
)

CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]
SHOW_DEMO_RESET_CODE = os.environ.get("SHOW_DEMO_RESET_CODE", "true").lower() == "true"
_raw_supa_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
if _raw_supa_url and not _raw_supa_url.startswith(("http://", "https://")):
    _raw_supa_url = f"https://{_raw_supa_url}"
if _raw_supa_url:
    _parsed_supa = urlparse(_raw_supa_url)
    _raw_supa_url = f"{_parsed_supa.scheme}://{_parsed_supa.netloc}"
SUPABASE_URL = _raw_supa_url
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
SUPABASE_BUCKET = os.environ.get("SUPABASE_BUCKET", "product-images").strip()

SMTP_HOST = os.environ.get("SMTP_HOST", "").strip()
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "").strip()
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "").strip()
SMTP_FROM = os.environ.get("SMTP_FROM", "").strip() or SMTP_USER


def _mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    if len(local) <= 2:
        return f"{local[0]}***@{domain}"
    return f"{local[:2]}***@{domain}"


def _send_otp_email(to_email: str, full_name: str, code: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = "Smart Business System - Password Reset Code"
    msg["From"] = SMTP_FROM
    msg["To"] = to_email
    msg.set_content(
        f"Hello {full_name},\n\n"
        f"Your 6-digit password reset code is: {code}\n\n"
        f"This code expires in 15 minutes. If you did not request this, please ignore this email.\n"
    )
    if SMTP_PORT == 465:
        with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.send_message(msg)
    else:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.send_message(msg)

MIME_BY_EXT = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
}

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOADS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
os.makedirs(UPLOADS_DIR, exist_ok=True)
app.mount("/api/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")


def log_audit(db: Session, user_id: int, action: str, entity_type: str, entity_id: Optional[int], details: str = "") -> None:
    db.add(AuditLog(user_id=user_id, action=action, entity_type=entity_type, entity_id=entity_id, details=details))


def serialize_product(p: Product, role: str) -> ProductOut:
    return ProductOut(
        id=p.id,
        sku=p.sku,
        name_en=p.name_en,
        name_am=p.name_am,
        category=p.category,
        unit=p.unit,
        cost_price=None if role == "cashier" else p.cost_price,
        selling_price=p.selling_price,
        stock_qty=p.stock_qty,
        min_stock_threshold=p.min_stock_threshold,
        image_url=p.image_url,
        supplier_id=p.supplier_id,
        is_active=p.is_active,
        is_low_stock=p.stock_qty <= p.min_stock_threshold,
    )


def serialize_sale(s: Sale) -> SaleOut:
    return SaleOut(
        id=s.id,
        receipt_no=s.receipt_no,
        cashier_id=s.cashier_id,
        cashier_name=s.cashier.full_name if s.cashier else "Unknown",
        payment_method=s.payment_method,
        subtotal=s.subtotal,
        discount=s.discount,
        total_amount=s.total_amount,
        status=s.status,
        created_at=s.created_at,
        items=[
            SaleItemOut(
                id=it.id,
                product_id=it.product_id,
                product_name_en=it.product.name_en if it.product else "",
                product_name_am=it.product.name_am if it.product else "",
                quantity=it.quantity,
                unit_price=it.unit_price,
                line_total=it.line_total,
            )
            for it in s.items
        ],
    )


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "smart-small-business-api"}


# --- Auth & Users ---

@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == payload.username, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
    token = create_access_token(user)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@app.get("/api/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@app.patch("/api/auth/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.full_name = payload.full_name.strip()
    if payload.email is not None:
        cleaned_email = payload.email.strip()
        current_user.email = cleaned_email or None
    log_audit(db, current_user.id, "UPDATE_PROFILE", "user", current_user.id, f"Updated profile for {current_user.full_name}")
    db.commit()
    db.refresh(current_user)
    return current_user


@app.post("/api/auth/change-password")
def change_password(
    payload: ChangePasswordRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.password_hash = hash_password(payload.new_password)
    log_audit(db, current_user.id, "CHANGE_PASSWORD", "user", current_user.id, "Password updated")
    db.commit()
    return {"status": "password_updated"}


@app.post("/api/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    ident = payload.username.strip()
    user = (
        db.query(User)
        .filter(
            or_(User.username == ident, User.email == ident),
            User.is_active.is_(True),
        )
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="Active user account not found")
    code = f"{random.randint(100000, 999999)}"
    reset = PasswordResetCode(
        user_id=user.id,
        code=code,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
    )
    db.add(reset)
    log_audit(db, user.id, "FORGOT_PASSWORD", "user", user.id, "Generated recovery code")
    db.commit()

    smtp_ready = bool(SMTP_HOST and SMTP_USER and SMTP_PASSWORD)
    if smtp_ready:
        if not user.email:
            raise HTTPException(
                status_code=400,
                detail="No email address is set on this account. Update your profile email first.",
            )
        try:
            _send_otp_email(user.email, user.full_name, code)
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Failed to send recovery email: {exc}") from exc
        return {
            "status": "code_sent",
            "sent_to": _mask_email(user.email),
            "expires_in_minutes": 15,
        }

    resp: dict = {"status": "code_generated", "expires_in_minutes": 15}
    if SHOW_DEMO_RESET_CODE:
        resp["demo_code"] = code
    return resp


@app.post("/api/auth/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    ident = payload.username.strip()
    user = (
        db.query(User)
        .filter(
            or_(User.username == ident, User.email == ident),
            User.is_active.is_(True),
        )
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    reset = (
        db.query(PasswordResetCode)
        .filter(
            PasswordResetCode.user_id == user.id,
            PasswordResetCode.code == payload.code.strip(),
            PasswordResetCode.used.is_(False),
        )
        .order_by(PasswordResetCode.created_at.desc())
        .first()
    )
    if not reset:
        raise HTTPException(status_code=400, detail="Invalid recovery code")
    exp = reset.expires_at if reset.expires_at.tzinfo else reset.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Recovery code has expired")
    user.password_hash = hash_password(payload.new_password)
    reset.used = True
    log_audit(db, user.id, "RESET_PASSWORD", "user", user.id, "Password reset via recovery code")
    db.commit()
    return {"status": "password_reset"}


@app.get("/api/users", response_model=List[UserOut])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    return db.query(User).order_by(User.id).all()


@app.post("/api/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    if db.query(User).filter(User.username == payload.username).first():
        raise HTTPException(status_code=400, detail="Username already exists")
    user = User(
        username=payload.username,
        full_name=payload.full_name,
        email=payload.email.strip() if payload.email else None,
        role=payload.role,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()
    log_audit(db, current_user.id, "CREATE_USER", "user", user.id, f"Created {user.username} ({user.role})")
    db.commit()
    db.refresh(user)
    return user


@app.patch("/api/users/{user_id}/toggle-active", response_model=UserOut)
def toggle_user_active(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own account")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.is_active = not user.is_active
    log_audit(
        db,
        current_user.id,
        "TOGGLE_USER_ACTIVE",
        "user",
        user.id,
        f"{user.username} active={user.is_active}",
    )
    db.commit()
    db.refresh(user)
    return user


# --- Suppliers ---

@app.get("/api/suppliers", response_model=List[SupplierOut])
def list_suppliers(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner", "inventory_manager")),
):
    return db.query(Supplier).order_by(Supplier.name).all()


@app.post("/api/suppliers", response_model=SupplierOut, status_code=status.HTTP_201_CREATED)
def create_supplier(
    payload: SupplierCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner", "inventory_manager")),
):
    sup = Supplier(**payload.model_dump())
    db.add(sup)
    db.commit()
    db.refresh(sup)
    return sup


# --- Products & Inventory ---

@app.get("/api/products", response_model=List[ProductOut])
def list_products(
    search: Optional[str] = Query(default=None),
    low_stock_only: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Product).filter(Product.is_active.is_(True))
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Product.name_en.ilike(term),
                Product.name_am.ilike(term),
                Product.sku.ilike(term),
                Product.category.ilike(term),
            )
        )
    if low_stock_only:
        query = query.filter(Product.stock_qty <= Product.min_stock_threshold)
    products = query.order_by(Product.id).all()
    return [serialize_product(p, current_user.role) for p in products]


@app.post("/api/products/upload-image")
def upload_product_image(
    file: UploadFile = File(...),
    _: User = Depends(require_roles("owner", "inventory_manager")),
):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in MIME_BY_EXT:
        raise HTTPException(status_code=400, detail="Only PNG, JPG, WEBP, or SVG images are allowed")
    filename = f"{uuid.uuid4().hex}{ext}"
    content = file.file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image size must be under 5 MB")

    if SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY:
        upload_url = f"{SUPABASE_URL}/storage/v1/object/{SUPABASE_BUCKET}/{filename}"
        try:
            res = httpx.post(
                upload_url,
                headers={
                    "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
                    "apikey": SUPABASE_SERVICE_ROLE_KEY,
                    "Content-Type": MIME_BY_EXT[ext],
                },
                content=content,
                timeout=20.0,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Supabase storage upload failed (check SUPABASE_URL): {exc}",
            )
        if res.status_code >= 400:
            raise HTTPException(status_code=502, detail=f"Supabase upload failed ({res.status_code}): {res.text}")
        return {"image_url": f"{SUPABASE_URL}/storage/v1/object/public/{SUPABASE_BUCKET}/{filename}"}

    dest_path = os.path.join(UPLOADS_DIR, filename)
    with open(dest_path, "wb") as f:
        f.write(content)
    return {"image_url": f"/api/uploads/{filename}"}


@app.post("/api/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "inventory_manager")),
):
    if db.query(Product).filter(Product.sku == payload.sku).first():
        raise HTTPException(status_code=400, detail="SKU already exists")
    prod = Product(**payload.model_dump())
    db.add(prod)
    db.flush()
    log_audit(db, current_user.id, "CREATE_PRODUCT", "product", prod.id, f"Added {prod.sku} ({prod.name_en})")
    db.commit()
    db.refresh(prod)
    invalidate_forecast_cache()
    return serialize_product(prod, current_user.role)


@app.patch("/api/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "inventory_manager")),
):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(prod, k, v)
    log_audit(db, current_user.id, "UPDATE_PRODUCT", "product", prod.id, f"Updated fields: {list(updates.keys())}")
    db.commit()
    db.refresh(prod)
    invalidate_forecast_cache()
    return serialize_product(prod, current_user.role)


@app.post("/api/inventory/stock-in", response_model=StockPurchaseOut, status_code=status.HTTP_201_CREATED)
def stock_in(
    payload: StockInRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner", "inventory_manager")),
):
    prod = db.query(Product).filter(Product.id == payload.product_id, Product.is_active.is_(True)).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")

    unit_cost = payload.unit_cost if payload.unit_cost is not None else prod.cost_price
    prod.stock_qty += payload.quantity
    if payload.unit_cost is not None:
        prod.cost_price = payload.unit_cost

    purchase = StockPurchase(
        product_id=prod.id,
        supplier_id=payload.supplier_id or prod.supplier_id,
        quantity=payload.quantity,
        unit_cost=unit_cost,
        total_cost=round(payload.quantity * unit_cost, 2),
        recorded_by=current_user.id,
        notes=payload.notes,
    )
    db.add(purchase)
    db.flush()
    log_audit(
        db,
        current_user.id,
        "STOCK_IN",
        "product",
        prod.id,
        f"Added +{payload.quantity} units to {prod.sku}; new stock={prod.stock_qty}",
    )
    db.commit()
    db.refresh(purchase)
    invalidate_forecast_cache()
    return purchase


@app.get("/api/inventory/purchases", response_model=List[StockPurchaseOut])
def list_purchases(
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner", "inventory_manager")),
):
    return db.query(StockPurchase).order_by(StockPurchase.created_at.desc()).limit(limit).all()


# --- POS & Sales ---

@app.post("/api/sales", response_model=SaleOut, status_code=status.HTTP_201_CREATED)
def create_sale(
    payload: SaleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    subtotal = 0.0
    sale_items: List[SaleItem] = []

    for item in payload.items:
        prod = db.query(Product).filter(Product.id == item.product_id, Product.is_active.is_(True)).first()
        if not prod:
            raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found")
        if prod.stock_qty < item.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock for '{prod.name_en}': available {prod.stock_qty}, requested {item.quantity}",
            )
        prod.stock_qty -= item.quantity
        line_total = round(prod.selling_price * item.quantity, 2)
        subtotal += line_total
        sale_items.append(
            SaleItem(
                product_id=prod.id,
                quantity=item.quantity,
                unit_price=prod.selling_price,
                unit_cost=prod.cost_price,
                line_total=line_total,
            )
        )

    subtotal = round(subtotal, 2)
    if payload.discount > subtotal:
        raise HTTPException(status_code=400, detail="Discount cannot exceed subtotal")

    total_amount = round(subtotal - payload.discount, 2)
    receipt_no = f"RCP-{int(datetime.now(timezone.utc).timestamp() * 1000)}"

    sale = Sale(
        receipt_no=receipt_no,
        cashier_id=current_user.id,
        payment_method=payload.payment_method,
        subtotal=subtotal,
        discount=payload.discount,
        total_amount=total_amount,
        status="completed",
        items=sale_items,
    )
    db.add(sale)
    db.flush()
    log_audit(db, current_user.id, "CREATE_SALE", "sale", sale.id, f"{sale.receipt_no} total={sale.total_amount}")
    db.commit()
    invalidate_forecast_cache()

    sale = (
        db.query(Sale)
        .options(joinedload(Sale.cashier), joinedload(Sale.items).joinedload(SaleItem.product))
        .filter(Sale.id == sale.id)
        .first()
    )
    if not sale:
        raise HTTPException(status_code=500, detail="Failed to load created sale")
    return serialize_sale(sale)


@app.get("/api/sales", response_model=List[SaleOut])
def list_sales(
    limit: int = Query(default=30, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    sales = (
        db.query(Sale)
        .options(joinedload(Sale.cashier), joinedload(Sale.items).joinedload(SaleItem.product))
        .order_by(Sale.created_at.desc())
        .limit(limit)
        .all()
    )
    return [serialize_sale(s) for s in sales]


def _as_utc(dt: datetime) -> datetime:
    """SQLite returns naive datetimes; tag them as UTC so browsers show the right local time."""
    if dt.tzinfo:
        return dt
    return dt.replace(tzinfo=timezone.utc)


def _serialize_shift(s: CashierShift, expected_override: Optional[float] = None) -> CashierShiftOut:
    return CashierShiftOut(
        id=s.id,
        cashier_id=s.cashier_id,
        cashier_name=s.cashier.full_name if s.cashier else "Cashier",
        opening_cash=s.opening_cash,
        closing_cash=s.closing_cash,
        expected_cash=expected_override if expected_override is not None else s.expected_cash,
        variance=s.variance,
        notes=s.notes,
        status=s.status,
        opened_at=_as_utc(s.opened_at),
        closed_at=_as_utc(s.closed_at) if s.closed_at else None,
    )


def _cash_sales_since(db: Session, cashier_id: int, since: datetime) -> float:
    since_utc = since if since.tzinfo else since.replace(tzinfo=timezone.utc)
    total = (
        db.query(func.coalesce(func.sum(Sale.total_amount), 0.0))
        .filter(
            Sale.cashier_id == cashier_id,
            Sale.status == "completed",
            Sale.payment_method == "cash",
            Sale.created_at >= since_utc,
        )
        .scalar()
    )
    return round(float(total or 0.0), 2)


@app.get("/api/sales/my-shift")
def get_my_shift_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    sales = (
        db.query(Sale)
        .filter(
            Sale.cashier_id == current_user.id,
            Sale.status == "completed",
            Sale.created_at >= today_start,
        )
        .all()
    )
    by_method = {"cash": 0.0, "telebirr": 0.0, "bank_transfer": 0.0}
    for s in sales:
        by_method[s.payment_method] = round(by_method.get(s.payment_method, 0.0) + s.total_amount, 2)

    active = (
        db.query(CashierShift)
        .options(joinedload(CashierShift.cashier))
        .filter(CashierShift.cashier_id == current_user.id, CashierShift.status == "open")
        .order_by(CashierShift.opened_at.desc())
        .first()
    )
    active_out = None
    if active:
        expected = round(active.opening_cash + _cash_sales_since(db, current_user.id, active.opened_at), 2)
        active_out = _serialize_shift(active, expected_override=expected)

    last_closed = (
        db.query(CashierShift)
        .options(joinedload(CashierShift.cashier))
        .filter(CashierShift.cashier_id == current_user.id, CashierShift.status == "closed")
        .order_by(CashierShift.closed_at.desc())
        .first()
    )

    return {
        "cashier_name": current_user.full_name,
        "date": today_start.date().isoformat(),
        "transaction_count": len(sales),
        "total_sales": round(sum(s.total_amount for s in sales), 2),
        "by_payment_method": by_method,
        "active_shift": active_out,
        "last_closed_shift": _serialize_shift(last_closed) if last_closed else None,
    }


@app.post("/api/sales/shift/open", response_model=CashierShiftOut, status_code=status.HTTP_201_CREATED)
def open_cashier_shift(
    payload: ShiftOpenRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = (
        db.query(CashierShift)
        .filter(CashierShift.cashier_id == current_user.id, CashierShift.status == "open")
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="You already have an open shift. Close it first.")
    shift = CashierShift(
        cashier_id=current_user.id,
        opening_cash=round(payload.opening_cash, 2),
        status="open",
    )
    db.add(shift)
    db.flush()
    log_audit(db, current_user.id, "OPEN_SHIFT", "shift", shift.id, f"Opening cash: {shift.opening_cash:.2f} ETB")
    db.commit()
    db.refresh(shift)
    shift.cashier = current_user
    return _serialize_shift(shift, expected_override=shift.opening_cash)


@app.post("/api/sales/shift/close", response_model=CashierShiftOut)
def close_cashier_shift(
    payload: ShiftCloseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shift = (
        db.query(CashierShift)
        .options(joinedload(CashierShift.cashier))
        .filter(CashierShift.cashier_id == current_user.id, CashierShift.status == "open")
        .order_by(CashierShift.opened_at.desc())
        .first()
    )
    if not shift:
        raise HTTPException(status_code=400, detail="No open shift found to close.")

    cash_sales = _cash_sales_since(db, current_user.id, shift.opened_at)
    expected = round(shift.opening_cash + cash_sales, 2)
    closing = round(payload.closing_cash, 2)
    variance = round(closing - expected, 2)

    shift.closing_cash = closing
    shift.expected_cash = expected
    shift.variance = variance
    shift.notes = payload.notes.strip() if payload.notes else None
    shift.status = "closed"
    shift.closed_at = datetime.now(timezone.utc)

    log_audit(
        db,
        current_user.id,
        "CLOSE_SHIFT",
        "shift",
        shift.id,
        f"Expected {expected:.2f}, Counted {closing:.2f}, Variance {variance:+.2f} ETB",
    )
    db.commit()
    db.refresh(shift)
    return _serialize_shift(shift)


@app.get("/api/sales/shifts", response_model=List[CashierShiftOut])
def list_shifts(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Owner sees every shift; other roles see only their own."""
    q = db.query(CashierShift).options(joinedload(CashierShift.cashier))
    if current_user.role != "owner":
        q = q.filter(CashierShift.cashier_id == current_user.id)
    shifts = q.order_by(CashierShift.opened_at.desc()).limit(limit).all()
    out = []
    for s in shifts:
        expected = None
        if s.status == "open":
            expected = round(s.opening_cash + _cash_sales_since(db, s.cashier_id, s.opened_at), 2)
        out.append(_serialize_shift(s, expected_override=expected))
    return out


def _void_sale_record(db: Session, sale: Sale, actor: User) -> None:
    """Restore stock and mark a completed sale as voided."""
    if sale.status == "voided":
        raise HTTPException(status_code=400, detail="Sale is already voided")
    for it in sale.items:
        if it.product:
            it.product.stock_qty += it.quantity
    sale.status = "voided"
    log_audit(db, actor.id, "VOID_SALE", "sale", sale.id, f"Voided {sale.receipt_no}")


@app.post("/api/sales/{sale_id}/void", response_model=SaleOut)
def void_sale(
    sale_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    sale = (
        db.query(Sale)
        .options(joinedload(Sale.cashier), joinedload(Sale.items).joinedload(SaleItem.product))
        .filter(Sale.id == sale_id)
        .first()
    )
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    _void_sale_record(db, sale, current_user)
    db.commit()
    db.refresh(sale)
    invalidate_forecast_cache()
    return serialize_sale(sale)


# --- Automated Financial Reporting (Owner Only) ---

@app.get("/api/finance/expenses", response_model=List[ExpenseOut])
def list_expenses(
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    return db.query(Expense).order_by(Expense.expense_date.desc()).limit(limit).all()


@app.post("/api/finance/expenses", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def create_expense(
    payload: ExpenseCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    exp = Expense(
        category=payload.category,
        description=payload.description,
        amount=payload.amount,
        recorded_by=current_user.id,
    )
    db.add(exp)
    db.flush()
    log_audit(db, current_user.id, "CREATE_EXPENSE", "expense", exp.id, f"{exp.category}: {exp.amount}")
    db.commit()
    db.refresh(exp)
    return exp


@app.get("/api/finance/pnl")
def get_pnl(
    period: str = Query(default="monthly", pattern=PERIOD_PATTERN),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    return compute_pnl(db, period=period)


@app.get("/api/finance/export/csv")
def download_pnl_csv(
    period: str = Query(default="monthly", pattern=PERIOD_PATTERN),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    pnl = compute_pnl(db, period=period)
    data = export_pnl_csv(pnl)
    return Response(
        content=data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="pnl_{period}.csv"'},
    )


@app.get("/api/finance/export/pdf")
def download_pnl_pdf(
    period: str = Query(default="monthly", pattern=PERIOD_PATTERN),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    pnl = compute_pnl(db, period=period)
    data = export_pnl_pdf(pnl)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="pnl_{period}.pdf"'},
    )


# --- AI Sales Forecasting & Smart Reordering (Owner & Inventory Manager) ---

def _runs_out_text(days: Optional[int]) -> str:
    if days is None:
        return "Running low"
    if days < 1:
        return "Runs out today"
    return f"Runs out in about {days} day{'' if days == 1 else 's'}"


@app.get("/api/forecast/weekly")
def get_weekly_forecast(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner", "inventory_manager")),
):
    return generate_weekly_forecasts(db)


@app.post("/api/forecast/retrain")
def retrain_forecast_model(
    _: User = Depends(require_roles("owner", "inventory_manager")),
):
    metrics = retrain_demand_model()
    return {"status": "retrained", "model_info": metrics}


@app.get("/api/dashboard/charts")
def get_overview_charts(
    tz: int = Query(default=180, ge=-720, le=840),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return overview_charts(db, current_user, tz)


@app.get("/api/insights")
def get_insights(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    return {"slow_stock": slow_stock(db), "unusual": unusual_activity(db)}


@app.get("/api/audit-logs", response_model=List[AuditLogOut])
def list_audit_logs(
    limit: int = Query(default=40, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
    users_by_id = {u.id: u.username for u in db.query(User).all()}
    return [
        AuditLogOut(
            id=lg.id,
            user_id=lg.user_id,
            username=users_by_id.get(lg.user_id, "unknown"),
            action=lg.action,
            entity_type=lg.entity_type,
            entity_id=lg.entity_id,
            details=lg.details,
            created_at=lg.created_at,
        )
        for lg in logs
    ]


@app.get("/api/dashboard/overview")
def get_owner_overview(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    daily_pnl = compute_pnl(db, period="daily")
    monthly_pnl = compute_pnl(db, period="monthly")
    low_stock_count = (
        db.query(Product)
        .filter(Product.is_active.is_(True), Product.stock_qty <= Product.min_stock_threshold)
        .count()
    )
    forecast_summary = generate_weekly_forecasts(db)["summary"]

    top_rows = (
        db.query(
            Product.id,
            Product.name_en,
            Product.name_am,
            func.sum(SaleItem.quantity).label("units_sold"),
            func.sum(SaleItem.line_total).label("revenue"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .filter(Sale.status == "completed")
        .group_by(Product.id, Product.name_en, Product.name_am)
        .order_by(func.sum(SaleItem.line_total).desc())
        .limit(5)
        .all()
    )

    return {
        "today_revenue": daily_pnl["revenue"],
        "today_net_profit": daily_pnl["net_profit"],
        "today_transactions": daily_pnl["transaction_count"],
        "monthly_revenue": monthly_pnl["revenue"],
        "monthly_net_profit": monthly_pnl["net_profit"],
        "low_stock_count": low_stock_count,
        "urgent_reorder_count": forecast_summary["reorder_now_count"],
        "top_products": [
            {
                "product_id": r.id,
                "name_en": r.name_en,
                "name_am": r.name_am,
                "units_sold": int(r.units_sold or 0),
                "revenue": round(float(r.revenue or 0.0), 2),
            }
            for r in top_rows
        ],
    }


# --- Notifications, Business Settings & Database Backup ---

@app.get("/api/notifications")
def get_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    items = []
    low_stock = (
        db.query(Product)
        .filter(Product.is_active.is_(True), Product.stock_qty <= Product.min_stock_threshold)
        .order_by(Product.stock_qty.asc())
        .all()
    )
    for p in low_stock:
        items.append(
            {
                "id": f"low-{p.id}",
                "type": "low_stock",
                "title": f"Low Stock: {p.name_en}",
                "message": f"{p.stock_qty} {p.unit} remaining (min {p.min_stock_threshold})",
                "target_tab": "inventory" if current_user.role != "cashier" else "pos",
            }
        )

    if current_user.role in ("owner", "inventory_manager"):
        fc = generate_weekly_forecasts(db)["forecasts"]
        for f in fc:
            if f["urgency"] == "reorder_now":
                items.append(
                    {
                        "id": f"ai-{f['product_id']}",
                        "type": "ai_reorder",
                        "title": f"Reorder: {f['name_en']}",
                        "message": f"{_runs_out_text(f['days_of_stock'])}. Order {f['suggested_reorder_qty']} {f['unit']}.",
                        "target_tab": "forecast",
                    }
                )

    reports_q = (
        db.query(StaffReport)
        .options(joinedload(StaffReport.sender))
        .filter(
            StaffReport.status == "open",
            StaffReport.sender_id != current_user.id,
        )
    )
    if current_user.role != "owner":
        reports_q = reports_q.filter(
            or_(StaffReport.target_role == "all", StaffReport.target_role == current_user.role)
        )
    open_reports = reports_q.order_by(StaffReport.created_at.desc()).limit(15).all()
    for r in open_reports:
        sender_label = r.sender.full_name if r.sender else "Staff"
        items.append(
            {
                "id": f"report-{r.id}",
                "type": "staff_report",
                "title": f"{sender_label}: {r.title}",
                "message": r.message[:90],
                "target_tab": "reports",
            }
        )
    return {"unread_count": len(items), "notifications": items}


# --- Internal Staff Communication & Issue Reporting ---

def _serialize_report(r: StaffReport) -> StaffReportOut:
    return StaffReportOut(
        id=r.id,
        sender_id=r.sender_id,
        sender_name=r.sender.full_name if r.sender else "Unknown",
        sender_role=r.sender.role if r.sender else "cashier",
        target_role=r.target_role,
        report_type=r.report_type,
        title=r.title,
        message=r.message,
        product_id=r.product_id,
        product_name=r.product.name_en if r.product else None,
        sale_id=r.sale_id,
        receipt_no=r.sale.receipt_no if r.sale else None,
        status=r.status,
        resolution_note=r.resolution_note,
        resolved_by=r.resolved_by,
        resolver_name=r.resolver.full_name if r.resolver else None,
        created_at=r.created_at,
        updated_at=r.updated_at,
    )


@app.get("/api/reports", response_model=List[StaffReportOut])
def list_staff_reports(
    status_filter: Optional[str] = Query(default=None),
    report_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(StaffReport).options(
        joinedload(StaffReport.sender),
        joinedload(StaffReport.resolver),
        joinedload(StaffReport.product),
        joinedload(StaffReport.sale),
    )
    if current_user.role != "owner":
        q = q.filter(
            or_(
                StaffReport.sender_id == current_user.id,
                StaffReport.target_role == "all",
                StaffReport.target_role == current_user.role,
            )
        )
    if status_filter:
        q = q.filter(StaffReport.status == status_filter)
    if report_type:
        q = q.filter(StaffReport.report_type == report_type)
    reports = q.order_by(StaffReport.created_at.desc()).limit(200).all()
    return [_serialize_report(r) for r in reports]


@app.post("/api/reports", response_model=StaffReportOut, status_code=status.HTTP_201_CREATED)
def create_staff_report(
    payload: StaffReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.product_id is not None:
        prod = db.query(Product).filter(Product.id == payload.product_id).first()
        if not prod:
            raise HTTPException(status_code=404, detail="Referenced product not found")
    if payload.sale_id is not None:
        sale = db.query(Sale).filter(Sale.id == payload.sale_id).first()
        if not sale:
            raise HTTPException(status_code=404, detail="Referenced sale not found")

    report = StaffReport(
        sender_id=current_user.id,
        target_role=payload.target_role,
        report_type=payload.report_type,
        title=payload.title.strip(),
        message=payload.message.strip(),
        product_id=payload.product_id,
        sale_id=payload.sale_id,
        status="open",
    )
    db.add(report)
    db.flush()
    log_audit(
        db,
        current_user.id,
        "CREATE_REPORT",
        "staff_report",
        report.id,
        f"{report.report_type} -> {report.target_role}: {report.title}",
    )
    db.commit()
    db.refresh(report)
    loaded = (
        db.query(StaffReport)
        .options(
            joinedload(StaffReport.sender),
            joinedload(StaffReport.resolver),
            joinedload(StaffReport.product),
            joinedload(StaffReport.sale),
        )
        .filter(StaffReport.id == report.id)
        .first()
    )
    return _serialize_report(loaded)  # type: ignore[arg-type]


@app.patch("/api/reports/{report_id}/status", response_model=StaffReportOut)
def update_staff_report_status(
    report_id: int,
    payload: StaffReportUpdateStatus,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = (
        db.query(StaffReport)
        .options(
            joinedload(StaffReport.sender),
            joinedload(StaffReport.resolver),
            joinedload(StaffReport.product),
            joinedload(StaffReport.sale).joinedload(Sale.items).joinedload(SaleItem.product),
        )
        .filter(StaffReport.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    if current_user.role == "cashier" and report.target_role not in ("all", "cashier"):
        raise HTTPException(status_code=403, detail="Only managers or owners can update this report")

    if payload.approve_void:
        if current_user.role != "owner":
            raise HTTPException(status_code=403, detail="Only the owner can approve a sale void")
        if not report.sale:
            raise HTTPException(status_code=400, detail="This report has no linked sale to void")
        _void_sale_record(db, report.sale, current_user)
        invalidate_forecast_cache()

    report.status = payload.status
    report.resolution_note = payload.resolution_note.strip() if payload.resolution_note else report.resolution_note
    report.resolved_by = current_user.id
    report.updated_at = datetime.now(timezone.utc)
    log_audit(
        db,
        current_user.id,
        "UPDATE_REPORT",
        "staff_report",
        report.id,
        f"Status -> {payload.status}" + (" (void approved)" if payload.approve_void else ""),
    )
    db.commit()
    db.refresh(report)
    return _serialize_report(report)


@app.get("/api/settings", response_model=BusinessSettingsOut)
def get_business_settings(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    cfg = db.query(BusinessSettings).filter(BusinessSettings.id == 1).first()
    if not cfg:
        cfg = BusinessSettings(id=1)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


@app.patch("/api/settings", response_model=BusinessSettingsOut)
def update_business_settings(
    payload: BusinessSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("owner")),
):
    cfg = db.query(BusinessSettings).filter(BusinessSettings.id == 1).first()
    if not cfg:
        cfg = BusinessSettings(id=1)
        db.add(cfg)
        db.flush()
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(cfg, k, v)
    log_audit(db, current_user.id, "UPDATE_SETTINGS", "settings", 1, f"Updated: {list(updates.keys())}")
    db.commit()
    db.refresh(cfg)
    invalidate_forecast_cache()
    return cfg


@app.get("/api/admin/backup-db")
def download_database_backup(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("owner")),
):
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    if IS_SQLITE:
        if not os.path.exists(DB_PATH):
            raise HTTPException(status_code=404, detail="Database file not found")
        with open(DB_PATH, "rb") as f:
            data = f.read()
        return Response(
            content=data,
            media_type="application/octet-stream",
            headers={"Content-Disposition": f'attachment; filename="smart_business_backup_{stamp}.db"'},
        )

    # Postgres / Supabase JSON snapshot backup
    snapshot = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "products": [
            {"id": p.id, "sku": p.sku, "name_en": p.name_en, "name_am": p.name_am, "stock_qty": p.stock_qty, "selling_price": p.selling_price}
            for p in db.query(Product).all()
        ],
        "suppliers": [
            {"id": s.id, "name": s.name, "phone": s.phone, "address": s.address}
            for s in db.query(Supplier).all()
        ],
        "sales": [
            {"id": s.id, "receipt_no": s.receipt_no, "total_amount": s.total_amount, "payment_method": s.payment_method, "status": s.status, "created_at": s.created_at.isoformat()}
            for s in db.query(Sale).all()
        ],
        "expenses": [
            {"id": e.id, "category": e.category, "description": e.description, "amount": e.amount, "expense_date": e.expense_date.isoformat()}
            for e in db.query(Expense).all()
        ],
    }
    return Response(
        content=json.dumps(snapshot, indent=2).encode("utf-8"),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="smart_business_backup_{stamp}.json"'},
    )
