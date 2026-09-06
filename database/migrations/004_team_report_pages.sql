CREATE TABLE IF NOT EXISTS report_pages (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text NOT NULL,
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS report_page_events (
  report_page_id uuid NOT NULL REFERENCES report_pages(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  PRIMARY KEY (report_page_id, event_id)
);

CREATE TABLE IF NOT EXISTS report_sessions (
  token_hash text PRIMARY KEY,
  report_page_id uuid NOT NULL REFERENCES report_pages(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_sessions_expiry_idx ON report_sessions(expires_at);
CREATE INDEX IF NOT EXISTS report_page_events_event_idx ON report_page_events(event_id, report_page_id);
CREATE INDEX IF NOT EXISTS staff_filter_idx ON staff(kind, active, team, name);
CREATE INDEX IF NOT EXISTS companies_filter_idx ON companies(status, name, id);
CREATE INDEX IF NOT EXISTS registrations_lower_name_trgm_idx ON registrations USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS registrations_lower_email_trgm_idx ON registrations USING gin (lower(email) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS registrations_lower_company_trgm_idx ON registrations USING gin (lower(company_name) gin_trgm_ops);
