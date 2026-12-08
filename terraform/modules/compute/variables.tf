variable "name_prefix" {
  description = "Prefix applied to compute resource names"
  type        = string
}

variable "environment" {
  description = "Deployment environment label (e.g. dev, localstack)"
  type        = string
}

variable "ami_id" {
  description = "EC2 AMI ID to use for the compute instance"
  type        = string

  validation {
    condition     = can(regex("^ami-[0-9a-f]{8,17}$", var.ami_id))
    error_message = "ami_id must match the AWS AMI identifier format (ami-...)."
  }
}

variable "instance_type" {
  description = "EC2 instance type (cost-conscious dev default: t3.micro)"
  type        = string
  default     = "t3.micro"
}

variable "subnet_id" {
  description = "Subnet ID where the compute instance is placed (private subnet recommended)"
  type        = string
}

variable "vpc_security_group_ids" {
  description = "List of VPC security group IDs attached to the compute instance"
  type        = list(string)
}

variable "iam_instance_profile_name" {
  description = "IAM instance profile attached to the compute instance"
  type        = string
}

variable "root_volume_size_gb" {
  description = "Encrypted gp3 root EBS volume size in GiB"
  type        = number
  default     = 10
}

variable "ebs_optimized" {
  description = "Enable EBS optimization on the EC2 instance"
  type        = bool
  default     = true
}

variable "tags" {
  description = "Common tags applied to compute resources"
  type        = map(string)
  default     = {}
}
