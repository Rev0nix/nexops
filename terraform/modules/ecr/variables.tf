variable "name_prefix" {
  description = "Prefix applied to ECR repository names"
  type        = string
}

variable "environment" {
  description = "Deployment environment label (e.g. dev)"
  type        = string
}

variable "repository_names" {
  description = "List of container repository suffixes to create"
  type        = list(string)
  default     = ["backend", "frontend"]
}

variable "kms_key_arn" {
  description = "Optional existing KMS key ARN for ECR encryption; a rotation-enabled key is created when null"
  type        = string
  default     = null
}

variable "max_image_count" {
  description = "Maximum number of tagged images to retain per repository"
  type        = number
  default     = 10
}

variable "tags" {
  description = "Common tags applied to ECR resources"
  type        = map(string)
  default     = {}
}
