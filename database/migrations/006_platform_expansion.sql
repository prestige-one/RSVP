-- RSVP platform expansion: configurable forms, email tickets, settings and check-in.
ALTER TABLE events ADD COLUMN IF NOT EXISTS qr_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE events ADD COLUMN IF NOT EXISTS confirmation_email_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE events ADD COLUMN IF NOT EXISTS hero_image_url text NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN IF NOT EXISTS page_content jsonb NOT NULL DEFAULT '{}';
ALTER TABLE events ADD COLUMN IF NOT EXISTS form_schema jsonb NOT NULL DEFAULT '[]';

UPDATE events
SET form_schema = jsonb_build_array(
  jsonb_build_object('key','name','type','text','label','Full name','enabled',true,'required',true,'placeholder','','help','','width','half','options',jsonb_build_array()),
  jsonb_build_object('key','email','type','email','label','Email address','enabled',true,'required',true,'placeholder','','help','','width','half','options',jsonb_build_array()),
  jsonb_build_object('key','phone','type','phone','label','Phone number','enabled',required_fields ? 'phone','required',required_fields ? 'phone','placeholder','','help','','width','full','options',jsonb_build_array()),
  jsonb_build_object('key','company','type','company','label','Company','enabled',required_fields ? 'company','required',required_fields ? 'company','placeholder','','help','','width','full','options',jsonb_build_array()),
  jsonb_build_object('key','attendee_type','type','attendee_type','label','I’m registering as','enabled',true,'required',true,'placeholder','','help','','width','full','options',jsonb_build_array()),
  jsonb_build_object('key','sales','type','sales','label','Sales representative','enabled',required_fields ? 'sales','required',required_fields ? 'sales','placeholder','','help','','width','half','options',jsonb_build_array()),
  jsonb_build_object('key','bdm','type','bdm','label','BDM representative','enabled',required_fields ? 'bdm','required',required_fields ? 'bdm','placeholder','','help','','width','half','options',jsonb_build_array()),
  jsonb_build_object('key','guest_count','type','guest_count','label','Number of attendees','enabled',true,'required',true,'placeholder','','help','Include yourself in the total.','width','full','options',jsonb_build_array()),
  jsonb_build_object('key','message','type','textarea','label','Anything we should know?','enabled',required_fields ? 'message','required',required_fields ? 'message','placeholder','','help','','width','full','options',jsonb_build_array())
)
WHERE form_schema = '[]'::jsonb;

ALTER TABLE registrations ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}';
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS ticket_token_hash text;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS manage_token_hash text;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS checked_in_at timestamptz;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS checked_in_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS checked_in_count integer NOT NULL DEFAULT 0;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'pending';
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS email_sent_at timestamptz;

DO $$ BEGIN
  ALTER TABLE registrations ADD CONSTRAINT registrations_checked_in_count_check
    CHECK (checked_in_count BETWEEN 0 AND guest_count);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS registrations_ticket_token_idx
  ON registrations(ticket_token_hash) WHERE ticket_token_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS registrations_manage_token_idx
  ON registrations(manage_token_hash) WHERE manage_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS registrations_lower_reference_trgm_idx
  ON registrations USING gin (lower(reference) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS registrations_status_date_idx
  ON registrations(event_id,status,created_at DESC,id DESC);

CREATE TABLE IF NOT EXISTS app_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  site_name text NOT NULL DEFAULT 'Prestige One',
  header_label text NOT NULL DEFAULT 'EVENT REGISTRATION',
  footer_text text NOT NULL DEFAULT 'Prestige One',
  default_hero_image_url text NOT NULL DEFAULT '/images/sanct-foot.webp',
  logo_dark_url text NOT NULL DEFAULT '/images/prestigeone_logo_oneline_dark-hr.svg',
  logo_light_url text NOT NULL DEFAULT '/images/prestigeone_logo_oneline_white.svg',
  email_from_name text NOT NULL DEFAULT 'Prestige One Events',
  email_from_address text NOT NULL DEFAULT '',
  google_tag_manager_id text NOT NULL DEFAULT '',
  google_analytics_id text NOT NULL DEFAULT '',
  meta_pixel_id text NOT NULL DEFAULT '',
  spam_min_seconds integer NOT NULL DEFAULT 3 CHECK (spam_min_seconds BETWEEN 1 AND 30),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL
);
INSERT INTO app_settings(singleton) VALUES(true) ON CONFLICT(singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS email_log (
  id bigserial PRIMARY KEY,
  registration_id uuid NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  kind text NOT NULL,
  recipient text NOT NULL,
  status text NOT NULL CHECK(status IN ('sent','failed','skipped')),
  error_message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_log_registration_idx
  ON email_log(registration_id,created_at DESC);

CREATE TABLE IF NOT EXISTS check_in_log (
  id bigserial PRIMARY KEY,
  registration_id uuid NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  attendee_count integer NOT NULL CHECK(attendee_count >= 0),
  action text NOT NULL CHECK(action IN ('check_in','undo')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS check_in_log_registration_idx
  ON check_in_log(registration_id,created_at DESC);
CREATE INDEX IF NOT EXISTS check_in_log_event_date_idx
  ON check_in_log(event_id,created_at DESC);
