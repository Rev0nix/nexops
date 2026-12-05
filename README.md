# CloudOps — End-to-End DevOps Automation Platform

A production-oriented DevOps, SRE, and Cloud Engineering portfolio project demonstrating an end-to-end software delivery lifecycle from local development to Kubernetes, Helm, observability, Terraform/AWS, and GitOps with Argo CD.

> **Current Status:** Phase 2 complete (React + Vite Dashboard & Express REST API on branch `feature/phase-2-frontend-backend`).

## Repository Layout

```text
cloudops-platform/
├── .github/workflows/   # GitHub Actions CI & Docker/Trivy pipelines (Phase 5)
├── argocd/              # Argo CD Application and GitOps manifests (Phase 10)
├── backend/             # Node.js + Express REST API, /health, /ready, /metrics
├── docs/                # Architecture, guides, runbooks, and implementation plan
├── frontend/            # React + Vite + Tailwind DevOps/SRE dashboard
├── helm/cloudops/       # Reusable Helm chart (Phase 7)
├── k8s/                 # Kubernetes manifests (Phase 6)
├── monitoring/          # Prometheus & Grafana configuration (Phase 8)
├── scripts/             # Local automation and verification scripts
└── terraform/           # Optional AWS infrastructure modules (Phase 9)
```

---

## Local Development (Phase 2)

### Prerequisites
- **Node.js** `>= 20` (tested on `v26.12.1`) and **npm** (`11.20.0`)
- **Docker** (optional for live Docker Engine telemetry on `/api/v1/docker`)

### 1. Environment Configuration

Copy `.env.example` to `.env` if you need custom local overrides (do **not** commit `.env`):

```bash
cp .env.example .env
```

Key defaults:
- Backend API: `http://localhost:4000` (`PORT=4000`)
- Frontend Dev Server: `http://localhost:5173` (`CORS_ORIGIN=http://localhost:5173`, `VITE_API_BASE_URL=http://localhost:4000/api/v1`)

### 2. Install Dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 3. Start Backend & Frontend Locally

Run in two separate terminals from the repository root:

```bash
# Terminal 1: Start Express API (port 4000)
npm run dev:backend

# Terminal 2: Start React + Vite dashboard (port 5173)
npm run dev:frontend
```

Open `http://localhost:5173` in your browser.

### 4. Backend Endpoints

- `GET /health` — Application health, uptime, version, environment.
- `GET /ready` — API readiness and PostgreSQL status (`not_configured` until Phase 3).
- `GET /metrics` — Prometheus-compatible metrics via `prom-client`.
- `GET /api/v1/overview` — Aggregated counts, runtime metrics, and integration status matrix.
- `GET /api/v1/services` / `POST /api/v1/services` — Service registry (Zod-validated; persistence in Phase 3).
- `GET /api/v1/pipelines` / `POST /api/v1/pipelines` — CI/CD runs & optional GitHub Actions API sync.
- `GET /api/v1/deployments` / `POST /api/v1/deployments` — Deployment records (persistence in Phase 3).
- `GET /api/v1/docker` — Live Docker Engine containers & images via `/var/run/docker.sock` (or explicit unavailable status).
- `GET /api/v1/kubernetes` — Cluster connection status (Phase 6).
- `GET /api/v1/monitoring` — Live process/host/HTTP metrics & Prometheus status (Phase 8).
- `GET /api/v1/infrastructure` — Terraform & AWS integration status (Phase 9).
- `GET /api/v1/activity` — Filterable activity feed (persistence in Phase 3).
- `GET /api/v1/integrations` — Combined integration connection status.

### 5. Linting, Testing & Production Build

```bash
# Lint backend and frontend
npm run lint

# Run all automated tests (Vitest + Supertest + React Testing Library)
npm test

# Build frontend production bundle (frontend/dist/)
npm run build:frontend
```

### Troubleshooting

- **Port already in use (`4000` or `5173`):** Check running processes with `ss -tlnp | grep -E ':(4000|5173)\b'` and update `PORT` or `CORS_ORIGIN` / `VITE_API_BASE_URL` in `.env` if needed.
- **CORS blocked in browser:** Ensure `CORS_ORIGIN` in `.env` matches the exact frontend origin (default `http://localhost:5173`).
- **Docker page shows Unavailable:** Verify `/var/run/docker.sock` exists and your user belongs to the `docker` group (`docker ps`), or set `DOCKER_ENABLED=false`.
- **PostgreSQL / Kubernetes / Prometheus show Not Connected or Pending:** These integrations are scheduled for Phases 3, 6, and 8 respectively and intentionally report unavailable rather than fabricating data.

See [docs/implementation-plan.md](docs/implementation-plan.md) for the full 11-phase roadmap.
