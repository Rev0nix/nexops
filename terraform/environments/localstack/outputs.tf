output "vpc_id" {
  description = "LocalStack VPC ID"
  value       = module.networking.vpc_id
}

output "compute_role_arn" {
  description = "LocalStack IAM role ARN"
  value       = module.iam.role_arn
}

output "compute_instance_id" {
  description = "LocalStack EC2 instance ID"
  value       = module.compute.instance_id
}

output "skipped_modules" {
  description = "Modules intentionally omitted because LocalStack Community lacks support"
  value       = ["ecr"]
}
