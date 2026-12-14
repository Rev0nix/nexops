locals {
  effective_bucket_name = (
    var.bucket_name != null && trimspace(var.bucket_name) != ""
    ? lower(trimspace(var.bucket_name))
    : lower("${var.name_prefix}-${var.environment}-${var.bucket_suffix}")
  )
}

resource "aws_s3_bucket" "backups" {
  bucket        = local.effective_bucket_name
  force_destroy = var.force_destroy

  tags = merge(var.tags, {
    Name        = local.effective_bucket_name
    Environment = var.environment
    Purpose     = "postgresql-backup-simulation"
  })
}

resource "aws_s3_bucket_public_access_block" "backups" {
  bucket = aws_s3_bucket.backups.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "backups" {
  bucket = aws_s3_bucket.backups.id

  versioning_configuration {
    status = var.enable_versioning ? "Enabled" : "Suspended"
  }
}

#trivy:ignore:AVD-AWS-0132:AES256 explicitly required for zero-cost LocalStack Community simulation; set kms_key_arn for SSE-KMS
resource "aws_s3_bucket_server_side_encryption_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = var.kms_key_arn != null ? "aws:kms" : "AES256"
      kms_master_key_id = var.kms_key_arn
    }
    bucket_key_enabled = true
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  count  = var.enable_lifecycle ? 1 : 0
  bucket = aws_s3_bucket.backups.id

  rule {
    id     = "backup-retention-hygiene"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }

    noncurrent_version_expiration {
      noncurrent_days = var.noncurrent_version_retention_days
    }

    dynamic "expiration" {
      for_each = var.object_retention_days != null ? [var.object_retention_days] : []
      content {
        days = expiration.value
      }
    }
  }
}
