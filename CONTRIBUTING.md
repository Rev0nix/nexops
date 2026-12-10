# Contributing to NexOps

Thank you for contributing to **NexOps**. NexOps is a local-first DevOps engineering platform integrating React 19, Express 4, PostgreSQL 16, Docker Compose, Kubernetes (`kind` + Helm/Kustomize), Argo CD, Prometheus/Grafana, and Terraform + LocalStack.

Before opening a pull request, please review the architecture and security documentation:
- [README.md](README.md) — Project overview, quick starts, and verification commands
- [docs/application-architecture.md](docs/application-architecture.md) — Stack topology, API routes, and PostgreSQL schema
- [docs/architecture-decisions.md](docs/architecture-decisions.md) — Key engineering decisions and trade-offs
- [SECURITY.md](SECURITY.md) — Security posture, runtime boundaries, and reporting

---

## Prerequisites

- **Application & Tests:** Node.js `>= 20`, npm `11+`, Docker `>= 24`, Docker Compose `>= v2`
- **Kubernetes & GitOps (optional for infra PRs):** `kind`, `kubectl`, `helm` (`v3`)
- **IaC & Security (optional for IaC/security PRs):** `terraform` (`v1.17.3` tested), `trivy` CLI or `aquasec/trivy:latest` Docker image

---

## Repository & Local Development Setup

1. Clone the repository and prepare your local environment file:
   ```bash
   git clone https://github.com/Rev0nix/nexops.git
   cd nexops
   cp .env.example .env
   ```
   Review `.env` locally (including `POSTGRES_PASSWORD`, `DATABASE_URL`, `TEST_DATABASE_URL`, `CORS_ORIGIN`, `FRONTEND_BIND_ADDRESS=127.0.0.1`). **Never commit `.env`.**

2. Install backend and frontend dependencies:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

3. Start PostgreSQL and apply SQL migrations (for local host development and DB integration tests):
   ```bash
   npm run db:up        # Starts postgres:16-alpine (creates cloudops & cloudops_test)
   npm run db:migrate   # Applies pending SQL migrations
   npm run db:status    # Inspects applied/pending migrations
   ```

4. Run development servers:
   ```bash
   npm run dev:backend   # http://localhost:4000
   npm run dev:frontend  # http://localhost:5173
   ```

---

## Code Quality, Test & Build Commands

Run all relevant checks before committing or opening a PR:

### Lint & Production Build
```bash
npm run lint              # Backend + frontend ESLint (0 errors / 0 warnings target)
npm run build:frontend    # Production Vite build (frontend/dist/)
```

### Tests
```bash
npm run test:backend      # Backend unit + PostgreSQL integration suite (Vitest)
npm run test:frontend     # Frontend dashboard suite (Vitest + Testing Library)
npm test                  # Runs backend and frontend test suites
```
*(You can also run `npm --prefix backend run test:unit` or `npm --prefix backend run test:integration` directly.)*

### Dependency Vulnerability Audits
```bash
npm --prefix backend audit --omit=dev --audit-level=high
npm --prefix frontend audit --omit=dev --audit-level=high
```

---

## Infrastructure & Security Validation Commands

Run these checks whenever you modify Docker, Kubernetes, Helm, Terraform, or configuration files:

### Docker Compose
```bash
docker compose config -q
```
*(If running in a clean shell without `.env`, pass an ephemeral `POSTGRES_PASSWORD` for Compose config validation.)*

### Kubernetes & Helm
```bash
helm lint ./helm/nexops
helm template nexops ./helm/nexops --namespace nexops > /dev/null
kubectl kustomize k8s/base > /dev/null
```
For shell scripts:
```bash
bash -n scripts/*.sh
```

### Terraform (Format & Offline Validation Only)
```bash
terraform fmt -check -recursive terraform/
terraform -chdir=terraform/environments/dev init -backend=false && terraform -chdir=terraform/environments/dev validate
terraform -chdir=terraform/environments/localstack init -backend=false && terraform -chdir=terraform/environments/localstack validate
```
- **Never run `terraform apply`, `terraform destroy`, or `terraform import`** against real AWS accounts in PR checks or local testing.

### Trivy Security Scanning (`HIGH,CRITICAL`)
```bash
docker run --rm -v "$(pwd):/workspace" -v trivy-cache:/root/.cache aquasec/trivy:latest fs \
  --scanners vuln,misconfig,secret --severity HIGH,CRITICAL --exit-code 1 /workspace

docker run --rm -v "$(pwd):/workspace" -v trivy-cache:/root/.cache aquasec/trivy:latest config \
  --severity HIGH,CRITICAL --exit-code 1 /workspace
```
When rebuilding local Docker images (`nexops-backend:local` from repo-root context, `nexops-frontend:local` from `./frontend`):
```bash
docker build -f backend/Dockerfile -t nexops-backend:local .
docker build --build-arg VITE_API_BASE_URL=/api/v1 -t nexops-frontend:local ./frontend
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock:ro -v trivy-cache:/root/.cache \
  aquasec/trivy:latest image --severity HIGH,CRITICAL --exit-code 1 nexops-backend:local
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock:ro -v trivy-cache:/root/.cache \
  aquasec/trivy:latest image --severity HIGH,CRITICAL --exit-code 1 nexops-frontend:local
```

---

## Branching, Commits & Pull Request Process

### Branch Naming
Create short-lived feature or documentation branches from an up-to-date `main` branch:
- `feature/<short-kebab-description>`
- `fix/<short-kebab-description>`
- `docs/<short-kebab-description>`
- `chore/<short-kebab-description>`

Never commit directly to `main`.

### Commit Messages
Use concise Conventional Commit prefixes (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`) in imperative mood, e.g.:
- `fix: harden NexOps Kubernetes backend networking`
- `docs: add architecture decisions and contribution guide`

### Pull Request Process
1. Rebase or merge the latest `main` cleanly (`git fetch origin`).
2. Verify `git diff --check` passes cleanly.
3. Run the applicable lint, test, build, Helm, Terraform, and Trivy checks listed above.
4. Open a PR against `main` using [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).
5. Ensure all 6 GitHub Actions CI jobs pass before requesting merge.

---

## Security & Secret-Handling Rules

1. **Never commit credentials:** `.env`, `.env.*` (except `.env.example`), `*.pem`, `*.key`, `*.crt`, `*.kubeconfig`, `*.tfstate`, `*.tfvars`, and `plan-summary.json` must never be committed.
2. **Preserve loopback defaults:** Keep Docker Compose host bindings restricted (`127.0.0.1`), `METRICS_INTERNAL_ONLY=true`, and `AWS_STS_ENABLED=false`.
3. **Preserve container & cluster hardening:** Keep `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, `capabilities.drop: ["ALL"]`, `PodSecurity: restricted`, and `NetworkPolicy` restrictions intact.
4. **Never fabricate telemetry or claim real AWS deployment:** Keep unavailable/unconfigured adapters (`Docker Engine`, `AWS`, `LocalStack`) explicit and honest in both API responses and documentation.
5. **Sensitive vulnerabilities:** Report privately via GitHub Security Advisories as described in [SECURITY.md](SECURITY.md), never in public issues or PRs.
