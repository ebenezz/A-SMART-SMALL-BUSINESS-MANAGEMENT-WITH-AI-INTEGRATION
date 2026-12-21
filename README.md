# Smart Small Business Management System with AI Integration

A bilingual (**English & አማርኛ / Amharic**) small business management platform featuring automated Point-of-Sale (POS), real-time inventory control, automated Profit & Loss (P&L) financial reporting, role-based access control (3 roles), and **AI-powered weekly sales forecasting** for smart reordering.

---

## Core Features
- **3-Role RBAC:**
  - **Owner / Admin** (`owner` / `owner123`): Full access to POS, Inventory, AI Forecast, Financial Reports (P&L + CSV/PDF export), Staff Accounts, and Audit Logs.
  - **Inventory Manager** (`manager` / `manager123`): Product catalog, Stock-In restocking, Low-Stock alerts, and AI Reorder Recommendations.
  - **Cashier** (`cashier` / `cashier123`): Fast bilingual POS checkout, payment methods (Cash, Telebirr, Bank Transfer), and receipts (cost prices and P&L hidden).
- **AI Next-Week Demand Forecasting:**
  - Uses Exponential Smoothing with day-of-week seasonality (plus a moving-average cold-start fallback for new items).
  - Calculates `Suggested Reorder Qty = Predicted 7-Day Demand + Safety Stock - Current Stock`.
  - Reports backtest **MAE** and **MAPE** accuracy metrics.
- **Automated Financial Reporting:**
  - Computes Daily, Weekly, and Monthly **Revenue − COGS − Expenses = Net Profit**.
  - Logs operating expenses and exports P&L reports to **CSV** and **PDF**.
- **Bilingual UI (`EN ↔ አማርኛ`):**
  - Instant header language switch and bilingual product search.

---

## Quick Start

### 1. Backend (FastAPI + SQLite)
```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
backend/.venv/bin/uvicorn app.main:app --app-dir backend --reload --port 8000
```
On first startup, the backend automatically creates `backend/smart_business.db` and seeds 16 bilingual products, 3 roles, operating expenses, and 60 days of historical sales.

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 3. Run Tests
```bash
backend/.venv/bin/pytest -v backend/tests
```

---

## 5-Minute Advisor Demo Script
1. **Sign in as Cashier** (`cashier` / `cashier123`) → Toggle **አማርኛ**, search a product in Amharic or English, complete a sale, and show the printable receipt. Point out that Cost Price, Financial Reports, and AI Forecast are hidden.
2. **Sign in as Inventory Manager** (`manager` / `manager123`) → Open **Inventory** to show stock deducted automatically and low-stock alerts. Open **AI Forecast** to show next-week demand predictions, MAE/MAPE accuracy, and **Reorder Now** suggestions, then perform a **Stock-In** on a low-stock item.
3. **Sign in as Owner** (`owner` / `owner123`) → Open **Financial Reports** to show the updated P&L, daily Revenue vs. Gross Profit trend chart, and export a **PDF/CSV** report. Open **Audit & Team** to show the immutable audit trail of every sale, stock-in, and void.
