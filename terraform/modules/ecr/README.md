# NexOps ECR Module

Defines private Amazon ECR repositories (`backend` and `frontend`) with:
- Immutable image tags (`IMMUTABLE`)
- Automated vulnerability scanning on push (`scan_on_push = true`)
- KMS encryption with automatic key rotation enabled
- Lifecycle cleanup policies for untagged and older tagged images

> **LocalStack Community Limitation:** ECR is not supported in LocalStack Community Edition. This module is validated offline (`terraform validate` and Trivy IaC scanning) in `terraform/environments/dev/` and intentionally excluded from `terraform/environments/localstack/`.
