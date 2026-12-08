# NexOps Dev AWS Blueprint (`terraform/environments/dev`)

Composes all four NexOps Terraform modules (`networking`, `ecr`, `iam`, `compute`) targeting standard AWS endpoints.

> **Phase 9 Guardrail:** No real AWS credentials are configured and `terraform apply` is never executed in Phase 9. This environment is validated offline (`terraform fmt`, `terraform init -backend=false`, `terraform validate`, and Trivy IaC scanning).
