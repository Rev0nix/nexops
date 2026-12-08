variable "name_prefix" {
  description = "Prefix applied to IAM roles, policies, and instance profiles"
  type        = string
}

variable "environment" {
  description = "Deployment environment label (e.g. dev, localstack)"
  type        = string
}

variable "aws_region" {
  description = "AWS region used to scope IAM resource ARNs"
  type        = string
  default     = "us-east-1"
}

variable "ecr_repository_arns" {
  description = "Explicit ECR repository ARNs allowed for read-only image pulls"
  type        = list(string)
  default     = []
}

variable "log_group_prefix" {
  description = "CloudWatch log group path prefix permitted for application log writes"
  type        = string
  default     = "/nexops/app"
}

variable "tags" {
  description = "Common tags applied to IAM resources"
  type        = map(string)
  default     = {}
}
