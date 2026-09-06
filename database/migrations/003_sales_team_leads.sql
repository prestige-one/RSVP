ALTER TABLE staff ADD COLUMN IF NOT EXISTS is_team_lead boolean NOT NULL DEFAULT false;

UPDATE staff
SET is_team_lead = true, team = 'ANDREEA PESCARUS'
WHERE kind = 'sales' AND name = 'ANDREEA PESCARUS';

UPDATE staff
SET team = 'ANDREEA PESCARUS'
WHERE kind = 'sales'
  AND name IN ('Agam Agarwal','Benjamin Cinca','Charbel Samia','Magda El Mokadem');
