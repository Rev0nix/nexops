# NexOps Application & Platform Architecture

This document provides the end-to-end architecture of **NexOps**, covering the React frontend, Express REST API, PostgreSQL schema and migrations, Docker Compose stack, Kubernetes/Helm deployment, CI/CD with Trivy, Argo CD GitOps, Prometheus/Grafana observability, and Terraform/LocalStack planning.

Specialized deep-dive references:
- [Kubernetes & Helm Architecture](kubernetes-architecture.md)
- [CI/CD Pipeline Architecture](ci-cd-architecture.md)
- [Argo CD GitOps Runbook](argocd-gitops.md)
- [Monitoring & Observability Architecture](observability.md)
- [Terraform & Optional AWS Architecture](terraform-aws.md)

---

## 1. High-Level Platform Topology

```mermaid
flowchart TB
  Browser["Operator Browser / curl<br/>http://127.0.0.1:30080 (kind) · http://127.0.0.1:3000 (Compose)"]
  Browser --> Nginx["Frontend Container (Nginx Unprivileged :8080)<br/>React 19 SPA + /api/*, /health, /ready Reverse Proxy<br/>/metrics -> 403 METRICS_INTERNAL_ONLY"]

  Nginx -->|"HTTP :4000 (ClusterIP / Compose net)"| API["Express 4 REST API (Node.js 22, UID 1000)<br/>Helmet · CORS · Rate Limit · Zod · Pino"]
  API -->|"pg Pool (TCP :5432)"| PG["PostgreSQL 16 Alpine<br/>6 SQL Migrations · Persistent PVC/Volume"]
  API -->|"In-Cluster RBAC"| K8S["Kubernetes API (nexops-local)"]
  API -->|"HTTPS + Read-Only Token"| ARGO["Argo CD v3.6.4 (argocd)"]
  API -->|"Allowlisted PromQL"| PROM["Prometheus v3.16.0 (monitoring)"]
  PROM -->|"Internal Scrape :9091/metrics"| MetricsApp["Express Metrics Listener (:9091)<br/>prom-client Metrics"]
  PROM -->|"Datasource"| GRAF["Grafana v13.3.2 (5 Dashboards)"]
  PROM -->|"Alert Rules"| AM["Alertmanager v0.35.1 (local-null)"]
```

---

## 2. React Frontend (`frontend/`)

Built with **React 19**, **Vite 7**, **Tailwind CSS 3**, **React Router 7**, **Recharts 2**, and **Lucide React**, served in containers by `nginxinc/nginx-unprivileged:1.29-alpine` on port `8080`.

- **Entry & Routing (`frontend/src/App.jsx`):** Uses `<ThemeProvider>` (midnight dark-first theme + light toggle) and `<ApiStatusProvider>` (polls `/health`, `/ready`, and shared refresh state) wrapped around 9 dashboard routes inside `Layout.jsx`:
  - `/` (`OverviewPage.jsx`) — Live PostgreSQL counts, runtime stats, integration matrix, and forms to register services or record deployments.
  - `/pipelines` (`PipelinesPage.jsx`, `frontend/src/utils/githubWorkflowUrl.js`) — Live GitHub Actions workflow runs (`Rev0nix/nexops`) with strict URL validation (`https://github.com/<owner>/<repo>/actions/runs/<id>`), separated from persisted PostgreSQL CI/CD `pipeline_runs`/stages and manual run recording.
  - `/docker` (`DockerPage.jsx`) — Docker Engine containers and images when `/var/run/docker.sock` is accessible; displays explicit `Unavailable` banner in Compose/Kubernetes.
  - `/kubernetes` (`KubernetesPage.jsx`) — Live cluster nodes, namespaces, deployments, pods, and services via `@kubernetes/client-node` / Kubernetes REST API.
  - `/argocd` (`ArgoCdPage.jsx`) — Live Argo CD `Application` sync/health summary, managed resources, and sync history.
  - `/monitoring` (`MonitoringPage.jsx`) — Cluster CPU/memory utilization, HTTP request rate, P50/P95/P99 latency charts, Prometheus scrape targets, and alert rules.
  - `/infrastructure` (`InfrastructurePage.jsx`) — Read-only inspection of packaged `/app/terraform` definitions (plus `./terraform:ro` in Compose), LocalStack Community `plan-summary.json` viewer, AWS safety guardrails, and tracked infrastructure inventory.
  - `/activity` (`ActivityPage.jsx`) — Filterable PostgreSQL audit feed across `service`, `deployment`, `pipeline`, `infrastructure`, and `system` categories.
  - `/settings` (`SettingsPage.jsx`) — API connection diagnostics, readiness mode, theme toggle, and full integration status list.
- **API Client (`frontend/src/api/client.js`, `endpoints.js`, `useApiResource.js`):** Uses `VITE_API_BASE_URL` (default `http://localhost:4000/api/v1` in local dev, `/api/v1` in Docker/Kubernetes Nginx builds) with `AbortController` timeouts (`8000ms`), typed `ApiError`, and clean loading/error/empty states (`StatePanel.jsx`).

---

## 3. Express Backend & REST API Structure (`backend/`)

Built with **Node.js 22** (`ESM`) and **Express 4** (`backend/src/app.js`, `server.js`):

- **Two HTTP Listeners:**
  1. **Primary API Server (`PORT=4000`):** Mounts `helmet()`, `cors()`, `express-rate-limit` (`300` req/min; skips `/health`, `/ready`, `/metrics`), `express.json({ limit: "256kb" })`, Pino request logger (`requestLogger.js`), Prometheus HTTP metrics middleware (`metricsMiddleware.js`), root health routes, `/api/v1` router, `notFoundHandler`, and `errorHandler`.
  2. **Dedicated Internal Metrics Server (`METRICS_PORT=9091` in Kubernetes):** `createMetricsApp()` exposes `/metrics` internally for Prometheus scraping while `METRICS_INTERNAL_ONLY=true` returns `HTTP 403 METRICS_INTERNAL_ONLY` on `:4000/metrics` and Nginx `:8080/metrics`.
- **Environment Validation (`backend/src/config/env.js`):** Zod schema validates all configuration at startup (`NODE_ENV`, `PORT`, `DATABASE_URL`/`POSTGRES_*`, `CORS_ORIGIN`, `KUBE_*`, `PROMETHEUS_*`, `METRICS_*`, `ARGOCD_*`, `GITHUB_REPO`, `TERRAFORM_*`, `LOCALSTACK_*`, `AWS_STS_ENABLED`).

### REST API Endpoints

| Method & Path | Route Module | Validation / Behavior |
| --- | --- | --- |
| `GET /health` | `healthRoutes.js` | Liveness status, service metadata, version, uptime |
| `GET /ready` | `healthRoutes.js` | PostgreSQL connectivity and migration readiness (`appliedCount`, `pendingCount`) |
| `GET /metrics` | `healthRoutes.js` | `prom-client` text metrics (blocked with `403` when `METRICS_INTERNAL_ONLY=true`) |
| `GET /api/v1/overview` | `overviewRoutes.js` | Aggregated PostgreSQL counts, runtime stats, recent deployments/pipelines/activity, integration statuses |
| `GET /api/v1/integrations` | `integrationsRoutes.js` | Real-time probe statuses across PostgreSQL, Docker, Kubernetes, Prometheus, GitHub Actions, Terraform, AWS, Argo CD |
| `GET /api/v1/services` | `servicesRoutes.js` | Paginated registered services (`limit`, `offset`, `environment`, `status`) |
| `POST /api/v1/services` | `servicesRoutes.js` | Zod-validated service registration + transactional activity event |
| `GET /api/v1/deployments` | `deploymentsRoutes.js` | Paginated deployment history (`limit`, `offset`, `environment`, `status`, `serviceId`) |
| `POST /api/v1/deployments` | `deploymentsRoutes.js` | Zod-validated deployment record linked to `services` + activity event |
| `GET /api/v1/pipelines` | `pipelinesRoutes.js` | Persisted pipeline runs/stages + live GitHub Actions workflow runs (`Rev0nix/nexops`) |
| `POST /api/v1/pipelines` | `pipelinesRoutes.js` | Zod-validated pipeline run + ordered stages + activity event |
| `GET /api/v1/docker` | `dockerRoutes.js` | Docker Engine `/info`, containers, and images over Unix socket (or explicit `unavailable`) |
| `GET /api/v1/kubernetes` | `kubernetesRoutes.js` | Cluster version, nodes, namespaces, deployments, pods, and services (or `not_connected`) |
| `GET /api/v1/argocd/status` | `argocdRoutes.js` | Argo CD server version and application sync/health summary |
| `GET /api/v1/argocd/applications` | `argocdRoutes.js` | Listed Argo CD applications and sync policies |
| `GET /api/v1/argocd/applications/:name` | `argocdRoutes.js` | Single Argo CD application details, managed resources, and revision history |
| `GET /api/v1/monitoring` | `monitoringRoutes.js` | Process/host runtime telemetry + Prometheus connection check |
| `GET /api/v1/monitoring/status` | `monitoringRoutes.js` | Prometheus version, target summary, and alert summary |
| `GET /api/v1/monitoring/targets` | `monitoringRoutes.js` | Active/dropped scrape targets (`state=active\|dropped\|all`) |
| `GET /api/v1/monitoring/cluster` | `monitoringRoutes.js` | Cluster CPU/memory utilization, node health, pod phases, and deployment health |
| `GET /api/v1/monitoring/metrics` | `monitoringRoutes.js` | Windowed HTTP request rate, error rate, and latency P50/P95/P99 (`window=15m\|30m\|1h\|3h\|6h`) |
| `GET /api/v1/monitoring/alerts` | `monitoringRoutes.js` | Active/pending alerts and loaded `PrometheusRule` groups |
| `GET /api/v1/infrastructure` | `infrastructureRoutes.js` | Terraform module/CLI inspection, sanitized LocalStack `plan-summary.json`, AWS guardrails, and `infra_resources` |
| `POST /api/v1/infrastructure` | `infrastructureRoutes.js` | Zod-validated infrastructure resource tracking + activity event |
| `GET /api/v1/activity` | `activityRoutes.js` | Filtered audit log (`category`, `severity`, `limit`, `offset`) |

---

## 4. PostgreSQL Architecture, Migrations & Schema

- **Connection Pool (`backend/src/db/pool.js`):** Uses `pg.Pool` with configurable `DB_POOL_MAX` (`10`), `DB_CONNECTION_TIMEOUT_MS` (`5000`), `DB_IDLE_TIMEOUT_MS` (`30000`), and `DB_STATEMENT_TIMEOUT_MS` (`10000`), plus clean shutdown on `SIGINT`/`SIGTERM`.
- **Migration Runner (`backend/src/db/migrator.js`, `cli.js`):** Tracks applied filenames and SHA-256 checksums in `schema_migrations`, applying SQL files transactionally in lexicographical order (`migrate` and `status` commands).
- **Repositories (`backend/src/db/repositories/`):** Transactional queries with parameterized bindings (`$1`, `$2`, ...) across `servicesRepository`, `deploymentsRepository`, `pipelinesRepository`, `infraResourcesRepository`, `activityRepository`, and `overviewRepository`.

### Existing Six Migrations (`backend/src/db/migrations/`)

1. `001_create_services.sql` — Creates `services` table (`id`, `name`, `environment`, `owner`, `repository_url`, `status`, `description`, timestamps) with `UNIQUE (name, environment)`.
2. `002_create_deployments.sql` — Creates `deployments` table referencing `services(id)` (`ON DELETE RESTRICT`) for release image tags, commit SHAs, status, and actor.
3. `003_create_pipeline_runs.sql` — Creates `pipeline_runs` table optionally referencing `services(id)` (`ON DELETE SET NULL`) for pipeline name, branch, commit SHA, trigger type, and status.
4. `004_create_pipeline_stages.sql` — Creates `pipeline_stages` table referencing `pipeline_runs(id)` (`ON DELETE CASCADE`) with unique `(pipeline_run_id, stage_order)` and `(pipeline_run_id, stage_name)`.
5. `005_create_infra_resources.sql` — Creates `infra_resources` table (`resource_name`, `resource_type`, `provider`, `environment`, `status`, `region`, `metadata JSONB`) with `UNIQUE (provider, resource_name, environment)`.
6. `006_create_activity_events.sql` — Creates `activity_events` table optionally referencing `services(id)` (`ON DELETE SET NULL`) for categorized audit events (`deployment`, `pipeline`, `system`, `infrastructure`, `service`).

### Entity-Relationship Diagram

```mermaid
erDiagram
  services {
    uuid id PK
    varchar name
    varchar environment
    varchar owner
    text repository_url
    varchar status
    text description
    timestamptz created_at
    timestamptz updated_at
  }

  deployments {
    uuid id PK
    uuid service_id FK
    varchar environment
    varchar image_tag
    varchar commit_sha
    varchar status
    varchar triggered_by
    text notes
    timestamptz created_at
    timestamptz updated_at
  }

  pipeline_runs {
    uuid id PK
    uuid service_id FK
    varchar pipeline_name
    varchar branch
    varchar commit_sha
    varchar trigger_type
    varchar status
    timestamptz started_at
    timestamptz finished_at
    timestamptz created_at
    timestamptz updated_at
  }

  pipeline_stages {
    uuid id PK
    uuid pipeline_run_id FK
    varchar stage_name
    integer stage_order
    varchar status
    integer duration_ms
    text details
    timestamptz created_at
    timestamptz updated_at
  }

  infra_resources {
    uuid id PK
    varchar resource_name
    varchar resource_type
    varchar provider
    varchar environment
    varchar status
    varchar region
    jsonb metadata
    timestamptz created_at
    timestamptz updated_at
  }

  activity_events {
    uuid id PK
    varchar category
    varchar severity
    varchar title
    text message
    varchar actor
    uuid service_id FK
    jsonb metadata
    timestamptz created_at
    timestamptz updated_at
  }

  services ||--o{ deployments : "has (ON DELETE RESTRICT)"
  services ||--o{ pipeline_runs : "tracks (ON DELETE SET NULL)"
  pipeline_runs ||--o{ pipeline_stages : "contains (ON DELETE CASCADE)"
  services ||--o{ activity_events : "audits (ON DELETE SET NULL)"
```

---

## 5. Platform Layers Summary

- **Docker Compose (`docker-compose.yml`):** Builds `backend` from the repository-root context (with `.dockerignore` excluding `.git`, `.env`, `.tfstate`, `.tfvars`, and unrelated directories), runs `postgres:16-alpine` (`cloudops-postgres`), one-shot `migrate` (`cloudops-migrate`), `backend` (`cloudops-backend`, `127.0.0.1:4000`, mounting `./terraform:/app/terraform:ro`), and `frontend` (`cloudops-frontend`, `${FRONTEND_BIND_ADDRESS:-127.0.0.1}:3000->8080`) on isolated bridge network `cloudops_internal` with named volume `cloudops_postgres_data`, `cap_drop: ALL`, `no-new-privileges`, `read_only: true`, and resource caps.
- **Kubernetes & Helm (`helm/nexops/`, `k8s/`):** Deploys to `nexops` namespace (`PodSecurity: restricted`) in `kind` cluster `nexops-local`. `nexops-backend` (`TERRAFORM_DIR=/app/terraform`, packaging non-sensitive `.tf` files and optional `plan-summary.json`) is internal `ClusterIP :4000` (plus `nexops-backend-metrics` `:9091`), `nexops-frontend` exposes `NodePort 30080`, `nexops-postgres` uses `1Gi` RWO PVC (`strategy: Recreate`), and `kindnetd` enforces `NetworkPolicy` via `nftables` (see [kubernetes-architecture.md](kubernetes-architecture.md)).
- **CI/CD & Trivy (`.github/workflows/ci.yml`):** Runs 6 jobs (`backend`, `frontend`, `security-fs`, `docker`, `terraform`, `helm`) with SHA-pinned actions, ephemeral PostgreSQL integration tests, `npm audit`, `trivy fs`, `trivy config`, `trivy image`, `terraform fmt`/`validate`, and `helm lint`/`template` (see [ci-cd-architecture.md](ci-cd-architecture.md)).
- **Argo CD GitOps (`gitops/`):** Argo CD `v3.6.4` manages `nexops-demo` (`nexops-gitops-demo`, `prune: true`, `selfHeal: true`) and `nexops-monitoring` (`monitoring`), cleanly separated from Helm-managed `nexops` (see [argocd-gitops.md](argocd-gitops.md)).
- **Prometheus, Grafana & Alertmanager (`monitoring/`):** `kube-prometheus-stack` `94.5.0` scrapes `nexops-backend-metrics:9091`, provisions 5 Grafana dashboards and 7 `PrometheusRule` alerts, and routes alerts to `local-null` (see [observability.md](observability.md)).
- **Terraform & LocalStack (`terraform/`):** 5 reusable AWS modules (`networking`, `ecr`, `iam`, `compute`, and LocalStack S3 backup simulation `s3-backup`). `dev` (`networking`, `ecr`, `iam`, `compute`) validates offline, while `localstack` (`networking`, `iam`, `compute`, `s3-backup`, excluding Pro-only `ecr`) targets LocalStack Community `4.4.0` with `s3_use_path_style = true`, loopback-only endpoints, `AWS_STS_ENABLED=false`, and zero `terraform apply` (automated PostgreSQL backup upload/restore awaits Phase 15.5; see [terraform-aws.md](terraform-aws.md)).
