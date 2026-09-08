# RSVP database

`rsvpv2_schema.sql` is a schema-only PostgreSQL export. It contains no users,
password hashes, sessions, registrations, or other production records.

For normal installations, copy `.env.example` to `.env`, fill in the values,
and run:

```bash
npm run db:setup
```

That command applies every file in `database/migrations`, creates the first
admin from environment variables, and imports these repeat-safe seeds:

- `database/seeds/staff.json`
- `data/companies.json`

To restore only the current schema into an empty PostgreSQL database:

```bash
psql "$DATABASE_URL" -f database/rsvpv2_schema.sql
```

After a schema-only restore, run `npm run db:setup` to record migrations and
load the seeds. Both company and staff imports ignore existing records.
