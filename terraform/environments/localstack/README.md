# NexOps LocalStack Community Environment (`terraform/environments/localstack`)

Isolated local Terraform environment configured strictly for **LocalStack Community** (`http://localhost:4566`):
- Covers `networking`, `iam`, `compute`, and `s3-backup` modules.
- Excludes `ecr` (not supported in LocalStack Community Edition).
- Explicitly pins `ec2`, `iam`, `kms`, `logs`, `s3`, and `sts` provider endpoints to `var.localstack_endpoint` with `s3_use_path_style = true`.
- Requires explicit `-var enable_localstack=true` and loopback endpoint validation so it can never contact real AWS.
- Uses local-only dummy credentials (`AWS_ACCESS_KEY_ID=test`, `AWS_SECRET_ACCESS_KEY=test`), shared-config isolation (`AWS_CONFIG_FILE=/dev/null`, `AWS_SHARED_CREDENTIALS_FILE=/dev/null`), `AWS_EC2_METADATA_DISABLED=true`, and loopback `NO_PROXY=127.0.0.1,localhost` in-process—never committed to Git.
