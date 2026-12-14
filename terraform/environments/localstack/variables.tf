variable "enable_localstack" {
  description = "Explicit opt-in guard ensuring this isolated environment targets LocalStack Community only"
  type        = bool
  default     = false

  validation {
    condition     = var.enable_localstack == true
    error_message = "Set enable_localstack=true (for example via -var enable_localstack=true) to plan against LocalStack Community."
  }
}

variable "localstack_endpoint" {
  description = "Local-only LocalStack Community endpoint URL (must remain loopback)"
  type        = string
  default     = "http://localhost:4566"

  validation {
    condition     = can(regex("^http://(localhost|127\\.0\\.0\\.1)(:[0-9]+)?$", var.localstack_endpoint))
    error_message = "localstack_endpoint must point to localhost or 127.0.0.1 so Terraform never contacts real AWS endpoints."
  }
}

variable "aws_region" {
  description = "Simulated AWS region for LocalStack Community"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Environment identifier"
  type        = string
  default     = "localstack"
}

variable "name_prefix" {
  description = "Resource name prefix"
  type        = string
  default     = "nexops-ls"
}

variable "vpc_cidr" {
  description = "VPC CIDR block"
  type        = string
  default     = "10.30.0.0/16"
}

variable "availability_zones" {
  description = "Availability zones for subnets"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}

variable "public_subnet_cidrs" {
  description = "Public subnet CIDRs"
  type        = list(string)
  default     = ["10.30.1.0/24", "10.30.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "Private subnet CIDRs"
  type        = list(string)
  default     = ["10.30.11.0/24", "10.30.12.0/24"]
}

variable "ami_id" {
  description = "Placeholder EC2 AMI ID used for LocalStack planning"
  type        = string
  default     = "ami-00000000000000000"
}

variable "instance_type" {
  description = "EC2 instance type for LocalStack planning"
  type        = string
  default     = "t3.micro"
}

variable "backup_bucket_suffix" {
  description = "Suffix appended to name_prefix and environment for LocalStack S3 backup bucket naming"
  type        = string
  default     = "postgres-backups"
}

variable "backup_retention_days" {
  description = "Noncurrent backup version retention period (days) for LocalStack S3 lifecycle hygiene"
  type        = number
  default     = 30
}
