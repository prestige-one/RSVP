-- Background images belong to events. Backfill older rows and enforce a stored value.
-- The legacy app setting remains in storage for backward compatibility but is no longer used.
UPDATE events
SET hero_image_url = '/images/sanct-foot.webp'
WHERE btrim(hero_image_url) = '';

ALTER TABLE events
  ALTER COLUMN hero_image_url SET DEFAULT '/images/sanct-foot.webp';

ALTER TABLE events
  DROP CONSTRAINT IF EXISTS events_hero_image_required_check;

ALTER TABLE events
  ADD CONSTRAINT events_hero_image_required_check
  CHECK (btrim(hero_image_url) <> '');
