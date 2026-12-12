CREATE TABLE observations (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id          BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  description      TEXT NOT NULL,
  location         TEXT NOT NULL,
  observation_date DATE NOT NULL,
  status           TEXT NOT NULL DEFAULT 'pending'
    CONSTRAINT observations_status_check CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by      BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at      TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX observations_user_id_idx ON observations (user_id, created_at DESC);
CREATE INDEX observations_status_idx ON observations (status, created_at DESC);

CREATE TRIGGER observations_set_updated_at BEFORE UPDATE ON observations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
