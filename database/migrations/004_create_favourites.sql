CREATE TABLE favourites (
  id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  animal_id  BIGINT NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT favourites_user_animal_key UNIQUE (user_id, animal_id)
);

CREATE INDEX favourites_animal_id_idx ON favourites (animal_id);
