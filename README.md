# CloudOps — End-to-End DevOps Automation Platform

A production-oriented DevOps, SRE, and Cloud Engineering portfolio project demonstrating an end-to-end software delivery lifecycle from local development to Kubernetes, Helm, observability, Terraform/AWS, and GitOps with Argo CD.

> **Current Status:** Phase 3 complete (PostgreSQL 16 integration, versioned SQL migrations, repository layer, and persistent dashboard API on branch `feature/phase-3-postgresql`).

## Repository Layout

```text
cloudops-platform/
├── .github/workflows/   # GitHub Actions CI & Docker/Trivy pipelines (Phase 5)
├── argocd/              # Argo CD Application and GitOps manifests (Phase 10)
├── backend/             # Node.js + Express REST API, PostgreSQL layer, /metrics
├── docs/                # Architecture, guides, runbooks, and implementation plan
├── frontend/            # React + Vite + Tailwind DevOps/SRE dashboard
├── helm/cloudops/       # Reusable Helm chart (Phase 7)
├── k8s/                 # Kubernetes manifests (Phase 6)
├── monitoring/          # Prometheus & Grafana configuration (Phase 8)
├── scripts/             # Database init and automation scripts
└── terraform/           # Optional AWS infrastructure modules (Phase 9)
```

---

## Local Development (Phase 3)

### Prerequisites
- **Node.js** `>= 20` (tested on `v26.12.1`) and **npm** (`11.20.0`)
- **Docker** and **Docker Compose** (for PostgreSQL 16 Alpine and optional Docker Engine telemetry)

### 1. Environment Configuration

Copy `.env.example` to `.env` before starting PostgreSQL or the backend (never commit `.env`):

```bash
cp .env.example .env
```

Review and update `POSTGRES_PASSWORD`, `DATABASE_URL`, and `TEST_DATABASE_URL` in `.env`.
Key PostgreSQL defaults:
- Bound strictly to localhost: `127.0.0.1:5432`
- Development database: `cloudops`
- Isolated integration test database: `cloudops_test`
- Pool timeouts: `DB_POOL_MAX=10`, `DB_CONNECTION_TIMEOUT_MS=5000`, `DB_STATEMENT_TIMEOUT_MS=10000`

### 2. Start PostgreSQL 16 (Docker Compose)

```bash
# Start PostgreSQL 16 Alpine with persistent volume cloudops_postgres_data
npm run db:up

# Verify container health
docker compose ps
```

### 3. Run Database Migrations & Check Status

```bash
# Apply versioned SQL migrations (safe & idempotent)
npm run db:migrate

# Inspect applied vs pending migrations
npm run db:status
```

### 4. Install Dependencies & Start App

```bash
npm --prefix backend install
npm --prefix frontend install

# Terminal 1: Start Express API (port 4000)
npm run dev:backend

# Terminal 2: Start React + Vite dashboard (port 5173)
npm run dev:frontend
```

Open `http://localhost:5173` in your browser.

### 5. Backend Endpoints

- `GET /health` — Application health, uptime, version, environment.
- `GET /ready` — API readiness and live PostgreSQL + migration connectivity (`200` when ready, `503` when DB unavailable).
- `GET /metrics` — Prometheus-compatible metrics via `prom-client`.
- `GET /api/v1/overview` — Live PostgreSQL counts, recent deployments/activity, runtime metrics, and integration matrix.
- `GET /api/v1/services` / `POST /api/v1/services` — Paginated service registry persisted in PostgreSQL.
- `GET /api/v1/pipelines` / `POST /api/v1/pipelines` — Pipeline runs and ordered stages persisted in PostgreSQL (+ optional GitHub Actions telemetry).
- `GET /api/v1/deployments` / `POST /api/v1/deployments` — Deployment records persisted in PostgreSQL with foreign-key validation.
- `GET /api/v1/infrastructure` / `POST /api/v1/infrastructure` — Tracked infrastructure resource inventory + Terraform/AWS/Argo CD status.
- `GET /api/v1/activity` — Filterable, paginated audit trail persisted in PostgreSQL.
- `GET /api/v1/docker` — Live Docker Engine containers & images via `/var/run/docker.sock`.
- `GET /api/v1/kubernetes` — Cluster connection status (Phase 6).
- `GET /api/v1/monitoring` — Live process/host/HTTP metrics & Prometheus status (Phase 8).
- `GET /api/v1/integrations` — Combined integration connection status.

### 6. Linting, Testing & Production Build

Integration tests run strictly against the isolated `cloudops_test` database (`TEST_DATABASE_URL`) and refuse to execute against non-test databases.

```bash
# Lint backend and frontend
npm run lint

# Run all unit + PostgreSQL integration + frontend tests
npm test

# Run only PostgreSQL integration tests
npm --prefix backend run test:integration

# Build frontend production bundle (frontend/dist/)
npm run build:frontend
```

### 7. Stopping PostgreSQL & Managing Data

```bash
# Stop container while preserving persistent volume cloudops_postgres_data
npm run db:down

# Stop container AND permanently delete database volume (destructive!)
docker compose down -v
```

### Troubleshooting

- **Port `5432` already in use:** Check existing listeners with `ss -tlnp | grep :5432` and update `POSTGRES_PORT`, `DATABASE_URL`, and `TEST_DATABASE_URL` in `.env` if needed.
- **`/ready` returns `503 not_ready`:** Confirm `cloudops-postgres` is healthy via `docker compose ps` and that `.env` credentials match the initialized database volume.
- **Migration checksum mismatch:** Never edit an already-applied migration SQL file; create a new versioned file (`007_*.sql`).
- **CORS blocked in browser:** Ensure `CORS_ORIGIN` in `.env` matches the exact frontend origin (default `http://localhost:5173`).

See [docs/implementation-plan.md](docs/implementation-plan.md) for the full 11-phase roadmap.
