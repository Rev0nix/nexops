# CI/CD Pipeline Architecture (Phase 5 & Phase 11)

NexOps uses GitHub Actions ([.github/workflows/ci.yml](../.github/workflows/ci.yml)) to validate code quality, PostgreSQL integration, production builds, Docker images, Terraform modules, Helm charts, and repository/IaC security on every pull request to `main`, push to `main`, or manual dispatch.

## Pipeline Flow

```mermaid
flowchart LR
  Trigger["Trigger: PR to main / Push to main / Manual"] --> Concurrency["Concurrency: cancel obsolete runs per ref"]
  Concurrency --> Backend["Job: backend<br/>Node 22 + postgres:16-alpine<br/>npm ci -> lint -> advisory audit -> unit -> integration"]
  Concurrency --> Frontend["Job: frontend<br/>Node 22<br/>npm ci -> lint -> advisory audit -> vitest -> vite build"]
  Concurrency --> TrivyFS["Job: security-fs<br/>Trivy fs + Trivy config<br/>vuln + misconfig + secret (HIGH/CRITICAL)"]
  Concurrency --> Terraform["Job: terraform<br/>Terraform v1.17.3<br/>fmt -check + validate (dev & localstack)"]
  Concurrency --> Helm["Job: helm<br/>helm lint + helm template"]
  Backend --> Docker["Job: docker<br/>docker compose config -q<br/>Build backend & frontend images"]
  Frontend --> Docker
  Docker --> TrivyImg["Trivy image scans<br/>cloudops-backend & cloudops-frontend<br/>Fail on HIGH/CRITICAL"]
```

## Security & Reliability Controls

- **Least privilege:** Top-level `permissions: contents: read` only; no registry publish tokens or AWS deployment credentials are configured.
- **Supply-chain pinning:** Third-party actions (`actions/checkout`, `actions/setup-node`, `docker/setup-buildx-action`, `docker/build-push-action`, `aquasecurity/trivy-action`, `hashicorp/setup-terraform`) are pinned to immutable commit SHAs.
- **Isolated test database:** `backend` spawns an ephemeral `postgres:16-alpine` service container with health checks (`pg_isready`) and temporary CI-only credentials; `db.integration.test.js` runs strictly against `cloudops_test`.
- **Blocking security gates (`CRITICAL,HIGH`):**
  - `security-fs` runs both `trivy fs` (`vuln,misconfig,secret`) and `trivy config` across Dockerfiles, Kubernetes manifests, Helm templates, GitOps manifests, monitoring manifests, and Terraform modules with `exit-code: "1"`.
  - `docker` validates `docker compose config -q`, builds the local backend and frontend images (`push: false`), and scans both images with Trivy (`exit-code: "1"`).
- **Advisory dependency auditing:** `backend` and `frontend` jobs run `npm audit --omit=dev --audit-level=high` as non-blocking warnings so future upstream dependency advisories are surfaced in CI logs without false build breaks from unreviewed breaking-major bumps.
- **Dependency hygiene:** Production images omit dev dependencies (`npm ci --omit=dev`), and both `zod` (`^4.6.7`) and `vitest` (`^5.1.2`, removing legacy `tinypool`) are kept patched so both `npm audit` and `trivy fs --include-dev-deps` report zero HIGH/CRITICAL advisories.
