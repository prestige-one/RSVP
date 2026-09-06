CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS companies_name_trigram_idx
  ON companies USING gin (normalized_name gin_trgm_ops)
  WHERE status = 'approved';
