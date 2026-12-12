-- Shared helpers
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE categories (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE animals (
  id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  common_name             TEXT NOT NULL,
  scientific_name         TEXT NOT NULL,
  slug                    TEXT NOT NULL UNIQUE,
  category_id             BIGINT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  description             TEXT NOT NULL,
  habitat                 TEXT,
  geographic_distribution TEXT,
  diet                    TEXT,
  average_lifespan        TEXT,
  conservation_status     TEXT NOT NULL DEFAULT 'Not Evaluated'
    CONSTRAINT animals_conservation_status_check CHECK (conservation_status IN (
      'Least Concern', 'Near Threatened', 'Vulnerable', 'Endangered',
      'Critically Endangered', 'Extinct in the Wild', 'Data Deficient', 'Not Evaluated')),
  interesting_facts       TEXT[] NOT NULL DEFAULT '{}',
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX animals_category_id_idx ON animals (category_id);
CREATE INDEX animals_conservation_status_idx ON animals (conservation_status);
CREATE INDEX animals_common_name_trgm_idx ON animals USING gin (common_name gin_trgm_ops);
CREATE INDEX animals_scientific_name_trgm_idx ON animals USING gin (scientific_name gin_trgm_ops);

CREATE TRIGGER animals_set_updated_at BEFORE UPDATE ON animals
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
