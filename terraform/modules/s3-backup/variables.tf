variable "name_prefix" {
  description = "Prefix applied to the NexOps backup bucket name when bucket_name is omitted"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{0,28}[a-z0-9]$", var.name_prefix))
    error_message = "name_prefix must use lowercase letters, numbers, and hyphens only (2-30 chars)."
  }
}

variable "environment" {
  description = "Deployment environment identifier (e.g. localstack, dev)"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{0,18}[a-z0-9]$", var.environment))
    error_message = "environment must use lowercase letters, numbers, and hyphens only (2-20 chars)."
  }
}

variable "bucket_suffix" {
  description = "Suffix appended to name_prefix and environment to form a unique backup bucket name"
  type        = string
  default     = "postgres-backups"

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$", var.bucket_suffix))
    error_message = "bucket_suffix must use lowercase letters, numbers, and hyphens only (3-30 chars)."
  }
}

variable "bucket_name" {
  description = "Optional explicit S3 bucket name overriding <name_prefix>-<environment>-<bucket_suffix>"
  type        = string
  default     = null

  validation {
    condition     = var.bucket_name == null || can(regex("^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$", var.bucket_name))
    error_message = "bucket_name must be null or a valid lowercase S3 bucket name (3-63 chars, alphanumeric and hyphens)."
  }
}

variable "enable_versioning" {
  description = "Enable S3 object versioning for database backup history protection"
  type        = bool
  default     = true

  validation {
    condition     = var.enable_versioning == true
    error_message = "enable_versioning must remain true for NexOps backup buckets."
  }
}

variable "force_destroy" {
  description = "Allow Terraform destroy to purge objects in the bucket (disabled by default to protect backups)"
  type        = bool
  default     = false
}

variable "enable_lifecycle" {
  description = "Enable S3 lifecycle rule to clean up incomplete multipart uploads and expired noncurrent versions"
  type        = bool
  default     = true
}

variable "noncurrent_version_retention_days" {
  description = "Days to retain noncurrent backup object versions before expiration"
  type        = number
  default     = 30

  validation {
    condition     = var.noncurrent_version_retention_days >= 1 && var.noncurrent_version_retention_days <= 3650
    error_message = "noncurrent_version_retention_days must be between 1 and 3650 days."
  }
}

variable "object_retention_days" {
  description = "Optional days before current backup objects expire (null disables automatic current-object expiration)"
  type        = number
  default     = null

  validation {
    condition     = var.object_retention_days == null || (var.object_retention_days >= 1 && var.object_retention_days <= 3650)
    error_message = "object_retention_days must be null or between 1 and 3650 days."
  }
}

variable "kms_key_arn" {
  description = "Optional KMS key ARN for SSE-KMS; uses AES256 when null for LocalStack Community compatibility"
  type        = string
  default     = null
}

variable "tags" {
  description = "Common tags applied to the S3 backup bucket"
  type        = map(string)
  default     = {}
}
