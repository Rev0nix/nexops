# NexOps Terraform & Optional AWS Architecture (Phase 9)

NexOps Phase 9 provides modular **Terraform (`v1.17.3`, `hashicorp/aws ~> 5.0`)** infrastructure definitions validated offline for AWS (`terraform/environments/dev`) and planned locally against **LocalStack Community (`4.4.0`)** (`terraform/environments/localstack`) with **zero real AWS provisioning and zero cloud spend**.

---

## Architecture & Module Responsibilities

```text
terraform/
├── modules/
│   ├── networking/   # VPC, 2 public + 2 private subnets, IGW, route tables, optional NAT (false), SGs
│   ├── ecr/          # Private backend & frontend ECR repos (IMMUTABLE, scan_on_push, KMS rotation, lifecycle)
│   ├── iam/          # Least-privilege EC2 IAM role, scoped ECR pull + CloudWatch Logs policy, instance profile
│   └── compute/      # Minimal EC2 dev instance (private subnet, IMDSv2 required, encrypted gp3, no public IP)
└── environments/
    ├── dev/          # Standard AWS blueprint (all 4 modules; offline validation only, never applied)
    └── localstack/   # Isolated LocalStack Community env (networking + iam + compute; excludes ecr)
```

| Module | Resources | LocalStack Community Support | AWS Validation Status |
| --- | --- | --- | --- |
| `networking` | VPC, IGW, 4 subnets (`map_public_ip_on_launch = false`), route tables, 2 least-privilege SGs, 4 SG rules | Supported & planned (`18` resources) | `terraform validate` + Trivy clean |
| `iam` | IAM role, scoped policy (`ECRPull`, `ECRAuthToken`, `CloudWatchLogs`), attachment, instance profile | Supported & planned (`4` resources) | `terraform validate` + Trivy clean |
| `compute` | EC2 `t3.micro` instance (IMDSv2 `required`, encrypted `gp3` EBS, `monitoring = true`, no public IP) | Supported & planned (`1` resource) | `terraform validate` + Trivy clean |
| `ecr` | KMS key (rotation enabled), `nexops-dev-backend` & `nexops-dev-frontend` repos, lifecycle policies | **Unsupported** (LocalStack Pro only; excluded) | Offline `terraform validate` + Trivy clean only |

---

## LocalStack Community Setup & Limitations

### Dedicated Container Safety
1. Start only the isolated LocalStack Community container (`nexops-localstack`, bound strictly to `127.0.0.1:4566`, `--restart no`, never touching `nexops-local`, Compose, or Supabase):
   ```bash
   ./scripts/localstack-start.sh
   ```
2. Generate a sanitized, non-sensitive plan summary (`terraform/environments/localstack/plan-summary.json`) using `terraform plan` only:
   ```bash
   ./scripts/terraform-localstack-plan.sh
   ```
3. Stop (and optionally remove) only `nexops-localstack`:
   ```bash
   ./scripts/localstack-stop.sh
   # Or remove the container when finished:
   ./scripts/localstack-stop.sh --remove
   ```

### LocalStack Community vs Real AWS Behavior
- **Supported in Phase 9 LocalStack Plan:** `networking` (VPC, subnets, IGW, route tables, security groups), `iam` (role, policy, instance profile), and `compute` (`aws_instance` planning).
- **Not Supported in LocalStack Community:** Amazon **ECR** requires LocalStack Pro. Therefore `terraform/environments/localstack/` intentionally excludes `ecr`, and `plan-summary.json` records `skippedModules: ["ecr"]`.
- **No Silent AWS Fallback:** `terraform/environments/localstack/` enforces `enable_localstack == true`, validates that `localstack_endpoint` matches `http://localhost:...` or `http://127.0.0.1:...`, and sets `skip_credentials_validation = true`, `skip_metadata_api_check = true`, `skip_requesting_account_id = true`, and explicit service endpoints.

---

## Terraform Validation & Planning Commands

```bash
# Formatting check across all modules and environments
terraform fmt -check -recursive terraform/

# Offline validation for standard AWS dev blueprint (no credentials, no plan/apply)
terraform -chdir=terraform/environments/dev init -backend=false
terraform -chdir=terraform/environments/dev validate

# Offline validation for isolated LocalStack environment
terraform -chdir=terraform/environments/localstack init -backend=false
terraform -chdir=terraform/environments/localstack validate

# Trivy IaC misconfiguration & secret scan
docker run --rm -v "$(pwd):/workspace" aquasec/trivy:latest fs \
  --scanners misconfig,secret --severity HIGH,CRITICAL --exit-code 1 /workspace/terraform
```

### Local-Only Dummy Credentials
Never commit credentials or `terraform.tfvars` files. For LocalStack planning, `./scripts/terraform-localstack-plan.sh` exports dummy local-only values in-process:
```bash
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=us-east-1
```

---

## State-File & Secret-Handling Rules

- `.gitignore` excludes `.terraform/`, `.terraform.lock.hcl`, `*.tfstate`, `*.tfstate.*`, `*.tfvars` (allowing only `*.tfvars.example`), `tfplan`, `crash.log`, and `terraform/environments/**/plan-summary.json`.
- **Container Runtime Visibility (`backend/Dockerfile` & Compose):**
  - `backend/Dockerfile` builds from the repository-root context with `.dockerignore` excluding `.git`, `.env`, `.env.*`, `**/.terraform`, `**/*.tfstate*`, `**/*.tfvars`, and key material.
  - Only non-sensitive `terraform/modules/`, `terraform/environments/dev/*.tf`, and `terraform/environments/localstack/*.tf` (plus optional `terraform/environments/localstack/plan-summary.jso[n]`) are packaged into `/app/terraform` (`TERRAFORM_DIR=/app/terraform`).
  - `docker-compose.yml` additionally mounts `./terraform:/app/terraform:ro` so host-generated `plan-summary.json` updates remain visible without rebuilding images.
  - The `terraform` CLI binary is intentionally omitted from the backend container image (`cliAvailable: false`); missing `plan-summary.json` files truthfully report `not_generated`, `localstack` stays `not_configured` in-cluster unless `LOCALSTACK_URL` is configured, and runtime visibility never implies `terraform apply` or provisioned AWS resources.
- **Never run `terraform apply`, `terraform destroy`, or `terraform import`** in Phase 9+.
- **Backend API & UI boundary:** `backend/src/services/infrastructureService.js` enforces path containment, rejects symlinks, dotfiles/dotdirs, and null bytes, never reads `.tfstate` or `.tfvars` files, rejects any `plan-summary.json` containing sensitive keys (`outputs`, `prior_state`, `credential`, `secret`, `token`, etc.), keeps `AWS_STS_ENABLED=false` by default, and marks AWS provisioning disabled.

---

## Indicative AWS Resource Cost Considerations (`us-east-1` Assumptions)

> **Important:** All figures below are **indicative monthly estimates** for `us-east-1` assuming 24/7 operation (730 hours/month) if a user were ever to approve deployment in a real AWS account. **No AWS resources are provisioned in Phase 9, LocalStack resource counts do not represent AWS charges, and AWS Free Tier eligibility depends on individual account terms and is not claimed here.**

| Component | Dev Default Setting | Indicative AWS Monthly Estimate (`us-east-1`, 730h) | Cost Notes |
| --- | --- | --- | --- |
| VPC, Subnets, IGW, Route Tables, Security Groups | Enabled | ~$0.00/mo | Standard VPC/subnet/IGW/SG objects carry no hourly base charge. |
| NAT Gateway (`aws_nat_gateway` + `aws_eip`) | **Disabled (`enable_nat_gateway = false`)** | ~$0.00/mo (avoided ~$32.85/mo + $0.045/GB) | Disabled by default to prevent ~$33+/mo fixed hourly NAT & EIP charges in dev. |
| EC2 `t3.micro` (1 instance) | `t3.micro` | ~$7.59/mo (`~$0.0104/hr`) | Indicative on-demand Linux rate; $0 when not applied. |
| EBS `gp3` Root Volume (10 GiB, encrypted) | `10 GiB gp3` | ~$0.80/mo (`$0.08/GiB-mo`) | Encrypted root volume; $0 when not applied. |
| KMS Customer-Managed Key (`ecr` module) | 1 key (dev only) | ~$1.00/mo + API request fees | Applies only if `ecr` module is provisioned in real AWS. |
| Amazon ECR Repositories (`backend`, `frontend`) | `dev` only | ~$0.10/GB-mo stored | Storage-based pricing; excluded from LocalStack Community. |
| CloudWatch Logs (scoped `/nexops/dev/*`) | Policy only (no log group created) | ~$0.50/GB ingested | Usage-dependent if compute emits logs in AWS. |

### Why NAT Gateway Is Disabled by Default
A single AWS NAT Gateway incurs roughly **$32.85/month** in fixed hourly charges alone (`~$0.045/hr × 730h`) before any data processing fees (`~$0.045/GB`). Setting `enable_nat_gateway = false` in `terraform/modules/networking` keeps the dev architecture cost-conscious until private egress is explicitly required and approved.

### Why No AWS Resources Are Provisioned in Phase 9
Phase 9 validates modular Terraform design, IaC security posture, and LocalStack Community planning at **$0 cost** without storing AWS credentials or mutating any cloud account.

---

## Independent Verification Checklist

```bash
# 1. Confirm Terraform formatting & validation
terraform fmt -check -recursive terraform/
terraform -chdir=terraform/environments/dev init -backend=false && terraform -chdir=terraform/environments/dev validate
terraform -chdir=terraform/environments/localstack init -backend=false && terraform -chdir=terraform/environments/localstack validate

# 2. Run Trivy IaC & secret scan
docker run --rm -v "$(pwd):/workspace" aquasec/trivy:latest fs \
  --scanners misconfig,secret --severity HIGH,CRITICAL --exit-code 1 /workspace/terraform

# 3. Start LocalStack, run plan-only summary, and stop LocalStack
./scripts/localstack-start.sh
./scripts/terraform-localstack-plan.sh
cat terraform/environments/localstack/plan-summary.json
./scripts/localstack-stop.sh

# 4. Run full repository lint, tests, and frontend build
npm run lint && npm test && npm run build:frontend
```
