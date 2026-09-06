# Prestige One Events

Nuxt 4 / Vue 3 / TypeScript / PostgreSQL. Public event registration, event administration, company review, staff management and registration exports. No email or QR integration.

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.admin.env.example` to `.admin.env` and put the existing PostgreSQL administrator password in `PGADMIN_URL`. Never commit this file.
3. Run `npm run db:provision`. It creates/assigns `po_rsvp_v2`, creates the least-privilege `po_rsvp_app` login with generated credentials, writes the local `.env`, applies the schema, creates the first dashboard administrator, and imports the existing company and staff data. It refuses to overwrite an existing `.env` or database role.
4. For future schema/data setup runs, use `npm run db:setup` with the generated `.env`.
5. Run `npm run dev` and open http://127.0.0.1:3100.
6. Sign in using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the local `.env`, create an event, and publish its public URL.

## Verification

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Data and behavior

- Every registration belongs to an immutable event ID; URLs use unique slugs.
- Name and email are always required; other requirements are server controlled.
- Company names are normalized for deduplication. Custom names remain pending until approved.
- Capacity includes the registrant and their guests. Confirmed and attended entries reserve places. Cancellation releases places; waitlist promotion is manual.
- Registration retries are idempotent. Active duplicate email registrations within an event are rejected.
- Admin can access all events; manager and viewer accounts require event_access assignments. Viewer cannot modify entries.
- CSV export is authorized and capped at 10,000 entries. It neutralizes spreadsheet formulas.
- Private responses are not publicly cached. Public search returns at most 20 prefix matches, after a 200ms debounce.
- Database schema migrations run during setup, not on submissions.

## Deployment

Run `npm run build` and serve `.output/server/index.mjs` with `DATABASE_URL` in the environment. Use HTTPS, same-origin proxying, and PostgreSQL in the same region. Production sessions require secure cookies. The reverse proxy must preserve the application origin and apply request body limits. Configure trusted proxy/IP handling before deployment behind a proxy so rate limiting uses verified client IPs. Keep database backups and periodically delete expired sessions/rate_limits.

Existing WordPress registrations are not imported automatically. The source plugin remains intact. Large background exports, historical data import, company merge/aliases, a user-invitation interface, and advanced chart dashboards are follow-up work.
