output "vpc_id" {
  description = "Dev VPC ID"
  value       = module.networking.vpc_id
}

output "ecr_repository_urls" {
  description = "ECR repository URLs for NexOps backend and frontend"
  value       = module.ecr.repository_urls
}

output "compute_role_arn" {
  description = "Least-privilege IAM role ARN for dev compute"
  value       = module.iam.role_arn
}

output "compute_instance_id" {
  description = "Dev EC2 instance ID"
  value       = module.compute.instance_id
}
