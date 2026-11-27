# Security

Implemented: bcrypt passwords; JWT with expiry; backend RBAC on every admin endpoint; role never accepted from the client; login/forgot-password rate limiting (in-process); enumeration-safe login and reset; single-use reset tokens; Pydantic validation; parameterised queries; server-side price and total calculation (client prices ignored); duplicate payment reference and double-review protection; CSV formula-injection escaping; image uploads decoded, size-limited and re-encoded to WebP; strict CORS; security headers on the API and a CSP on the frontend; docs endpoints disabled in production; generic 500 responses; production refuses to start with a weak `JWT_SECRET`; audit log of significant actions.

Known limitations / do before launch:
1. The JWT is kept in `localStorage`, so an XSS bug would expose it. The CSP reduces the risk; moving to an httpOnly cookie plus CSRF protection is recommended.
2. The rate limiter is per-process. Use Redis or a proxy-level limit with more than one worker.
3. Email verification exists but is not enforced at checkout.
4. Run `pip-audit` / `npm audit` and get an independent penetration test before taking real money.
5. Back up PostgreSQL daily (`pg_dump`), test restores, keep backups encrypted and off-host. Restore: create an empty database, `pg_restore`, then `alembic upgrade head`.
