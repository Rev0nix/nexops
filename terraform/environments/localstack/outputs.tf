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

output "backup_bucket_name" {
  description = "LocalStack S3 backup simulation bucket name"
  value       = module.s3_backup.bucket_name
}

output "backup_bucket_arn" {
  description = "LocalStack S3 backup simulation bucket ARN"
  value       = module.s3_backup.bucket_arn
}

output "backup_bucket_sse_algorithm" {
  description = "Server-side encryption algorithm configured on the LocalStack S3 backup bucket"
  value       = module.s3_backup.sse_algorithm
}

output "skipped_modules" {
  description = "Modules intentionally omitted because LocalStack Community lacks support"
  value       = ["ecr"]
}
