# NexOps — Architecture & Implementation Plan

## 1. Environment Inspection Summary (Ubuntu 24.04.5 LTS)

| Component | Detected Status | Notes |
| --- | --- | --- |
| OS / Arch | Ubuntu 24.04.5 LTS (`x86_64`), 8 vCPU, 14 GiB RAM, 239 GiB free | Ready for local containers and `kind` |
| Git | `git` 2.43.0 | Isolated repo initialized in `cloudops-platform/` on `main` |
| Node.js / npm | Node `v26.12.1`, npm `11.20.0` | Ready for Phase 2 |
| Docker / Compose | Docker `29.10.1`, Compose `v5.8.1` | Daemon active; existing Supabase containers occupy ports `54321-54327` (port `5432` is free) |
| AWS CLI | `aws-cli/2.37.4` | Installed; no provisioning until explicit approval in Phase 9 |
| PostgreSQL client (`psql`) | Not installed | Will use Dockerized PostgreSQL (`postgres:16-alpine`) + optional `postgresql-client` |
| `kubectl` | Not installed | Required in Phase 6 |
| `kind` | Not installed | Required in Phase 6 |
| `helm` | Not installed | Required in Phase 7 |
| `trivy` | Not installed | Required in Phase 5/11 (local scanning; CI uses official Trivy action) |
| `terraform` | Not installed | Required in Phase 9 |
| `argocd` CLI | Not installed | Optional helper in Phase 10 (kubectl/UI also supported) |

---

## 2. System Architecture

```text
+-------------------------------------------------------------------+
|                     React Dashboard (Vite/Nginx)                  |
|  Overview | CI/CD | Docker | Kubernetes | Monitoring | Infra | Log |
+---------------------------------+---------------------------------+
                                  | REST (/api/v1/*)
                                  v
+-------------------------------------------------------------------+
|                   Node.js + Express Backend API                   |
|  /health  /ready  /metrics (prom-client)  /api/v1/*               |
|  Validation | Centralized Error Handler | Structured JSON Logger  |
+----+-------------+-------------+----------------+----------------+
     |             |             |                |
     v             v             v                v
+---------+  +-----------+  +----------+  +------------------+
|PostgreSQL| |Docker Sock|  |K8s API   |  |Prometheus /      |
|Migrations| |(when avail)| |(when in  |  |GitHub / Argo CD /|
|& History | |           |  |cluster)  |  |Terraform State   |
+---------+  +-----------+  +----------+  +------------------+
```

### Real-Data & Zero-Fake-Metrics Design

Every dashboard module is backed by live integrations or real PostgreSQL records and explicitly surfaces integration availability (`connected` vs `unavailable` with reason) rather than fabricating metrics:

1. **Overview & Activity**: Aggregated from PostgreSQL (`services`, `deployments`, `pipeline_runs`, `activity_events`) + live runtime/Docker/Kubernetes probes.
2. **CI/CD Pipeline**: Persisted pipeline runs & stages in PostgreSQL + optional live GitHub Actions workflow sync (`Rev0nix/nexops`), plus an API endpoint to record/trigger real local verification runs.
3. **Docker**: Queries the Docker Engine API over `/var/run/docker.sock` (read-only mount in Compose when enabled) for real containers, image tags, and container health. Explicitly reports unavailable when not mounted (e.g., inside Kubernetes pods).
4. **Kubernetes**: Uses `@kubernetes/client-node` (in-cluster ServiceAccount or opt-in kubeconfig) to inspect namespaces, pods, deployments, services, and restart counts. Explicitly reports unavailable outside Kubernetes.
5. **Monitoring**: Self-instrumented `prom-client` metrics (`/metrics`) for CPU, memory, HTTP requests, error rates, and latency histograms, plus Prometheus HTTP API queries (`PROMETHEUS_URL`) when Prometheus is running.
6. **Infrastructure (Terraform / AWS)**: Inspects packaged read-only Terraform `.tf` module/environment definitions and sanitized LocalStack `plan-summary.json` (never `.tfstate`, `.tfvars`, or secrets) alongside tracked `infra_resources` in PostgreSQL, plus non-destructive AWS identity check only when `AWS_STS_ENABLED=true` and credentials are explicitly configured.

---

## 3. Phased Execution Plan

| Phase | Objective | Key Deliverables | Tools Required |
| --- | --- | --- | --- |
| **Phase 1** | Environment & Project Structure | Git repo init, directory tree, `.gitignore`, `.env.example`, implementation plan | `git` (**Complete**) |
| **Phase 2** | React Frontend & Express Backend | Express API (`/health`, `/ready`, `/metrics`, `/api/v1/*`), validation, structured logging, React dark/light dashboard, unit/API tests | `node`, `npm` (**Complete**) |
| **Phase 3** | PostgreSQL Integration | Versioned SQL migrations, connection pool, repositories, transactional CRUD for services/deployments/pipelines/events/infra, integration tests | `docker` (Postgres 16 Alpine), `pg` (**Complete**) |
| **Phase 4** | Docker & Docker Compose | Multi-stage non-root Dockerfiles (frontend Nginx + backend Node), `docker-compose.yml`, named volume persistence, healthchecks | `docker`, `docker compose` (**Complete**) |
| **Phase 5** | GitHub Actions CI/CD | `.github/workflows/ci.yml`, lint/test/build, Trivy fs & image scans, minimal permissions | GitHub Actions, Trivy (**Complete**) |
| **Phase 6** | Local Kubernetes (`kind`) & Helm | `k8s/base/` manifests, `helm/nexops/` chart, `nexops-local` kind cluster, RBAC, probes, PVC persistence, live K8s API dashboard integration | `kubectl`, `kind`, `helm` (**Complete**) |
| **Phase 7** | Helm Charts (Covered in Phase 6) | `helm/nexops/` chart (`Chart.yaml`, `values.yaml`, templates), `helm lint` & `helm template` validation | `helm` (**Complete**) |
| **Phase 8** | Monitoring & Observability | Pinned `kube-prometheus-stack` `94.5.0` in `monitoring` via Argo CD (`nexops-monitoring`), internal `/metrics` listener (`:9091`), `ServiceMonitor`, 7 `PrometheusRule` alerts, 5 provisioned Grafana dashboards, `/api/v1/monitoring/*` & live Monitoring UI | `prometheus`, `grafana`, `helm`, `argocd` (**Complete**) |
| **Phase 9** | Terraform & Optional AWS | Modular Terraform (`networking`, `ecr`, `iam`, `compute`), isolated `dev` (offline-validated) & `localstack` environments, `23`-resource LocalStack Community `plan-summary.json` (excluding unsupported `ecr`), `docs/terraform-aws.md` cost breakdown, `/api/v1/infrastructure` & Infrastructure UI (**No real AWS apply**) | `terraform`, `localstack`, `trivy` (**Complete — LocalStack & Offline Validation**) |
| **Phase 10** | Argo CD GitOps | Pinned Argo CD `v3.6.4` in `argocd`, `gitops/` `AppProject` + `Application` (`nexops-demo`), live sync/self-heal/rollback proof, backend `/api/v1/argocd/*`, frontend Argo CD dashboard | `kubectl`, Argo CD (**Complete**) |
| **Phase 11** | Security, Testing & Docs | Local Trivy `fs`/`config`/`image` scans, backend & frontend `npm audit`, expanded backend & frontend test suites, CI Helm + Trivy `config` + advisory audit checks, updated `README.md` & `docs/*.md`, full end-to-end verification | `trivy`, `npm`, `vitest`, `helm`, `terraform` (**Complete**) |
| **Phase 12** | Production Readiness Audit & Networking Hardening | Read-only production audit uncovering active `kindnet` `NetworkPolicy` enforcement blocking NodePort `30081`; hardened `nexops-backend` to internal `ClusterIP :4000`, routed health/readiness via Nginx `127.0.0.1:30080`, tightened CSP, updated docs/scripts, and deployed Helm revision 6 | `kubectl`, `helm`, `docker`, `vitest` (**Complete**) |
| **Phase 13 (13A & 13B)** | Portfolio Docs, Runtime Security & Dashboard Polish | **13A:** `README.md` presentation & CI badges, `LICENSE` (`Apache-2.0`), `SECURITY.md`, `docs/application-architecture.md`, `docs/demo-guide.md`. **13B:** Compose `127.0.0.1` loopback binding, live GitHub Actions workflow runs UI with validated URLs (`githubWorkflowUrl.js`), packaged read-only Terraform `.tf` definitions & `.dockerignore`, Nginx `/assets/` CSP/Permissions-Policy headers, `0.6.0` version alignment, and Helm revision 7 deployment | `docker`, `helm`, `kubectl`, `vitest` (**Complete**) |
| **Phase 14** | Portfolio Showcase & Final Doc Sync | Refreshed all 5 NexOps captures + Grafana (`06`) and Infrastructure (`07`) screenshots from live `v0.6.0` cluster, added `docs/architecture-decisions.md`, `CONTRIBUTING.md`, and `.github/PULL_REQUEST_TEMPLATE.md`, and synchronized docs with Phase 13B | `chrome`, `markdown`, `git` (**Complete**) |
| **Phase 15 (15.1–15.2)** | Cloud Readiness Audit & LocalStack S3 Backup Simulation | **15.1:** Read-only cloud architecture & cost readiness audit (`15.1–15.6` roadmap). **15.2:** Hardened `s3-backup` module (`AES256`, versioning, 4-flag public access block, `30d` noncurrent / `7d` multipart lifecycle), LocalStack `s3` endpoint pinning (`127.0.0.1:4566`), proxy/config isolation, real-AWS guardrails in `infrastructureService.js`, `28`-add/`0`-change/`0`-destroy LocalStack plan, and targeted `module.s3_backup` LocalStack apply (`5` S3 resources created for `nexops-ls-localstack-postgres-backups`, **`0` objects**); real AWS provisioning remains disabled, and automated PostgreSQL backup/checksum/restore testing remains **Phase 15.5** | `terraform`, `localstack`, `aws`, `trivy`, `vitest` (**15.1–15.2 Complete**) |

---

## 4. Verification Checklist per Phase

Every phase will conclude with:
- Exact validation commands run and observed passing (no skipped checks).
- Clear instructions for the user to verify the phase independently.
- Explicit confirmation before advancing to the next phase.
