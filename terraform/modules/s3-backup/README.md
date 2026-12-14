# NexOps `s3-backup` Terraform Module

Provisions a hardened S3 bucket prepared for PostgreSQL backup simulation in LocalStack Community (`AES256` server-side encryption, bucket versioning, full 4-flag public access blocking, and lifecycle cleanup for incomplete multipart uploads and noncurrent versions).

- **LocalStack Community compatible:** Verified with `http://localhost:4566` endpoint overrides and `s3_use_path_style = true`.
- **No real AWS calls required for local simulation:** Targets LocalStack S3 when wired inside `terraform/environments/localstack`.
- **Safe defaults:** `force_destroy = false`, `enable_versioning = true`, `enable_lifecycle = true`, `noncurrent_version_retention_days = 30`, and no automatic deletion of current backup objects (`object_retention_days = null`).
