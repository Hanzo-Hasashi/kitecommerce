# Deployment

Nothing has been deployed: no hosting accounts or credentials were available. Follow these steps, then complete the checklist.

## Database
Managed PostgreSQL (Neon, Supabase, Railway, RDS). `DATABASE_URL=postgresql+psycopg://USER:PASS@HOST/DB?sslmode=require`. Migrations were verified on SQLite only: run `alembic upgrade head` on a scratch PostgreSQL first.

## Backend (Render / Railway / Fly.io / any Docker host)
Build `backend/Dockerfile`. Env: `ENVIRONMENT=production`, `DATABASE_URL`, `JWT_SECRET` (32+ random chars), `CORS_ORIGINS=["https://your-frontend-domain"]`, `FRONTEND_URL`, optional `SMTP_*`, `MEDIA_DIR` on a persistent disk. The container runs migrations on start. Health check: `GET /health`. Create the first admin once: `SUPERUSER_PASSWORD=... python -m scripts.create_superuser you@domain`. `seed_demo` refuses to run in production.

## Images
Stored under `MEDIA_DIR`, served at `/media`; needs a persistent disk. For multi-instance or serverless hosting, replace `process_and_store` in `app/services/images.py` with an S3-compatible upload (R2, S3).

## Frontend (Vercel or Docker)
Root directory `frontend`. Build-time `NEXT_PUBLIC_API_URL=https://your-api-domain`; optional `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_MOBILE_MONEY_INSTRUCTIONS`, `NEXT_PUBLIC_BANK_INSTRUCTIONS`. HSTS is sent in production.

## Rollback
Redeploy the previous image/commit. For schema problems `alembic downgrade -1` only after a backup.

## Go-live checklist (yours to complete)
- [ ] Migrations run on PostgreSQL; `alembic check` clean
- [ ] Super admin created; default pricing rule and delivery zones added in the admin UI
- [ ] Frontend loads products from the production API (CORS ok)
- [ ] Register, log in, place a test order, verify payment, complete it
- [ ] Image upload persists across a redeploy
- [ ] SMTP configured and a test email received
- [ ] Payment instruction env vars set; terms page completed by the owner (returns, warranty)
- [ ] Backups scheduled and a restore tested
