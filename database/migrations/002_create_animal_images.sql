CREATE TABLE animal_images (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  animal_id   BIGINT NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  bucket_name TEXT NOT NULL,
  object_key  TEXT NOT NULL,
  image_type  TEXT NOT NULL DEFAULT 'photo'
    CONSTRAINT animal_images_image_type_check CHECK (image_type IN ('photo', 'illustration')),
  is_primary  BOOLEAN NOT NULL DEFAULT false,
  attribution TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT animal_images_animal_object_key UNIQUE (animal_id, object_key)
);

CREATE INDEX animal_images_animal_id_idx ON animal_images (animal_id);
-- At most one primary image per animal
CREATE UNIQUE INDEX animal_images_one_primary_idx ON animal_images (animal_id) WHERE is_primary;
