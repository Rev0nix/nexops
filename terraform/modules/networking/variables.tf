variable "name_prefix" {
  description = "Prefix applied to networking resource names"
  type        = string
}

variable "environment" {
  description = "Deployment environment label (e.g. dev, localstack)"
  type        = string
}

variable "vpc_cidr" {
  description = "CIDR block for the NexOps VPC"
  type        = string
  default     = "10.20.0.0/16"
}

variable "availability_zones" {
  description = "Availability zones for public and private subnets"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}

variable "public_subnet_cidrs" {
  description = "CIDR blocks for public subnets"
  type        = list(string)
  default     = ["10.20.1.0/24", "10.20.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "CIDR blocks for private subnets"
  type        = list(string)
  default     = ["10.20.11.0/24", "10.20.12.0/24"]
}

variable "enable_nat_gateway" {
  description = "Enable NAT Gateway for private subnets (disabled by default to avoid hourly AWS NAT costs)"
  type        = bool
  default     = false
}

variable "app_port" {
  description = "Application HTTP port permitted by the app security group"
  type        = number
  default     = 8080
}

variable "allowed_app_ingress_cidr" {
  description = "Approved CIDR block allowed to reach the application port (defaults to VPC CIDR; never 0.0.0.0/0)"
  type        = string
  default     = "10.20.0.0/16"

  validation {
    condition     = var.allowed_app_ingress_cidr != "0.0.0.0/0"
    error_message = "allowed_app_ingress_cidr must not be 0.0.0.0/0 for least-privilege networking."
  }
}

variable "tags" {
  description = "Common tags applied to networking resources"
  type        = map(string)
  default     = {}
}
