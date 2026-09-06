CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL,
 password_hash text NOT NULL, role text NOT NULL DEFAULT 'admin' CHECK(role IN ('admin','manager','viewer')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS events (
 id uuid PRIMARY KEY, slug text NOT NULL UNIQUE, title text NOT NULL,
 description text NOT NULL DEFAULT '', venue text NOT NULL DEFAULT '',
 starts_at timestamptz NOT NULL, ends_at timestamptz,
 timezone text NOT NULL DEFAULT 'Asia/Dubai',
 opens_at timestamptz, closes_at timestamptz,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','closed','archived')),
 capacity integer CHECK(capacity > 0), max_guests integer NOT NULL DEFAULT 5 CHECK(max_guests BETWEEN 1 AND 50),
 waitlist_enabled boolean NOT NULL DEFAULT false,
 required_fields jsonb NOT NULL DEFAULT '["name","email","phone","company"]',
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS event_access (
 event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(event_id,user_id)
);
CREATE TABLE IF NOT EXISTS companies (
 id uuid PRIMARY KEY, name text NOT NULL, normalized_name text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('approved','pending','archived')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS companies_name_prefix_idx ON companies(normalized_name text_pattern_ops) WHERE status = 'approved';
CREATE TABLE IF NOT EXISTS staff (
 id uuid PRIMARY KEY, name text NOT NULL, kind text NOT NULL CHECK(kind IN ('sales','bdm')),
 team text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT true,
 UNIQUE(name,kind)
);
CREATE TABLE IF NOT EXISTS registrations (
 id uuid PRIMARY KEY, reference text NOT NULL UNIQUE,
 event_id uuid NOT NULL REFERENCES events(id), company_id uuid REFERENCES companies(id),
 company_name text NOT NULL DEFAULT '', name text NOT NULL, email text NOT NULL,
 phone text NOT NULL DEFAULT '', attendee_type text NOT NULL CHECK(attendee_type IN ('Broker','Individual','Client')),
 sales_id uuid REFERENCES staff(id), bdm_id uuid REFERENCES staff(id),
 guest_count integer NOT NULL CHECK(guest_count BETWEEN 1 AND 50),
 message text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '',
 status text NOT NULL CHECK(status IN ('confirmed','waitlisted','cancelled','attended')),
 idempotency_key uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(event_id,idempotency_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS registration_active_email_idx ON registrations(event_id,lower(email)) WHERE status <> 'cancelled';
CREATE INDEX IF NOT EXISTS registration_event_date_idx ON registrations(event_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS registration_event_status_idx ON registrations(event_id,status);
CREATE INDEX IF NOT EXISTS registration_company_idx ON registrations(company_id);
CREATE TABLE IF NOT EXISTS audit_log (
 id bigserial PRIMARY KEY, user_id uuid REFERENCES users(id), event_id uuid REFERENCES events(id),
 action text NOT NULL, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rate_limits (
 key text PRIMARY KEY, hits integer NOT NULL DEFAULT 1, expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limit_expiry_idx ON rate_limits(expires_at);
