# NexOps — End-to-End DevOps Automation Platform

[![NexOps CI](https://github.com/Rev0nix/nexops/actions/workflows/ci.yml/badge.svg)](https://github.com/Rev0nix/nexops/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Kubernetes kind](https://img.shields.io/badge/Kubernetes-kind%20v1.37-326CE5?logo=kubernetes&logoColor=white)
![Helm 3](https://img.shields.io/badge/Helm-v3-0F1689?logo=helm&logoColor=white)
![Argo CD v3.6.4](https://img.shields.io/badge/Argo%20CD-v3.6.4-EF7B4D?logo=argo&logoColor=white)
![Prometheus & Grafana](https://img.shields.io/badge/Observability-Prometheus%20%26%20Grafana-E6522C?logo=prometheus&logoColor=white)
![Terraform v1.17.3](https://img.shields.io/badge/Terraform-v1.17.3-844FBA?logo=terraform&logoColor=white)
![Trivy Security](https://img.shields.io/badge/Security-Trivy%20%26%20npm%20audit-1904DA?logo=aquasecurity&logoColor=white)

NexOps is a local-first DevOps engineering and infrastructure visibility platform integrating **Docker Compose**, **Kubernetes (`kind` + Helm/Kustomize)**, **GitHub Actions CI + Trivy**, **Argo CD GitOps**, **Prometheus & Grafana observability**, and **modular Terraform + LocalStack simulation** around a **PostgreSQL 16** control plane and **React 19** SRE dashboard.

> **Current Status:** Phases 1–13B complete (`main`, Helm revision 7 / `v0.6.0`). The platform runs locally on Docker Compose (`127.0.0.1:3000`) and a `kind` cluster (`nexops-local`, `127.0.0.1:30080`) with enforced `NetworkPolicy`, `PodSecurity: restricted`, Argo CD GitOps (`nexops-demo` and `nexops-monitoring`), Prometheus/Grafana monitoring, live GitHub Actions workflow runs, and packaged read-only Terraform/LocalStack plan visibility. Zero real AWS resources are provisioned.

---

## Project Overview & Design Principles

NexOps is designed as a realistic, verifiable DevOps platform with **zero mock dashboards and zero fabricated metrics**. Every panel queries a real PostgreSQL table or live local integration and surfaces explicit availability states (`connected`, `up`, `unavailable`, `not_initialized`, or `not_configured` with reason) whenever a dependency or runtime socket is absent.

Key engineering principles:
- **Real state persistence:** PostgreSQL 16 with 6 SQL migrations tracks registered services, deployments, CI/CD pipeline runs and stages, infrastructure inventory, and platform activity events.
- **Least-privilege runtime hardening:** Non-root containers (`UID 70` / `1000` / `101`), `readOnlyRootFilesystem: true`, `capabilities.drop: ["ALL"]`, `PodSecurity: restricted` on `nexops`, internal `ClusterIP` backend (`:4000`) enforced by `kindnet` `NetworkPolicy`, internal-only `/metrics` (`:9091`), and read-only Argo CD RBAC.
- **Zero accidental cloud spend:** Real AWS provisioning and STS probing are disabled by default (`AWS_STS_ENABLED=false`), Terraform uses offline validation (`dev`) and isolated local simulation (`localstack`), and `terraform apply` is never executed automatically.

---

## Architecture Overview

See [docs/application-architecture.md](docs/application-architecture.md) for the complete full-stack, PostgreSQL ER schema, and platform architecture reference.

```mermaid
flowchart TB
  User["Local Operator / Browser<br/>http://127.0.0.1:30080 (kind) · http://127.0.0.1:3000 (Compose)"]
  User --> FE["Frontend Dashboard (React 19 + Vite + Tailwind)<br/>Nginx Unprivileged (:8080) · /api/*, /health, /ready Proxy"]
  FE -->|"Internal REST (:4000)<br/>NetworkPolicy-Restricted"| BE["Backend REST API (Node.js 22 + Express 4)<br/>ClusterIP :4000 (API) · ClusterIP :9091 (Internal /metrics)"]

  BE --> PG["PostgreSQL 16 Alpine<br/>6 SQL Migrations · Service/Deploy/Pipeline/Infra/Activity"]
  BE -->|"In-Cluster SA RBAC (get/list)"| K8S["Kubernetes API (kind: nexops-local)<br/>Namespace: nexops (PodSecurity: restricted)"]
  BE -->|"Read-Only Bearer Token (HTTPS)"| ARGO["Argo CD v3.6.4 (namespace: argocd)<br/>AppProjects: nexops-demo, monitoring"]
  BE -->|"Read-Only Allowlisted PromQL"| PROM["Prometheus + Grafana + Alertmanager<br/>kube-prometheus-stack 94.5.0 (namespace: monitoring)"]
  BE -.->|"Host Dev Only (/var/run/docker.sock)"| DOCK["Docker Engine Socket<br/>(Intentionally Unmounted in Compose & K8s)"]
  BE -.->|"Packaged Configs + Compose :ro Mount"| TF["Terraform v1.17.3 + LocalStack Community 4.4.0<br/>(127.0.0.1:4566 · Plan-Only · Zero AWS Apply)"]
  BE -.->|"Optional Public HTTPS API"| GH["GitHub Actions REST API<br/>(Rev0nix/nexops)"]
```

---

## Technology Stack

| Layer | Technologies & Versions |
| --- | --- |
| **Frontend** | React 19, Vite 7, Tailwind CSS 3, React Router 7, Recharts 2, Lucide React, Nginx Unprivileged (`1.29-alpine`) |
| **Backend** | Node.js 22 (`node:22-alpine`), Express 4, Zod 4, `pg` 8, `helmet` 8, `cors`, `express-rate-limit`, `pino` 9, `prom-client` 15 |
| **Database** | PostgreSQL 16 Alpine (`postgres:16-alpine`), custom SQL migration CLI (`6` migrations) |
| **Containers & LocalStack** | Docker Engine, Docker Compose v2+, LocalStack Community `4.4.0` |
| **Kubernetes & GitOps** | `kind` (`v1.37.0`), Kustomize (`k8s/base`), Helm v3 (`helm/nexops`), Argo CD `v3.6.4` |
| **Observability** | `kube-prometheus-stack` `94.5.0` (Prometheus `v3.16.0`, Grafana `v13.3.2`, Alertmanager `v0.35.1`, Prometheus Operator `v0.95.2`, `kube-state-metrics` `v2.20.0`, `node-exporter` `v1.13.1`) |
| **Infrastructure as Code** | Terraform `v1.17.3`, `hashicorp/aws ~> 5.0` (`networking`, `ecr`, `iam`, `compute`) |
| **CI/CD & Security Testing** | GitHub Actions, ESLint 9, Vitest 5, Supertest, Testing Library, Trivy (`fs`, `config`, `image`), `npm audit` |

---

## Features & Implementation Status

| Capability / Integration | Mode / Status | Actual Behavior in NexOps |
| --- | --- | --- |
| **PostgreSQL 16 (`cloudops`)** | **Locally Running** | Runs in Docker Compose and Kubernetes (`nexops-postgres-pvc`), persisting services, deployments, pipeline runs/stages, infra inventory, and activity events. |
| **Kubernetes (`nexops-local` `kind`)** | **Locally Running** | Live in-cluster inspection via least-privilege `nexops-backend` ServiceAccount (`KUBE_ENABLED=true` in Helm/K8s; `false` outside cluster). |
| **Backend Network Hardening** | **Enforced (`ClusterIP`)** | `nexops-backend` is internal `ClusterIP :4000`; `kindnet` enforces `NetworkPolicy` (`nftables`) permitting only `nexops-frontend` (`:4000`) and `monitoring` (`:9091`). |
| **Prometheus, Grafana & Alertmanager** | **Locally Running** | Managed by Argo CD (`nexops-monitoring`); scrapes `nexops-backend-metrics:9091`, serves 5 Grafana dashboards and 7 `PrometheusRule` alerts; `/metrics` returns `403` externally. |
| **Argo CD GitOps (`argocd`)** | **Locally Running** | Reconciles `nexops-monitoring` and `nexops-demo` (`nexops-gitops-demo`); backend queries Argo CD API read-only via runtime Secret `nexops-argocd-secret`. |
| **GitHub Actions Sync** | **Live Public API** | Queries workflow runs for `Rev0nix/nexops` (`GITHUB_TOKEN` optional for higher rate limits; skipped in `NODE_ENV=test`). |
| **Docker Engine Integration** | **Host-Only / Unavailable in Containers** | Reads `/var/run/docker.sock` when running backend directly on host (`npm run dev:backend`). Intentionally reports `Unavailable` in Compose and Kubernetes where the socket is not mounted. |
| **Terraform + LocalStack Community** | **Packaged Configs / Local Plan** | `backend/Dockerfile` packages non-sensitive `.tf` module/env files (and Compose mounts `./terraform:ro` for live `plan-summary.json` visibility) without `terraform` CLI in-container. Missing `plan-summary.json` reports `not_generated`, `ecr` is unsupported in LocalStack Community, and zero AWS resources are provisioned. |
| **Real AWS Provisioning & STS** | **Disabled by Default** | `AWS_STS_ENABLED=false`; no real AWS credentials are stored or used, and `terraform apply` / `destroy` / `import` are never executed. |
| **Authentication & Public Cloud** | **Not Implemented (Local Only)** | No user authentication/RBAC on UI/API; Alertmanager uses `local-null` receiver; designed for local `kind` / Compose use, not public-internet production. |

---

## Dashboard Screenshots

Live browser captures from the running `nexops-local` `kind` deployment (`v0.6.0`, Helm revision 7, dark theme, `1440×900`) and Grafana `port-forward`. See [docs/images/README.md](docs/images/README.md) for the complete screenshot inventory.

| Platform Overview (`/` — Live Integrations) | CI/CD Pipelines (`/pipelines` — Live GitHub Actions Runs) |
| :---: | :---: |
| ![NexOps Platform Overview](docs/images/01-overview-dashboard.png) | ![NexOps CI/CD Pipelines](docs/images/02-pipelines-github-actions.png) |

| Kubernetes Cluster (`/kubernetes` — `kind` `v1.37.0`) | Argo CD GitOps (`/argocd` — `v3.6.4`) |
| :---: | :---: |
| ![NexOps Kubernetes Cluster](docs/images/03-kubernetes-cluster.png) | ![NexOps Argo CD GitOps](docs/images/04-argocd-gitops.png) |

| Monitoring & Telemetry (`/monitoring` — Prometheus `v3.16.0`) | Infrastructure & Terraform (`/infrastructure` — Plan Summary) |
| :---: | :---: |
| ![NexOps Monitoring and Telemetry](docs/images/05-monitoring-metrics.png) | ![NexOps Infrastructure and Terraform](docs/images/07-infrastructure-terraform-localstack.png) |

| Provisioned Grafana Dashboard (`NexOps — Backend API Monitoring`) |
| :---: |
| ![NexOps Grafana Dashboard](docs/images/06-grafana-dashboard.png) |

---

## Repository Layout

```text
nexops/
├── .github/workflows/   # GitHub Actions CI (lint, tests, Trivy fs/config/image, Terraform, Helm)
├── backend/             # Node.js 22 + Express 4 REST API, PostgreSQL migrations, Vitest suites
├── docs/                # Architecture, CI/CD, K8s, Observability, Argo CD, Terraform, Demo, Images
├── frontend/            # React 19 + Vite + Tailwind dashboard, Dockerfile, Nginx config, Vitest
├── gitops/              # Argo CD AppProjects & Applications (nexops-demo, monitoring)
├── helm/nexops/         # Reusable Helm chart (ClusterIP backend, NodePort frontend, RBAC, NetworkPolicy, PVC)
├── k8s/                 # Kustomize base manifests (k8s/base/) & kind-config.yaml
├── monitoring/          # kube-prometheus-stack Helm values, ServiceMonitor, PrometheusRule, 5 dashboards
├── scripts/             # Postgres init, kind/Helm, Argo CD, monitoring & LocalStack helper scripts
├── terraform/           # Modules (networking, ecr, iam, compute, s3-backup) + dev & localstack envs
├── SECURITY.md          # Security model, controls, limitations & vulnerability reporting
└── docker-compose.yml   # Local stack (postgres, migrate, backend, frontend)
```

---

## Prerequisites

- **Local Dev / Testing:** Node.js `>= 20` (tested on `v26.12.1`), npm `11+`, Docker `>= 24`, Docker Compose `>= v2`
- **Kubernetes / GitOps / Monitoring:** `kind`, `kubectl`, `helm` (`v3`)
- **IaC & Security:** `terraform` (`v1.17.3` tested), `trivy` CLI or `aquasec/trivy:latest` Docker image

---

## 1. Docker Compose Setup

### Environment Configuration
```bash
cp .env.example .env
```
Review `POSTGRES_PASSWORD`, `DATABASE_URL`, `TEST_DATABASE_URL`, `GITHUB_REPO=Rev0nix/nexops`, and `CORS_ORIGIN` in `.env` (never commit `.env`).

> **Compatibility defaults:** `docker-compose.yml` preserves legacy `cloudops_*` database (`POSTGRES_DB=cloudops`, `POSTGRES_USER=cloudops_user`), volume (`cloudops_postgres_data`), and network (`cloudops_internal`) defaults for compatibility with existing volumes and PostgreSQL init scripts, while defaulting `GITHUB_REPO` to `Rev0nix/nexops`.

### Build, Start & Inspect
```bash
docker compose up -d --build
docker compose ps -a
docker compose logs -f
```
Startup sequence:
1. `cloudops-postgres` (`postgres:16-alpine`) passes `pg_isready`.
2. `cloudops-migrate` runs SQL migrations and exits `0`.
3. `cloudops-backend` (`node:22-alpine`, UID `1000`) passes `/health`.
4. `cloudops-frontend` (`nginxinc/nginx-unprivileged:1.29-alpine`, UID `101`) binds `127.0.0.1:3000` by default (`FRONTEND_BIND_ADDRESS:-127.0.0.1`), serves `http://127.0.0.1:3000`, and passes `/nginx-health`.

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

## 2. Local Development Setup (Host Backend + Frontend)

Running the backend on the host lets NexOps detect `/var/run/docker.sock`, the local `terraform/` directory, and `terraform/environments/localstack/plan-summary.json`:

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

See [docs/kubernetes-architecture.md](docs/kubernetes-architecture.md) for the full architecture, `PodSecurity: restricted` enforcement, RBAC, `NetworkPolicy`, and persistence details.

```bash
./scripts/kind-create.sh        # Creates nexops-local kind cluster (127.0.0.1:30080)
./scripts/kind-load-images.sh   # Builds & imports backend/frontend images into kind
./scripts/k8s-deploy.sh         # Validates chart, preserves Secret, runs migrations & deploys
./scripts/k8s-status.sh         # Prints deployments, pods, services, jobs, PVCs
```

> **Note when updating `:local` images:** `helm/nexops/values.yaml` uses `tag: local` with `pullPolicy: IfNotPresent`. After running `./scripts/kind-load-images.sh` and `./scripts/k8s-deploy.sh`, restart the application Deployments so pods pick up the rebuilt images and any `subPath`-mounted Nginx ConfigMap updates:
> ```bash
> kubectl -n nexops rollout restart deployment/nexops-backend deployment/nexops-frontend
> ```

Access:
- **Frontend Dashboard:** `http://127.0.0.1:30080` (Nginx proxies `/api/*`, `/health`, and `/ready` to the internal `ClusterIP` backend)
- **Health / Readiness Checks:** `http://127.0.0.1:30080/health` and `http://127.0.0.1:30080/ready`
- **Direct Backend Debugging (Internal Service):** `kubectl -n nexops port-forward svc/nexops-backend 4000:4000`

### Health, Readiness & API Verification Commands

If your shell uses an HTTP proxy, bypass it for loopback endpoints (`NO_PROXY=127.0.0.1,localhost` or `curl --noproxy '*'`):

```bash
curl -sS --noproxy '*' -I http://127.0.0.1:30080/
curl -sS --noproxy '*' http://127.0.0.1:30080/health
curl -sS --noproxy '*' http://127.0.0.1:30080/ready
curl -sS --noproxy '*' http://127.0.0.1:30080/api/v1/overview
curl -sS --noproxy '*' http://127.0.0.1:30080/api/v1/integrations
curl -sS --noproxy '*' -w '\nHTTP_CODE:%{http_code}\n' http://127.0.0.1:30080/metrics   # Expect 403 METRICS_INTERNAL_ONLY
```

Helm validation & safe cleanup:
```bash
helm lint ./helm/nexops
helm template nexops ./helm/nexops --namespace nexops
./scripts/k8s-cleanup.sh                                # Preserves nexops-postgres-pvc
./scripts/k8s-cleanup.sh --delete-pvc --delete-cluster  # Destructive full teardown
```

---

## 4. Monitoring with Prometheus & Grafana

See [docs/observability.md](docs/observability.md) for architecture, 5 provisioned dashboards, 7 `PrometheusRule` alerts, and internal `:9091` `/metrics` isolation.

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
- **Real AWS ECR is excluded** from `terraform/environments/localstack/` because Amazon ECR requires LocalStack Pro (`s3-backup` prepares encrypted/versioned S3 backup simulation; automated PostgreSQL upload/restore is planned for Phase 15.5 and not yet executed).

---

## 7. Five-Minute Demonstration Guide

For the complete presenter walkthrough, see **[docs/demo-guide.md](docs/demo-guide.md)**. Quick summary:
1. **Cluster & Security Posture (0:00–1:00):** Run `./scripts/k8s-status.sh`, `kubectl -n nexops get svc,networkpolicy,pvc`, and verify `/health` (`200`), `/ready` (`200`), and `/metrics` (`403` external block).
2. **Overview & PostgreSQL Persistence (1:00–2:00):** Open `http://127.0.0.1:30080/`, inspect live integration statuses, optionally register a service or deployment from the UI, and verify the persisted audit trail on `/activity`.
3. **CI/CD & Kubernetes (2:00–3:00):** Review live `Rev0nix/nexops` workflow runs on `/pipelines` and live `nexops-local` workloads on `/kubernetes`.
4. **Argo CD & Observability (3:00–4:00):** Show `nexops-demo` and `nexops-monitoring` (`Synced` / `Healthy`) on `/argocd`, live Prometheus metrics/alerts on `/monitoring`, and Grafana via `port-forward`.
5. **Terraform & Security Gates (4:00–5:00):** Run `terraform fmt -check` + `validate`, inspect `terraform/environments/localstack/plan-summary.json`, and review [.github/workflows/ci.yml](.github/workflows/ci.yml) Trivy gates.

---

## 8. Security Scanning, Testing & Validation

```bash
# Application linting, tests & production build
npm run lint                 # Backend + frontend ESLint
npm test                     # Backend unit + PostgreSQL integration tests + frontend Vitest suite
npm run build:frontend       # Production Vite build (frontend/dist/)

# Infrastructure static validation
helm lint ./helm/nexops
helm template nexops ./helm/nexops --namespace nexops > /dev/null
kubectl kustomize k8s/base > /dev/null
docker compose config -q
terraform fmt -check -recursive terraform/

# Trivy filesystem, config & image scans (HIGH/CRITICAL blocking)
docker run --rm -v "$(pwd):/workspace" -v trivy-cache:/root/.cache aquasec/trivy:latest fs \
  --scanners vuln,misconfig,secret --severity HIGH,CRITICAL --exit-code 1 /workspace
docker run --rm -v "$(pwd):/workspace" -v trivy-cache:/root/.cache aquasec/trivy:latest config \
  --severity HIGH,CRITICAL --exit-code 1 /workspace
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock:ro -v trivy-cache:/root/.cache \
  aquasec/trivy:latest image --severity HIGH,CRITICAL --exit-code 1 nexops-backend:local
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock:ro -v trivy-cache:/root/.cache \
  aquasec/trivy:latest image --severity HIGH,CRITICAL --exit-code 1 nexops-frontend:local

# Dependency vulnerability audits
npm --prefix backend audit --omit=dev
npm --prefix frontend audit --omit=dev
```
See [.github/workflows/ci.yml](.github/workflows/ci.yml), [docs/ci-cd-architecture.md](docs/ci-cd-architecture.md), and [SECURITY.md](SECURITY.md).

---

## Troubleshooting

- **`curl http://127.0.0.1:30080` returns `400 Direct IP access is not allowed`:** Your shell has `http_proxy` / `https_proxy` set. Export `NO_PROXY=127.0.0.1,localhost` or run `curl --noproxy '*' http://127.0.0.1:30080/health`.
- **Port already in use (`3000`, `4000`, `5432`, `30080`):** Check listeners with `ss -tlnp | grep -E ':(3000|4000|5432|30080)\b'`.
- **`cloudops-backend` fails after `.env` password change:** Existing PostgreSQL data in `cloudops_postgres_data` retains the password from initial bootstrap. Restore the matching `POSTGRES_PASSWORD` or explicitly reset the dev volume.
- **Docker page in UI shows `Unavailable`:** Expected inside Docker Compose and Kubernetes because neither mounts `/var/run/docker.sock` into the backend container for least-privilege isolation.
- **Infrastructure page shows `CLI unavailable` or `plan-summary not_generated` inside containers:** [backend/Dockerfile](backend/Dockerfile) packages non-sensitive `.tf` module and environment definitions (excluding `.tfstate`, `.tfvars`, and `.env`), and `docker-compose.yml` mounts `./terraform` read-only so host `plan-summary.json` updates are visible. The `terraform` CLI binary is intentionally omitted from the runtime image, missing plan summaries truthfully report `not_generated` (run `./scripts/terraform-localstack-plan.sh` on the host), LocalStack ECR remains unsupported in Community edition, and runtime visibility does not mean Terraform has been applied or AWS provisioned.
- **Argo CD or Monitoring UI inaccessible directly:** Both are intentionally `ClusterIP`-only; use `kubectl port-forward` to `127.0.0.1`.
- **Docker build or Trivy DB pull fails behind proxy:** Ensure Docker daemon proxy/registry settings or pre-populated `trivy-cache` volume are available.

---

## Known Limitations & Future Improvements

- **Local `kind` environment vs public cloud:** NexOps targets local `kind` (`nexops-local`) and Docker Compose rather than a public-cloud production cluster; `kindnet` enforces `NetworkPolicy` locally via `kube-network-policies` (`nftables`), keeping `nexops-backend` internal (`ClusterIP :4000`) and reachable only via the frontend proxy (`127.0.0.1:30080`), `monitoring` metrics scraping (`:9091`), or `kubectl port-forward`.
- **No application authentication / authorization:** The NexOps UI and REST API do not enforce user login or RBAC and assume private loopback / trusted local access. In `docker-compose.yml`, `frontend` binds `${FRONTEND_BIND_ADDRESS:-127.0.0.1}:${FRONTEND_PORT:-3000}:8080` (`127.0.0.1:3000` localhost default); changing `FRONTEND_BIND_ADDRESS` (e.g., to `0.0.0.0`) can expose the unauthenticated dashboard and proxied write API to other network interfaces.
- **Docker & Terraform container runtime limits:** `/var/run/docker.sock` is intentionally unmounted in Compose/K8s. While [backend/Dockerfile](backend/Dockerfile) packages non-sensitive `.tf` definitions (and Compose mounts `./terraform:ro` for live `plan-summary.json` updates), the `terraform` CLI binary is omitted from the runtime image, missing plan summaries report `not_generated`, AWS provisioning remains disabled (`AWS_STS_ENABLED=false`), LocalStack Community does not support ECR, and runtime visibility never implies Terraform was applied or infrastructure provisioned.
- **AWS not configured & LocalStack Community scope:** `AWS_STS_ENABLED=false`, real AWS credentials are absent, and ECR/KMS rotation/real IAM enforcement differ between LocalStack Community and real AWS.
- **Cluster-internal Argo CD TLS & Alertmanager:** `ARGOCD_INSECURE_TLS=true` is enabled for self-signed `kind` Argo CD certificates (production should mount a cluster CA bundle), and Alertmanager uses a `local-null` receiver with no external notification webhooks.

See [docs/implementation-plan.md](docs/implementation-plan.md) for the complete phased roadmap and verification history.

---

## Documentation & Contributing

- [Application Architecture & ER Schema](docs/application-architecture.md) — Full-stack services, REST routes, PostgreSQL migrations, and platform layers
- [Architecture Decisions & Trade-offs](docs/architecture-decisions.md) — Rationale behind Compose vs. `kind`, `ClusterIP` + `NetworkPolicy`, Helm/Argo CD ownership, metrics isolation, and read-only Terraform/AWS guardrails
- [Five-Minute Live Demo Guide](docs/demo-guide.md) — Step-by-step read-only cluster and dashboard walkthrough
- [Contributing Guide](CONTRIBUTING.md) — Local setup, validation checks, Trivy scans, branching/commit conventions, and PR checklist

---

## License

NexOps is licensed under the **Apache License 2.0** (SPDX identifier: `Apache-2.0`).

- Full repository license text: [LICENSE](LICENSE)
- Official Apache License 2.0 specification: https://www.apache.org/licenses/LICENSE-2.0
