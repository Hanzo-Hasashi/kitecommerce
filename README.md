# KiteCommerce

Inventory-free sourcing and reselling platform for Zambia (Lusaka, Monze, Choma).

## Status
Implemented and tested locally: FastAPI backend (37 tables, 2 Alembic migrations, RBAC), supplier management and verification, offer freshness, sourcing comparison, Decimal pricing engine, product approval and publishing, public catalogue with no cost data, server-priced cart and checkout, manual payment verification, order state machine with audit log, completion with realized profit, refunds, support tickets, saved products, addresses, verified-purchase reviews, password reset, email notifications (SMTP, attempts logged), image upload, reports with CSV export, and a Next.js storefront, customer account and admin dashboard.
Not done: production deployment (no accounts or credentials were available), payment gateways, SMS/WhatsApp, S3 storage, browser E2E tests. See docs/ROADMAP.md and docs/SECURITY.md.

## Run
    docker compose up -d db
    cd backend && pip install -r requirements-dev.txt
    cp ../.env.example .env
    alembic upgrade head
    python -m scripts.seed_demo            # development only
    SUPERUSER_PASSWORD='a-strong-password' python -m scripts.create_superuser you@example.com
    uvicorn app.main:app --reload          # docs at /docs
    python -m pytest -q

Migrations were verified on SQLite; run them against PostgreSQL before relying on them.

Frontend: `cd frontend && cp ../.env.example .env.local && npm install && npm run dev`. Full stack in Docker: `docker compose up --build`. More in `docs/`.

Google sign-in is enabled when `GOOGLE_CLIENT_ID` (backend) and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (frontend) are set to the same Google OAuth web client ID. Add each frontend origin (for example `http://localhost:3000`) to that client’s authorized JavaScript origins in Google Cloud Console. If no client ID is configured, the sign-in form explains that Google login is unavailable and keeps email authentication working.
