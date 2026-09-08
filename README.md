# Prestige One Events

Nuxt 4 / Vue 3 / TypeScript / PostgreSQL. Public event registration, configurable forms, confirmation email and optional QR tickets, event-day check-in, company review, staff management and registration reports.

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.admin.env.example` to `.admin.env` and put the existing PostgreSQL administrator password in `PGADMIN_URL`. Never commit this file.
3. Run `npm run db:provision`. It creates/assigns `po_rsvp_v2`, creates the least-privilege `po_rsvp_app` login with generated credentials, writes the local `.env`, applies the schema, creates the first dashboard administrator, and imports the existing company and staff data. It refuses to overwrite an existing `.env` or database role.
4. For future schema/data setup runs, use `npm run db:setup` with the generated `.env`.
5. Add `APP_BASE_URL`, a strong `FORM_SIGNING_SECRET`, and the Brevo `SMTP_*` values shown in `.env.example`. SMTP can be left incomplete during development; registrations are still saved and email delivery is marked as skipped.
6. Run `npm run dev` and open http://127.0.0.1:3100.
7. Sign in using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the local `.env`, configure Settings, create an event, and publish its public URL.

## Verification

`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## Data and behavior

- Every registration belongs to an immutable event ID; URLs use unique slugs.
- Name and email are always required. Admins can reorder standard fields and add text, long-text, select and consent fields per event.
- The bundled `data/companies.json` list is imported in 500-row batches during setup. Admins can also upload JSON from Company Directory; names are normalized, deduplicated and saved as approved companies. Custom registration names remain pending until approved.
- Capacity includes the registrant and their guests. Confirmed and attended entries reserve places. Cancellation releases places and promotes the earliest waitlisted group that fits.
- Registration retries are idempotent. Active duplicate email registrations within an event are rejected. Signed form tokens, a hidden honeypot, minimum completion time and per-IP limits reduce automated spam without CAPTCHA.
- Confirmation email is controlled per event. QR tickets are attached only for confirmed registrations when QR is enabled. Guests receive an opaque self-service link to view, resend or cancel.
- The check-in screen accepts QR values or references and prevents duplicate admission.
- Admin can access all events; manager and viewer accounts require event_access assignments. Viewer cannot modify entries.
- CSV export is authorized and capped at 10,000 entries. It neutralizes spreadsheet formulas.
- Report summaries and paginated rows are returned by combined queries. Registration name, company and reference searches use trigram indexes.
- Every event stores its own required background image; older events are backfilled during migration. Public branding and guest-facing text are editable in the admin UI. Tracking accepts validated Google Tag Manager, Google Analytics and Meta Pixel IDs on public pages. Admin updates show reusable success and error toasts.
- Private responses are not publicly cached. Public company search returns at most 20 matches after a debounce.
- Database schema migrations run during setup, not on submissions.

## Deployment

Run `npm run db:setup` against the target database before deploying this version. On Vercel, add every value from `.env.example`, use the pooled Neon connection URL for `DATABASE_URL`, and set `APP_BASE_URL` to the public HTTPS origin. Build with `npm run build`.

Keep Vercel and PostgreSQL in the same region. Production sessions require secure cookies. The reverse proxy must preserve the application origin and apply request body limits. Configure trusted proxy/IP handling before relying on per-IP rate limits. Keep database backups and periodically delete expired sessions and rate-limit rows.

Existing WordPress registrations are not imported automatically. The separate KPI and lead-assignment portal remains future work.
