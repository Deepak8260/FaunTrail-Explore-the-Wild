# Infrastructure Contract

This is the agreed set of identifiers shared between the application and the infrastructure work.

| Item | Value |
|---|---|
| Project identifier | `fauntrail` |
| API base path | `/api/v1` |
| Health endpoint | `/health` |
| Readiness endpoint | `/ready` |
| Backend default port | `5000` |
| Local frontend default port | `5173` |
| Local PostgreSQL port | `5432` |
| Local database name | `fauntrail` |
| Local MinIO API / console ports | `9000` / `9001` |
| Local bucket | `fauntrail-assets` |
| Production bucket pattern | `fauntrail-assets-<unique-suffix>` |
| Animal object prefix | `animals/` |
| Observation object prefix | `observations/user-submissions/` |

## Rules
- Production S3 bucket is private with public access blocked. Animal images are delivered through CloudFront; observation images are only reachable through short-lived authorized URLs.
- The backend obtains AWS credentials from its EC2 instance role. No permanent AWS keys on EC2 or in the browser.
- Local and production databases use identical migrations.
- IAM permissions follow least privilege.

## Not yet known
Actual AWS account IDs, resource IDs, endpoints, domains and ARNs will be recorded here later, once real resources exist. They must never be invented or guessed.
