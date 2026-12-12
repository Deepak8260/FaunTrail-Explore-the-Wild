#!/bin/sh
# Local-only bucket initialisation (idempotent). Used by the storage-init compose service.
set -eu

AWS="aws --endpoint-url $ENDPOINT"

echo "Waiting for storage at $ENDPOINT ..."
i=0
until $AWS s3api list-buckets >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -ge 30 ] && { echo "Storage did not become ready" >&2; exit 1; }
  sleep 2
done

if $AWS s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  echo "Bucket $BUCKET already exists"
else
  $AWS s3api create-bucket --bucket "$BUCKET"
  echo "Created bucket $BUCKET"
fi

# Browser direct-upload CORS (presigned URLs) and downloads
cat > /tmp/cors.json <<JSON
{"CORSRules":[{"AllowedOrigins":["$CORS_ORIGIN"],"AllowedMethods":["GET","PUT","HEAD"],"AllowedHeaders":["*"],"ExposeHeaders":["ETag"],"MaxAgeSeconds":3000}]}
JSON
$AWS s3api put-bucket-cors --bucket "$BUCKET" --cors-configuration file:///tmp/cors.json
echo "Applied CORS for $CORS_ORIGIN"

# Local only: animal assets are publicly readable (stands in for CloudFront). Observation assets stay private.
cat > /tmp/policy.json <<JSON
{"Version":"2012-10-17","Statement":[{"Sid":"PublicReadAnimalAssets","Effect":"Allow","Principal":{"AWS":["*"]},"Action":["s3:GetObject"],"Resource":["arn:aws:s3:::$BUCKET/animals/*"]}]}
JSON
$AWS s3api put-bucket-policy --bucket "$BUCKET" --policy file:///tmp/policy.json
echo "Applied public-read policy to animals/* only"
echo "Storage initialisation complete"
