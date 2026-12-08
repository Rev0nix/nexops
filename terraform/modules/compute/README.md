# NexOps Compute Module

Defines a minimal EC2 development instance placed in a private subnet with:
- IMDSv2 enforced (`http_tokens = "required"`)
- Encrypted `gp3` root EBS volume (`encrypted = true`)
- No public IP assignment (`associate_public_ip_address = false`) and no SSH exposure
- Detailed monitoring enabled (`monitoring = true`)
- Least-privilege IAM instance profile attachment

Supported in LocalStack Community for local `terraform plan` verification.
