# CloudOps — End-to-End DevOps Automation Platform

A production-oriented DevOps, SRE, and Cloud Engineering portfolio project demonstrating an end-to-end software delivery lifecycle from local development to Kubernetes, Helm, observability, Terraform/AWS, and GitOps with Argo CD.

> **Current Status:** Phase 6 complete (Local Kubernetes deployment on `kind` cluster `nexops-local` with `k8s/base/` manifests, `helm/nexops/` Helm chart, and live K8s API dashboard integration on branch `feature/phase-6-kubernetes`).

## Repository Layout

```text
cloudops-platform/
├── .github/workflows/   # GitHub Actions CI & Docker/Trivy pipelines (Phase 5)
├── argocd/              # Argo CD Application and GitOps manifests (Phase 10)
├── backend/             # Node.js + Express REST API, Dockerfile, PostgreSQL layer
├── docs/                # Architecture, guides, runbooks, and implementation plan
├── frontend/            # React + Vite + Tailwind dashboard, Dockerfile, nginx.conf
├── helm/nexops/         # Reusable Helm chart (Phase 6)
├── k8s/                 # Kubernetes manifests & kind-config.yaml (Phase 6)
├── monitoring/          # Prometheus & Grafana configuration (Phase 8)
├── scripts/             # Database init and automation scripts
├── terraform/           # Optional AWS infrastructure modules (Phase 9)
└── docker-compose.yml   # Full-stack Compose setup (postgres, migrate, backend, frontend)
```

---

## Option A: Run the Full Stack with Docker Compose (Phase 4)

### Prerequisites
- **Docker** `>= 24` and **Docker Compose** `>= v2` (tested on Docker `29.10.1` / Compose `v5.8.1`)
- No host Node.js installation required to run via Docker Compose

### 1. Environment Configuration

```bash
cp .env.example .env
```

Review and update `POSTGRES_PASSWORD`, `DATABASE_URL`, `TEST_DATABASE_URL`, and `CORS_ORIGIN` in `.env` (never commit `.env`):
- `FRONTEND_PORT=3000` (Nginx UI exposed on `http://localhost:3000`)
- `COMPOSE_VITE_API_BASE_URL=/api/v1` (browser calls `/api/v1` on Nginx, which proxies internally to `http://backend:4000`)
- `CORS_ORIGIN=http://localhost:5173,http://localhost:3000`
- `POSTGRES_PORT=5432` (bound strictly to `127.0.0.1:5432` on the host)

### 2. Build & Start All Services

```bash
docker compose up -d --build
```

Startup sequence:
1. `cloudops-postgres` (`postgres:16-alpine`) starts and passes `pg_isready` health check.
2. `cloudops-migrate` runs `node src/db/cli.js migrate` once and exits `0`.
3. `cloudops-backend` (`node:22-alpine`, non-root `node` UID `1000`) starts and passes `/health` health check.
4. `cloudops-frontend` (`nginxinc/nginx-unprivileged:1.27-alpine`, non-root `nginx` UID `101`) starts and passes `/nginx-health` health check.

Open `http://localhost:3000` in your browser.

### 3. Inspect Status, Health & Logs

```bash
# Check container states and health checks
docker compose ps -a

# Follow live logs across all services
docker compose logs -f

# Check individual service logs
docker compose logs --tail=50 backend
```

### 4. Stop Containers Safely (Preserving Data)

```bash
# Stop and remove containers & network while PRESERVING PostgreSQL volume cloudops_postgres_data
docker compose down
```

> **Warning:** Never run `docker compose down -v` routinely—the `-v` flag permanently deletes the `cloudops_postgres_data` volume and all persisted records.

### 5. Database Backup & Restore

```bash
# Backup PostgreSQL database to a local SQL file
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-cloudops_user}" "${POSTGRES_DB:-cloudops}" > backup-$(date +%Y%m%d-%H%M%S).sql

# Restore from a backup SQL file
cat backup-file.sql | docker compose exec -T postgres psql -U "${POSTGRES_USER:-cloudops_user}" -d "${POSTGRES_DB:-cloudops}"
```

### 6. Production Considerations

- Local Docker Compose is **not** a production server: place a TLS-terminating reverse proxy/load balancer in front of Nginx, inject secrets via a secrets manager rather than `.env` files, pin immutable image digests, and never publish PostgreSQL (`5432`) to a public network interface.
- Hardening enabled in `docker-compose.yml`: non-root runtime users, `read_only: true` root filesystems (with scoped `tmpfs` mounts), `cap_drop: [ALL]`, `no-new-privileges:true`, internal bridge network `cloudops_internal`, and CPU/memory limits.

---

## Option B: Local Development Without Containers (Phases 2–3)

### Prerequisites
- **Node.js** `>= 20` (tested on `v26.12.1`) and **npm** (`11.20.0`)
- **Docker** (for PostgreSQL 16 Alpine)

```bash
# Start only PostgreSQL
npm run db:up

# Apply migrations & check status
npm run db:migrate
npm run db:status

# Install dependencies & start dev servers
npm --prefix backend install
npm --prefix frontend install
npm run dev:backend   # http://localhost:4000
npm run dev:frontend  # http://localhost:5173
```

---

## Linting, Testing & Build

```bash
# Lint backend and frontend
npm run lint

# Run backend unit tests, PostgreSQL integration tests (cloudops_test), and frontend tests
npm test

# Build frontend production bundle (frontend/dist/)
npm run build:frontend
```

---

## Option C: Local Kubernetes Deployment with `kind` & Helm (Phase 6)

See [docs/kubernetes-architecture.md](docs/kubernetes-architecture.md) for the full architecture, security controls, and persistence design.

### Prerequisites
- `docker`, `kind`, `kubectl`, and `helm` installed on `PATH`

### Quick Start

```bash
# 1. Create the nexops-local kind cluster (maps 127.0.0.1:30080 & 127.0.0.1:30081)
./scripts/kind-create.sh

# 2. Build local backend/frontend images and load into nexops-local
./scripts/kind-load-images.sh

# 3. Deploy NexOps with Helm (runs lint, creates Secret safely, runs DB migrations, waits for readiness)
./scripts/k8s-deploy.sh

# 4. Inspect cluster, deployments, pods, services, jobs, and PVCs
./scripts/k8s-status.sh
```

Access NexOps on Kubernetes:
- **Frontend UI:** `http://127.0.0.1:30080`
- **Backend API:** `http://127.0.0.1:30081/health` and `http://127.0.0.1:30081/ready`

### Helm & Cleanup Commands

```bash
helm lint ./helm/nexops
helm template nexops ./helm/nexops --namespace nexops

# Remove workloads while preserving PostgreSQL PVC data
./scripts/k8s-cleanup.sh

# Full teardown including PVC and kind cluster (destructive!)
./scripts/k8s-cleanup.sh --delete-pvc --delete-cluster
```

---

## Troubleshooting

- **Port already in use (`3000`, `4000`, or `5432`):** Check listeners with `ss -tlnp | grep -E ':(3000|4000|5432)\b'` and adjust `FRONTEND_PORT`, `PORT`, or `POSTGRES_PORT` in `.env`.
- **`cloudops-backend` fails to start after `.env` password change:** Existing PostgreSQL data in `cloudops_postgres_data` retains the password set on first initialization. Either restore the matching `POSTGRES_PASSWORD` or reset the dev volume explicitly (`docker compose down -v`).
- **Nginx returns `502 Bad Gateway` on `/api/*`:** Confirm `cloudops-backend` is healthy (`docker compose ps`) and inspect `docker compose logs backend`.
- **Docker page in UI shows `Unavailable`:** By design, `docker-compose.yml` does **not** mount `/var/run/docker.sock` into `cloudops-backend` for least-privilege container security.

See [docs/implementation-plan.md](docs/implementation-plan.md) for the full 11-phase roadmap.
