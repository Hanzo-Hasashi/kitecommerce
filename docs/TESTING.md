# Testing
Backend: `cd backend && python -m pytest -q` (26 tests: pricing arithmetic, freshness and matching, the full business flow, RBAC and privilege escalation, price manipulation, duplicate payments, password reset, support, uploads, reports).
Live HTTP flow: start the API, then `ADMIN_EMAIL=... ADMIN_PASSWORD=... python -m scripts.smoke_e2e`.
Frontend: `cd frontend && npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.
Not covered: browser E2E (Playwright) and load testing; add before launch.
