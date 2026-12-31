from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    username: str
    password: str


class UserOut(BaseModel):
    id: int
    username: str
    full_name: str
    email: Optional[str] = None
    role: str
    is_active: bool

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    full_name: str = Field(min_length=2, max_length=120)
    email: Optional[str] = Field(default=None, max_length=120)
    role: str = Field(pattern="^(owner|inventory_manager|cashier)$")
    password: str = Field(min_length=4, max_length=100)


class SupplierCreate(BaseModel):
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None


class SupplierOut(SupplierCreate):
    id: int

    class Config:
        from_attributes = True


class ProductCreate(BaseModel):
    sku: str = Field(min_length=2, max_length=50)
    name_en: str = Field(min_length=1, max_length=150)
    name_am: str = Field(min_length=1, max_length=150)
    category: str = "General"
    unit: str = "pcs"
    cost_price: float = Field(gt=0)
    selling_price: float = Field(gt=0)
    stock_qty: int = Field(ge=0, default=0)
    min_stock_threshold: int = Field(ge=0, default=10)
    image_url: Optional[str] = None
    supplier_id: Optional[int] = None


class ProductUpdate(BaseModel):
    name_en: Optional[str] = None
    name_am: Optional[str] = None
    category: Optional[str] = None
    unit: Optional[str] = None
    cost_price: Optional[float] = Field(default=None, gt=0)
    selling_price: Optional[float] = Field(default=None, gt=0)
    min_stock_threshold: Optional[int] = Field(default=None, ge=0)
    image_url: Optional[str] = None
    supplier_id: Optional[int] = None
    is_active: Optional[bool] = None


class ProductOut(BaseModel):
    id: int
    sku: str
    name_en: str
    name_am: str
    category: str
    unit: str
    cost_price: Optional[float] = None  # Hidden from cashier role
    selling_price: float
    stock_qty: int
    min_stock_threshold: int
    image_url: Optional[str] = None
    supplier_id: Optional[int]
    is_active: bool
    is_low_stock: bool = False

    class Config:
        from_attributes = True


class StockInRequest(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)
    unit_cost: Optional[float] = Field(default=None, gt=0)
    supplier_id: Optional[int] = None
    notes: Optional[str] = None


class StockPurchaseOut(BaseModel):
    id: int
    product_id: int
    supplier_id: Optional[int]
    quantity: int
    unit_cost: float
    total_cost: float
    recorded_by: int
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class SaleItemIn(BaseModel):
    product_id: int
    quantity: int = Field(gt=0)


class SaleCreate(BaseModel):
    items: List[SaleItemIn] = Field(min_length=1)
    payment_method: str = Field(default="cash", pattern="^(cash|telebirr|bank_transfer)$")
    discount: float = Field(default=0.0, ge=0)


class SaleItemOut(BaseModel):
    id: int
    product_id: int
    product_name_en: str
    product_name_am: str
    quantity: int
    unit_price: float
    line_total: float


class SaleOut(BaseModel):
    id: int
    receipt_no: str
    cashier_id: int
    cashier_name: str
    payment_method: str
    subtotal: float
    discount: float
    total_amount: float
    status: str
    created_at: datetime
    items: List[SaleItemOut]


class ExpenseCreate(BaseModel):
    category: str = Field(pattern="^(rent|utilities|salary|transport|other)$")
    description: str = Field(min_length=2, max_length=200)
    amount: float = Field(gt=0)


class ExpenseOut(BaseModel):
    id: int
    category: str
    description: str
    amount: float
    recorded_by: int
    expense_date: datetime

    class Config:
        from_attributes = True


class AuditLogOut(BaseModel):
    id: int
    user_id: int
    username: str
    action: str
    entity_type: str
    entity_id: Optional[int]
    details: Optional[str]
    created_at: datetime


class ProfileUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: Optional[str] = Field(default=None, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=4, max_length=100)


class ForgotPasswordRequest(BaseModel):
    username: str


class ResetPasswordRequest(BaseModel):
    username: str
    code: str
    new_password: str = Field(min_length=4, max_length=100)


class BusinessSettingsOut(BaseModel):
    shop_name: str
    phone: str
    address: str
    currency: str
    default_safety_pct: int
    auto_lock_minutes: int

    class Config:
        from_attributes = True


class BusinessSettingsUpdate(BaseModel):
    shop_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = None
    address: Optional[str] = None
    default_safety_pct: Optional[int] = Field(default=None, ge=5, le=100)
    auto_lock_minutes: Optional[int] = Field(default=None, ge=0, le=120)


class StaffReportCreate(BaseModel):
    target_role: Literal["all", "owner", "inventory_manager", "cashier"] = "all"
    report_type: Literal["low_stock", "void_request", "damaged_stock", "shift_note", "general"] = "general"
    title: str = Field(min_length=2, max_length=150)
    message: str = Field(min_length=2, max_length=1000)
    product_id: Optional[int] = None
    sale_id: Optional[int] = None


class StaffReportUpdateStatus(BaseModel):
    status: Literal["acknowledged", "resolved", "rejected"]
    resolution_note: Optional[str] = Field(default=None, max_length=500)
    approve_void: bool = False


class StaffReportOut(BaseModel):
    id: int
    sender_id: int
    sender_name: str
    sender_role: str
    target_role: str
    report_type: str
    title: str
    message: str
    product_id: Optional[int]
    product_name: Optional[str]
    sale_id: Optional[int]
    receipt_no: Optional[str]
    status: str
    resolution_note: Optional[str]
    resolved_by: Optional[int]
    resolver_name: Optional[str]
    created_at: datetime
    updated_at: datetime


class ShiftOpenRequest(BaseModel):
    opening_cash: float = Field(ge=0)


class ShiftCloseRequest(BaseModel):
    closing_cash: float = Field(ge=0)
    notes: Optional[str] = Field(default=None, max_length=500)


class CashierShiftOut(BaseModel):
    id: int
    cashier_id: int
    cashier_name: str
    opening_cash: float
    closing_cash: Optional[float]
    expected_cash: Optional[float]
    variance: Optional[float]
    notes: Optional[str]
    status: str
    opened_at: datetime
    closed_at: Optional[datetime]
