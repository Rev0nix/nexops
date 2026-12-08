# NexOps LocalStack Community Environment (`terraform/environments/localstack`)

Isolated local Terraform environment configured strictly for **LocalStack Community** (`http://localhost:4566`):
- Covers `networking`, `iam`, and `compute` modules.
- Excludes `ecr` (not supported in LocalStack Community Edition).
- Requires explicit `-var enable_localstack=true` and loopback endpoint validation so it can never contact real AWS.
- Uses local-only dummy credentials via environment variables (`AWS_ACCESS_KEY_ID=test`, `AWS_SECRET_ACCESS_KEY=test`)—never committed to Git.
