CREATE TABLE observation_images (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  observation_id BIGINT NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
  bucket_name    TEXT NOT NULL,
  object_key     TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT observation_images_obs_object_key UNIQUE (observation_id, object_key)
);

CREATE INDEX observation_images_observation_id_idx ON observation_images (observation_id);
