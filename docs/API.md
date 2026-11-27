# API
Base `/api/v1`; interactive docs at `/docs` outside production. Bearer token from `POST /auth/login`.
Public: `GET /catalog/products`, `/catalog/products/{slug}`, `/catalog/categories`, `/delivery-zones`; `POST /cart/validate`, `/checkout`; `GET /orders/track?reference&email`; `POST /orders/{ref}/payment`, `/support/tickets`, `/auth/register|login|forgot-password|reset-password|verify-email`.
Customer: `/auth/me`, `/me/orders|addresses|saved|tickets|reviews`.
Admin (permission): `/admin/dashboard` (reports.read), `/admin/suppliers*` (suppliers.*), `/admin/products*`, `/admin/variants/{id}/comparison|approve`, `/admin/pricing-rules|pricing/quote|delivery-zones` (pricing.manage), `/admin/orders*` (orders.*), `/admin/payments/{id}/review|refund` (payments.verify), `/admin/users*`, `/admin/support/*` (support.manage), `/admin/reports/summary|export.csv`, `/admin/audit-logs` (audit.read).
Roles: super_admin, administrator, sourcing_manager, order_manager, customer_support.
