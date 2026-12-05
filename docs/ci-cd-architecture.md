# CI/CD Pipeline Architecture (Phase 5)

CloudOps uses GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml)) to validate code quality, PostgreSQL integration, production builds, Docker images, and container/repository security on every pull request to `main`, push to `main`, or manual dispatch.

## Pipeline Flow

```mermaid
flowchart LR
  Trigger["Trigger: PR to main / Push to main / Manual"] --> Concurrency["Concurrency: cancel obsolete runs per ref"]
  Concurrency --> Backend["Job: backend<br/>Node 22 + postgres:16-alpine<br/>npm ci -> lint -> unit -> integration"]
  Concurrency --> Frontend["Job: frontend<br/>Node 22<br/>npm ci -> lint -> vitest -> vite build"]
  Concurrency --> TrivyFS["Job: security-fs<br/>Trivy fs scan<br/>vuln + misconfig + secret (HIGH/CRITICAL)"]
  Backend --> Docker["Job: docker<br/>docker compose config -q<br/>Build backend & frontend images"]
  Frontend --> Docker
  Docker --> TrivyImg["Trivy image scans<br/>cloudops-backend & cloudops-frontend<br/>Fail on HIGH/CRITICAL"]
```

## Security & Reliability Controls

- **Least privilege:** Top-level `permissions: contents: read` only; no deployment or registry push tokens are configured in Phase 5.
- **Supply-chain pinning:** Third-party actions are pinned to immutable commit SHAs.
- **Isolated test database:** `backend` spawns an ephemeral `postgres:16-alpine` service container with health checks (`pg_isready`) and temporary CI-only credentials; `db.integration.test.js` runs strictly against `cloudops_test`.
- **Severity policy:** Trivy enforces `exit-code: 1` for `HIGH` and `CRITICAL` vulnerabilities, misconfigurations, and exposed secrets.
- **Dev-dependency note:** Trivy's default `fs` scan evaluates production dependencies, Dockerfiles, and secrets. Scanning `devDependencies` (`--include-dev-deps`) flags `tinypool@1.1.1` (pulled transitively by `vitest@3.x` test tooling only), which is not present in production Docker images (`npm ci --omit=dev`).
