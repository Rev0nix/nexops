# NexOps IAM Module

Provisions a least-privilege EC2 compute IAM role, scoped policy, and instance profile:
- Read-only ECR image pull scoped to NexOps repository ARNs (`ecr:GetAuthorizationToken` requires `*` per AWS IAM API design).
- Scoped CloudWatch Logs write permissions under `/nexops/*`.
- No wildcard administrative (`*:*`) permissions.
- Supported in LocalStack Community for local `terraform plan` verification.
