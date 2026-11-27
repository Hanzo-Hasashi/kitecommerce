# Architecture

Modular monolith: Next.js frontend (`frontend/`), FastAPI backend (`backend/`), PostgreSQL, local-disk media (swap for S3-compatible storage in production, see DEPLOYMENT.md).

## Backend layout
- `app/models/` SQLAlchemy models (36 tables plus saved products) split by domain: identity, catalog, suppliers, sourcing, orders, misc.
- `app/services/` business logic kept out of routes: `pricing.py` (Decimal pricing engine), `sourcing.py` (matching, freshness, comparison), `orders.py` (lifecycle, payments, refunds, completion), `rbac.py`, `notifications.py`, `images.py`, `audit.py`.
- `app/api/` thin FastAPI routers: auth, account, catalog (public + admin), suppliers, orders, support, admin_extra (users, zones, images, reports).
- `migrations/` Alembic. `scripts/` seed, superuser, live smoke test.

## Pricing engine
acquisition = supplier price + transport + delivery charge + transaction cost + other expenses + operational charge.
Rule kinds: fixed profit, markup % on cost, margin % of selling price. Precedence: product > category > default. Selling price is rounded up to the next ngwee. Money is `Decimal`/`NUMERIC(12,2)` everywhere with explicit currency codes.

## Sourcing engine
Offers belong to an exact variant; spec-key matching (brand, model, model number, storage, RAM, colour, condition) never merges variants. Freshness: recently verified (<= `OFFER_RECENT_DAYS`), verification due (<= `OFFER_DUE_DAYS`), expired, unavailable. Only offers from verified suppliers that are fresh and in stock are eligible. The recommendation is the lowest total acquisition cost (ties: reliability, then lead time) and is advisory; staff choose manually. Each comparison is stored as an immutable snapshot.

## Product approval
draft -> pending_approval -> (variant approved against a chosen offer) approved -> published. Publishing requires every active variant to have an approved offer and price, and `products.approve`.

## Order lifecycle
placed -> confirmed (only after payment verified) -> supplier_verification -> reserved (needs assigned offer) -> procurement -> ready_for_dispatch -> dispatched -> delivered -> completed (via completion endpoint recording actual cost). Cancellation allowed before dispatch. Every transition writes status history and an audit log.

## Payments
Manual workflow: customer submits a reference (unique per method), staff verify or reject; a reviewed payment cannot be reviewed again. Refunds are capped at the amount paid. No gateway is integrated; `verify_payment` is the boundary where MTN MoMo / Airtel Money callbacks will plug in.

## Auth
bcrypt, JWT bearer (60 min), backend RBAC dependency on every admin route, login/reset rate limiting, single-use reset tokens. Self-registration can never assign a role.
