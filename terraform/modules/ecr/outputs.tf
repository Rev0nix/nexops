output "repository_urls" {
  description = "Map of repository suffix to ECR repository URL"
  value       = { for k, repo in aws_ecr_repository.repos : k => repo.repository_url }
}

output "repository_arns" {
  description = "List of created ECR repository ARNs"
  value       = [for repo in aws_ecr_repository.repos : repo.arn]
}

output "kms_key_arn" {
  description = "KMS key ARN used for ECR encryption"
  value       = local.effective_kms_key_arn
}
