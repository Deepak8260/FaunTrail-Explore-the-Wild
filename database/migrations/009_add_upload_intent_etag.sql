-- Fingerprint (ETag) of the object at the moment it was verified. Re-checked when the upload is attached to an
-- observation, so a file replaced through a still-valid presigned URL after verification is detected.
ALTER TABLE upload_intents ADD COLUMN etag TEXT;
