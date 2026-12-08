output "role_arn" {
  description = "ARN of the NexOps compute IAM role"
  value       = aws_iam_role.compute.arn
}

output "role_name" {
  description = "Name of the NexOps compute IAM role"
  value       = aws_iam_role.compute.name
}

output "policy_arn" {
  description = "ARN of the least-privilege compute IAM policy"
  value       = aws_iam_policy.compute_least_privilege.arn
}

output "instance_profile_name" {
  description = "Name of the EC2 instance profile"
  value       = aws_iam_instance_profile.compute.name
}
