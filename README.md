# NexOps — End-to-End DevOps Automation Platform

NexOps is a local-first DevOps engineering and infrastructure visibility platform integrating Docker, Kubernetes, Helm, GitHub Actions, Argo CD GitOps, Prometheus & Grafana monitoring, modular Terraform + LocalStack simulation, and Trivy security scanning around a real PostgreSQL-backed control plane.

> **Current Status:** Phases 1–11 complete (`main` engineering, containerization, CI/CD, `kind`/Helm Kubernetes, Prometheus/Grafana monitoring, Argo CD GitOps, modular Terraform + LocalStack Community planning, security verification, tests, and documentation). Zero real AWS resources are provisioned.

---

## Project Overview & Design Principles

NexOps avoids mock dashboards and fabricated telemetry: every module connects to an actual local integration or PostgreSQL table and surfaces explicit availability states (`connected`, `configured`, `not_configured`, `unavailable`, or `disabled` with reason) when an external dependency or socket is absent.

Key engineering goals:
- **Real state persistence:** PostgreSQL 16 schema migrations track registered services, deployments, CI/CD pipeline runs/stages, infrastructure resource summaries, and platform activity events.
- **Least-privilege runtime hardening:** Non-root containers, read-only root filesystems, dropped Linux capabilities, Kubernetes `restricted` Pod Security Standard, scoped RBAC, internal-only Prometheus `/metrics`, and read-only Argo CD API access.
- **Zero accidental cloud spend:** Real AWS provisioning is disabled by default (`AWS_STS_ENABLED=false`), Terraform uses offline validation (`dev`) and isolated local simulation (`localstack`), and `terraform apply` is never run automatically.

---

## Architecture Diagram

```mermaid
flowchart TB
  User["Local Operator / Browser<br/>http://127.0.0.1:30080 (kind) · http://localhost:3000 (Compose)"]
  User --> FE["Frontend Dashboard (React 19 + Vite + Tailwind)<br/>Nginx Unprivileged (:8080) · /api/* Reverse Proxy"]
  FE -->|"REST /api/v1/*"| BE["Backend REST API (Node.js 22 + Express)<br/>Port 4000 (API) · Port 9091 (Internal /metrics)"]

  BE --> PG["PostgreSQL 16 Alpine<br/>6 SQL Migrations · Service/Deploy/Pipeline/Activity Data"]
  BE -->|"In-Cluster SA RBAC (get/list)"| K8S["Kubernetes API (kind: nexops-local)<br/>Namespace: nexops (PodSecurity: restricted)"]
  BE -->|"Read-Only Bearer Token (HTTPS)"| ARGO["Argo CD v3.6.4 (namespace: argocd)<br/>AppProjects: nexops-demo, monitoring"]
  BE -->|"Read-Only Allowlisted PromQL"| PROM["Prometheus + Grafana (namespace: monitoring)<br/>kube-prometheus-stack 94.5.0"]
  BE -->|"Optional Read-Only Socket"| DOCK["Docker Engine Socket<br/>(Unmounted in Compose/K8s by Default)"]
  BE -->|"Inspects *.tf + Sanitized plan-summary.json"| TF["Terraform v1.17.3 + LocalStack Community 4.4.0<br/>(127.0.0.1:4566 · Plan-Only · Zero AWS Apply)"]
  BE -.->|"Optional HTTPS API"| GH["GitHub Actions REST API<br/>(Rev0nix/nexops)"]
```

---

## Technology Stack

| Layer | Technologies & Pinned Versions |
| --- | --- |
| **Frontend** | React 19, Vite 7, Tailwind CSS 3, React Router 7, Recharts, Lucide React, Nginx Unprivileged (`1.29-alpine`) |
| **Backend** | Node.js 22 (`node:22-alpine`), Express 4, Zod 4, `pg` 8, `helmet` 8, `cors`, `express-rate-limit`, `pino`, `prom-client`, `@kubernetes/client-node` |
| **Database** | PostgreSQL 16 Alpine (`postgres:16-alpine`), custom SQL migration CLI |
| **Containers & LocalStack** | Docker Engine, Docker Compose v2+, LocalStack Community `4.4.0` |
| **Kubernetes & GitOps** | `kind`, Kustomize (`k8s/base`), Helm v3 (`helm/nexops`), Argo CD `v3.6.4` |
| **Observability** | `kube-prometheus-stack` `94.5.0` (Prometheus `v3.16.0`, Grafana `v13.3.2`, Alertmanager `v0.35.1`, Prometheus Operator, `kube-state-metrics`, `node-exporter`) |
| **Infrastructure as Code** | Terraform `v1.17.3`, `hashicorp/aws ~> 5.0` (`networking`, `ecr`, `iam`, `compute`) |
| **CI/CD & Security Testing** | GitHub Actions, ESLint 9, Vitest 5, Supertest, Testing Library, Trivy (`fs`, `config`, `image`), `npm audit` |

---

## Features & Integrations Status

| Integration | Mode / Category | Actual Behavior in NexOps |
| --- | --- | --- |
| **PostgreSQL 16 (`cloudops`)** | **Locally Running** | Runs in Docker Compose and Kubernetes (`nexops-postgres-pvc`), stores services, deployments, pipelines, activity, and tracked infra records. |
| **Kubernetes (`nexops-local` `kind`)** | **Locally Running** | Live in-cluster inspection via `@kubernetes/client-node` and least-privilege ServiceAccount (`KUBE_ENABLED=true` in Helm/K8s; `false` outside cluster). |
| **Prometheus & Grafana (`monitoring`)** | **Locally Running** | Managed by Argo CD (`nexops-monitoring`), scrapes internal `nexops-backend-metrics:9091`, serves 5 Grafana dashboards and 7 NexOps alert rules; backend queries allowlisted PromQL read-only. |
| **Argo CD GitOps (`argocd`)** | **Locally Running** | Reconciles `nexops-monitoring` and `nexops-demo` (`nexops-gitops-demo`); backend queries Argo CD REST API using read-only `nexops` token stored in runtime Secret. |
| **LocalStack Community (`4.4.0`)** | **Locally Running (Simulated AWS)** | Isolated container (`nexops-localstack`) bound to `127.0.0.1:4566` for local Terraform `plan` simulation (`networking`, `iam`, `compute`). |
| **Terraform `dev` Environment** | **Offline-Validated Only** | Validated with `terraform fmt` and `terraform init -backend=false && validate`; **never applied to real AWS**. |
| **Docker Engine Integration** | **Conditionally Available** | Queries `/var/run/docker.sock` read-only when running backend locally on the host; intentionally shows `Unavailable` inside Docker Compose and Kubernetes where Docker socket is not mounted for security. |
| **GitHub Actions Sync** | **External (Network / Optional Token)** | Queries public workflow runs for `Rev0nix/nexops` (`GITHUB_TOKEN` optional for higher rate limits); skipped in `NODE_ENV=test` unless explicitly tested. |
| **Real AWS Provisioning & STS** | **Disabled / Unsupported by Default** | `AWS_STS_ENABLED=false`; no real AWS credentials are stored or used, and `terraform apply` / `destroy` / `import` are never executed. |
| **Amazon ECR in LocalStack** | **Unsupported in Community Edition** | Excluded from `terraform/environments/localstack/` because ECR requires LocalStack Pro; `plan-summary.json` records `skippedModules: ["ecr"]`. |
| **Alert Notifications & NetworkPolicy** | **Local-Only Behavior** | Alertmanager uses `local-null` receiver only (no external webhook/email); `kindnet` enforces `NetworkPolicy` via `kube-network-policies` (`nftables`), keeping backend and PostgreSQL internal while allowing frontend proxy (`:4000`) and `monitoring` scraping (`:9091`). |

---

## Repository Layout

```text
nexops/
├── .github/workflows/   # GitHub Actions CI, Trivy fs/config/image, Terraform & Helm checks
├── backend/             # Node.js + Express REST API, PostgreSQL migrations, Vitest suites
├── docs/                # Architecture, CI/CD, K8s, Observability, Argo CD, Terraform docs
├── frontend/            # React + Vite + Tailwind dashboard, Dockerfile, Nginx config, Vitest
├── gitops/              # Argo CD AppProjects & Applications (nexops-demo, monitoring)
├── helm/nexops/         # Reusable Helm chart (Deployments, Jobs, RBAC, NetworkPolicy, PVC)
├── k8s/                 # Kustomize base manifests & kind-config.yaml
├── monitoring/          # kube-prometheus-stack Helm values, ServiceMonitor, rules, dashboards
├── scripts/             # Postgres init, kind/Helm, Argo CD, monitoring & LocalStack helpers
├── terraform/           # Modules (networking, ecr, iam, compute) + dev & localstack envs
└── docker-compose.yml   # Local stack (postgres, migrate, backend, frontend)
```

---

## Prerequisites

- **Local Dev / Testing:** Node.js `>= 20` (tested on `v26.12.1`), npm `11+`, Docker `>= 24`, Docker Compose `>= v2`
- **Kubernetes / GitOps / Monitoring:** `kind`, `kubectl`, `helm`
- **IaC & Security:** `terraform` (`v1.17.3` tested), `trivy` CLI or `aquasec/trivy:latest` Docker image

---

## 1. Docker Compose Setup

### Environment Configuration
```bash
cp .env.example .env
```
Review `POSTGRES_PASSWORD`, `DATABASE_URL`, `TEST_DATABASE_URL`, and `CORS_ORIGIN` in `.env` (never commit `.env`).

> **Compatibility defaults:** `docker-compose.yml` preserves legacy `cloudops_*` database (`POSTGRES_DB=cloudops`, `POSTGRES_USER=cloudops_user`), volume (`cloudops_postgres_data`), and network (`cloudops_internal`) defaults for seamless compatibility with existing volumes and PostgreSQL init scripts, while defaulting `GITHUB_REPO` to `Rev0nix/nexops`.

### Build, Start & Inspect
```bash
docker compose up -d --build
docker compose ps -a
docker compose logs -f
```
Startup sequence:
1. `cloudops-postgres` (`postgres:16-alpine`) passes `pg_isready`.
2. `cloudops-migrate` executes SQL migrations and exits `0`.
3. `cloudops-backend` (`node:22-alpine`, non-root UID `1000`) passes `/health`.
4. `cloudops-frontend` (`nginxinc/nginx-unprivileged:1.29-alpine`, non-root UID `101`) serves `http://localhost:3000` and passes `/nginx-health`.

### Stop Safely & Backup/Restore
```bash
# Preserves cloudops_postgres_data volume
docker compose down

# Backup / restore PostgreSQL
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-cloudops_user}" "${POSTGRES_DB:-cloudops}" > backup-$(date +%Y%m%d-%H%M%S).sql
cat backup-file.sql | docker compose exec -T postgres psql -U "${POSTGRES_USER:-cloudops_user}" -d "${POSTGRES_DB:-cloudops}"
```
> **Warning:** Never run `docker compose down -v` routinely—`-v` deletes `cloudops_postgres_data`.

---

## 2. Local Development Setup (Without App Containers)

```bash
npm run db:up          # Starts postgres:16-alpine + creates cloudops_test via scripts/postgres-init/
npm run db:migrate     # Applies 6 SQL migrations
npm run db:status      # Verifies migration state

npm --prefix backend install
npm --prefix frontend install
npm run dev:backend    # http://localhost:4000
npm run dev:frontend   # http://localhost:5173
```

---

## 3. Kubernetes & Helm Deployment (`kind`)

See [docs/kubernetes-architecture.md](docs/kubernetes-architecture.md) for the full architecture, `PodSecurity: restricted` enforcement, RBAC, and persistence details.

```bash
./scripts/kind-create.sh        # Creates nexops-local kind cluster (127.0.0.1:30080)
./scripts/kind-load-images.sh   # Builds & imports backend/frontend images into kind
./scripts/k8s-deploy.sh         # Validates chart, creates Secret safely, runs migrations & deploys
./scripts/k8s-status.sh         # Prints deployments, pods, services, jobs, PVCs
```
Access:
- **Frontend Dashboard:** `http://127.0.0.1:30080` (Nginx proxies `/api/*`, `/health`, and `/ready` to the internal `ClusterIP` backend)
- **Health / Readiness Checks:** `http://127.0.0.1:30080/health` and `http://127.0.0.1:30080/ready`
- **Direct Backend Debugging (Internal Service):** `kubectl -n nexops port-forward svc/nexops-backend 4000:4000`

Helm validation & safe cleanup:
```bash
helm lint ./helm/nexops
helm template nexops ./helm/nexops --namespace nexops
./scripts/k8s-cleanup.sh                         # Preserves nexops-postgres-pvc
./scripts/k8s-cleanup.sh --delete-pvc --delete-cluster  # Destructive full teardown
```

---

## 4. Monitoring with Prometheus & Grafana

See [docs/observability.md](docs/observability.md) for architecture, 5 dashboards, 7 `PrometheusRule` alerts, and internal `:9091` `/metrics` isolation.

```bash
./scripts/monitoring-install.sh
```
Loopback-only access (`ClusterIP` services):
```bash
kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3001:80
kubectl -n monitoring port-forward svc/kube-prometheus-stack-prometheus 9090:9090
kubectl -n monitoring port-forward svc/kube-prometheus-stack-alertmanager 9093:9093

# Retrieve runtime Grafana admin password (never committed)
kubectl -n monitoring get secret nexops-grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d && echo
```
Safe teardown (preserves `nexops` namespace and PostgreSQL PVC):
```bash
./scripts/monitoring-cleanup.sh
```

---

## 5. Argo CD GitOps Workflow

See [docs/argocd-gitops.md](docs/argocd-gitops.md) and [gitops/README.md](gitops/README.md) for ownership separation (`Helm` owns `nexops`; `Argo CD` owns `monitoring` and `nexops-gitops-demo`).

```bash
./scripts/argocd-install.sh
kubectl apply -f gitops/projects/nexops-demo-project.yaml
kubectl apply -f gitops/applications/nexops-demo.yaml

# Private loopback UI access + initial admin password
kubectl -n argocd port-forward svc/argocd-server 8443:443
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d && echo

# Safe teardown
./scripts/argocd-cleanup.sh
```

---

## 6. Terraform & LocalStack Workflow

See [docs/terraform-aws.md](docs/terraform-aws.md) for module responsibilities, indicative AWS monthly estimates, and state/secret guardrails.

```bash
# Formatting & offline validation (dev blueprint + localstack env)
terraform fmt -check -recursive terraform/
terraform -chdir=terraform/environments/dev init -backend=false && terraform -chdir=terraform/environments/dev validate
terraform -chdir=terraform/environments/localstack init -backend=false && terraform -chdir=terraform/environments/localstack validate

# Plan-only LocalStack Community workflow (127.0.0.1:4566)
./scripts/localstack-start.sh
./scripts/terraform-localstack-plan.sh   # Writes sanitized plan-summary.json (23 planned resources, ecr skipped)
./scripts/localstack-stop.sh
```
- **Never run `terraform apply`, `terraform destroy`, or `terraform import`** against real AWS without explicit approval and credentials.
- Real AWS ECR is intentionally excluded from `terraform/environments/localstack/` because Amazon ECR requires LocalStack Pro.

---

## 7. Security Scanning & Dependency Auditing

Run security scans locally using Trivy (`aquasec/trivy:latest`) and `npm audit`:

```bash
# Filesystem scan (vulnerabilities in prod deps, misconfigurations, secrets)
docker run --rm -v "$(pwd):/workspace" -v trivy-cache:/root/.cache aquasec/trivy:latest fs \
  --scanners vuln,misconfig,secret --severity HIGH,CRITICAL --exit-code 1 /workspace

# Explicit IaC / Kubernetes / Helm / Dockerfile config scan
docker run --rm -v "$(pwd):/workspace" -v trivy-cache:/root/.cache aquasec/trivy:latest config \
  --severity HIGH,CRITICAL --exit-code 1 /workspace

# Local container image scans
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock:ro -v trivy-cache:/root/.cache \
  aquasec/trivy:latest image --severity HIGH,CRITICAL --exit-code 1 nexops-backend:local
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock:ro -v trivy-cache:/root/.cache \
  aquasec/trivy:latest image --severity HIGH,CRITICAL --exit-code 1 nexops-frontend:local

# Dependency vulnerability audits (review carefully; do not blind-upgrade majors)
npm --prefix backend audit --omit=dev
npm --prefix frontend audit --omit=dev
```

---

## 8. Testing & Validation Commands

```bash
npm run lint                 # Backend + frontend ESLint
npm test                     # Backend unit + PostgreSQL integration tests + frontend Vitest suite
npm run build:frontend       # Production Vite build (frontend/dist/)
helm lint ./helm/nexops      # Helm chart lint
docker compose config -q     # Validate Compose syntax without starting/restarting containers
terraform fmt -check -recursive terraform/
```
See [.github/workflows/ci.yml](.github/workflows/ci.yml) and [docs/ci-cd-architecture.md](docs/ci-cd-architecture.md) for the automated CI workflow.

---

## Troubleshooting

- **Port already in use (`3000`, `4000`, `5432`, `30080`):** Check listeners with `ss -tlnp | grep -E ':(3000|4000|5432|30080)\b'`.
- **`cloudops-backend` fails after `.env` password change:** Existing PostgreSQL data in `cloudops_postgres_data` retains the password from initial bootstrap. Restore the matching `POSTGRES_PASSWORD` or explicitly reset the dev volume.
- **Docker page in UI shows `Unavailable`:** Expected inside Docker Compose and Kubernetes because neither mounts `/var/run/docker.sock` into the backend container for least-privilege isolation.
- **Argo CD or Monitoring UI inaccessible directly:** Both are intentionally `ClusterIP`-only; use `kubectl port-forward` to `127.0.0.1`.
- **Docker build or Trivy DB pull fails behind proxy:** Ensure Docker daemon proxy/registry settings or pre-populated `trivy-cache` volume are available.

---

## Limitations & Future Improvements

- **Single-node local `kind` networking (`kindnet`):** `kindnet` enforces `NetworkPolicy` locally via `kube-network-policies` (`nftables`), so `nexops-backend` remains internal (`ClusterIP :4000`) and reachable only via the frontend proxy (`127.0.0.1:30080`), `monitoring` metrics scraping (`:9091`), or `kubectl port-forward`. Production multi-node clusters should still validate CNI policy parity (e.g., Calico or Cilium).
- **LocalStack Community scope:** ECR, KMS rotation enforcement, and real IAM evaluation differences mean `terraform/environments/dev` must be separately planned against an isolated AWS sandbox before any future production rollout.
- **Cluster-internal Argo CD TLS:** `ARGOCD_INSECURE_TLS=true` is enabled in `helm/nexops/values.yaml` for self-signed `kind` certificates; production deployments should mount a cluster CA bundle instead.
- **Alert routing & auth:** Grafana and Argo CD credentials live in Kubernetes Secrets, while the NexOps UI/API currently assumes private loopback/trusted-network access without user authentication or external Alertmanager webhooks.

See [docs/implementation-plan.md](docs/implementation-plan.md) for the complete 11-phase roadmap and verification history.
