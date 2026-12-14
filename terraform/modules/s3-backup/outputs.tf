output "bucket_name" {
  description = "Name of the NexOps S3 backup bucket"
  value       = aws_s3_bucket.backups.bucket
}

output "bucket_arn" {
  description = "ARN of the NexOps S3 backup bucket"
  value       = aws_s3_bucket.backups.arn
}

output "versioning_enabled" {
  description = "Whether S3 bucket versioning is enabled"
  value       = var.enable_versioning
}

output "sse_algorithm" {
  description = "Server-side encryption algorithm configured on the backup bucket"
  value       = var.kms_key_arn != null ? "aws:kms" : "AES256"
}

output "public_access_blocked" {
  description = "Whether all four S3 public access block controls are enforced"
  value       = true
}

output "lifecycle_enabled" {
  description = "Whether backup lifecycle hygiene rules are enabled"
  value       = var.enable_lifecycle
}

output "noncurrent_version_retention_days" {
  description = "Retention period in days for noncurrent backup versions"
  value       = var.noncurrent_version_retention_days
}
