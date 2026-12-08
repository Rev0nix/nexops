# NexOps Networking Module

Provisions an isolated AWS VPC with public/private subnets, Internet Gateway, route tables, optional NAT Gateway (`enable_nat_gateway = false` by default for cost control), and least-privilege application/data security groups.

- No SSH (`22`) or PostgreSQL (`5432`) ports are exposed to `0.0.0.0/0`.
- `map_public_ip_on_launch` is `false` on all subnets.
- Supported in LocalStack Community for local `terraform plan` verification.
