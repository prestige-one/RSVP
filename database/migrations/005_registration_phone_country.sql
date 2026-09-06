ALTER TABLE registrations
  ADD COLUMN IF NOT EXISTS phone_country_iso text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS phone_country_code text NOT NULL DEFAULT '';

ALTER TABLE registrations
  DROP CONSTRAINT IF EXISTS registrations_phone_country_iso_check;

ALTER TABLE registrations
  ADD CONSTRAINT registrations_phone_country_iso_check
  CHECK (phone_country_iso = '' OR phone_country_iso ~ '^[A-Z]{2}$');

CREATE INDEX IF NOT EXISTS registrations_phone_country_idx
  ON registrations(phone_country_iso, phone_country_code);
