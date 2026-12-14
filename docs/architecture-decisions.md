# NexOps Architecture Decisions & Engineering Trade-offs

This document records the core infrastructure, runtime, and security design decisions implemented in **NexOps** (`v0.6.0`). Each entry captures the real context, chosen design, implementation pointers, benefits, and honest trade-offs or limitations.

---

## 1. Docker Compose vs. Kubernetes (`kind`)

- **Context / Problem:** Local developer workflows need fast edit-rebuild cycles with minimal resource overhead, while portfolio DevOps demonstrations require real Kubernetes primitives (`PodSecurity: restricted`, `NetworkPolicy`, RBAC, `ServiceMonitor`, and Helm/GitOps reconciliation).
- **Chosen Approach:** Support both **Docker Compose** (`docker-compose.yml`) for fast single-host runtime verification and a local **`kind`** Kubernetes cluster (`nexops-local`, `helm/nexops/`, `k8s/base/`) for cluster-native features.
- **Implementation in NexOps:**
  - `docker-compose.yml` runs `postgres`, one-shot `migrate`, `backend`, and `frontend` on `cloudops_internal` with `127.0.0.1` loopback port bindings (`127.0.0.1:3000` default for frontend via `${FRONTEND_BIND_ADDRESS:-127.0.0.1}`).
  - `scripts/kind-create.sh`, `scripts/kind-load-images.sh`, and `scripts/k8s-deploy.sh` deploy into `nexops-local` without touching Docker Compose or external clusters.
- **Benefits:** Low barrier to local contribution via Compose alongside realistic Kubernetes topology, RBAC, and multi-namespace isolation on `kind`.
- **Trade-offs & Limitations:** Maintaining both Compose (`nginx.conf`, `backend:4000`) and Helm/Kustomize templates (`nexops-backend:4000`) requires cross-checking proxy headers and environment defaults across both stacks.

---

## 2. Kubernetes `ClusterIP` Services and `NetworkPolicy` Enforcement

- **Context / Problem:** Exposing the backend API directly on a `kind` `NodePort` (`30081`) alongside restrictive `NetworkPolicy` rules caused external host requests to time out because `kindnet` (`kube-network-policies` / `nftables`) drops traffic not originating from allowed pods, while the unauthenticated API must remain private.
- **Chosen Approach:** Keep `nexops-backend` internal on **`ClusterIP :4000`**, expose only `nexops-frontend` via **`NodePort 30080`**, reverse-proxy `/api/*`, `/health`, and `/ready` through Nginx, and keep restrictive `NetworkPolicy` ingress rules enabled.
- **Implementation in NexOps:**
  - `helm/nexops/templates/backend-service.yaml` and `k8s/base/backend-service.yaml` define `ClusterIP :4000`.
  - `helm/nexops/templates/networkpolicy.yaml` and `k8s/base/networkpolicy.yaml` permit ingress to backend **only** from `frontend` pods (`:4000`) and namespace `monitoring` (`:9091`), and ingress to PostgreSQL **only** from `backend` and `migrate` pods (`:5432`).
  - `kubectl -n nexops port-forward svc/nexops-backend 4000:4000` provides opt-in loopback debugging.
- **Benefits:** Single public entry point (`127.0.0.1:30080`), enforced East-West network segmentation, and alignment between Nginx CSP/security headers and API routing.
- **Trade-offs & Limitations:** Direct HTTP calls to backend require `kubectl port-forward`; `nexops-frontend` remains reachable on `127.0.0.1:30080` without user authentication (`SECURITY.md`).

---

## 3. Helm Deployment & Configuration Management

- **Context / Problem:** Raw Kubernetes YAML (`k8s/base/`) works for static manifests, but local upgrades need parameterized image tags (`local`), reuse of existing secrets (`nexops-db-secret`), per-revision migration Job names, and repeatable chart linting in CI.
- **Chosen Approach:** Keep `k8s/base/` as readable baseline manifests while making the **Helm chart (`helm/nexops/`)** the primary deployment mechanism in `scripts/k8s-deploy.sh` (`DEPLOY_METHOD=helm`).
- **Implementation in NexOps:**
  - `helm/nexops/Chart.yaml` (`chart: 0.1.0`, `appVersion: "0.6.0"`) and `helm/nexops/values.yaml` parameterize image tags, pull policies (`IfNotPresent`), `secret.create: false`, `secret.existingSecret: nexops-db-secret`, resources, probes, and `NetworkPolicy`.
  - `scripts/k8s-deploy.sh` executes `helm lint` before `helm upgrade --install --wait`.
- **Benefits:** Prevents accidental overwriting of `nexops-db-secret`, avoids duplicate static Job errors on upgrades, and integrates directly with CI (`helm lint` and `helm template`).
- **Trade-offs & Limitations:** Because `values.yaml` uses `tag: local` with `pullPolicy: IfNotPresent` and `frontend-deployment.yaml` mounts `nexops-nginx` via `subPath: default.conf`, updating `:local` images or Nginx config requires an explicit `kubectl -n nexops rollout restart deployment/nexops-backend deployment/nexops-frontend`.

---

## 4. Argo CD GitOps Reconciliation & Ownership Separation

- **Context / Problem:** Managing both stateful Helm releases (`nexops-postgres-pvc`, generated Secrets) and declarative GitOps applications from Argo CD inside the same namespace risks controller conflicts or unintended PVC pruning.
- **Chosen Approach:** Enforce strict namespace-level controller ownership: **Helm** owns namespace `nexops`, while **Argo CD (`v3.6.4`)** in namespace `argocd` manages `nexops-demo` (`nexops-gitops-demo`, `prune: true`, `selfHeal: true`) and `nexops-monitoring` (`monitoring`).
- **Implementation in NexOps:**
  - `gitops/projects/nexops-demo-project.yaml` and `gitops/applications/nexops-demo.yaml` restrict source repo and destination namespace (`nexops-gitops-demo`).
  - `scripts/argocd-install.sh` creates a least-privilege read-only Argo CD account (`nexops`, `role:nexops-readonly`) and writes its token to `nexops-argocd-secret` so `backend/src/services/argocdService.js` queries Argo CD status read-only.
- **Benefits:** Demonstrates live GitOps drift detection, self-healing, and multi-source Helm chart reconciliation (`kube-prometheus-stack`) without risking `nexops-postgres-pvc`.
- **Trade-offs & Limitations:** `ARGOCD_INSECURE_TLS=true` is enabled in cluster ConfigMap defaults for Argo CD's self-signed certificate inside `kind`; production deployments must mount a trusted cluster CA certificate instead.

---

## 5. PostgreSQL Persistence & Migration Jobs

- **Context / Problem:** Application tables (`services`, `deployments`, `pipeline_runs`, `pipeline_stages`, `infra_resources`, `activity_events`) must persist across pod restarts and Helm upgrades, while Express pods must not serve requests before schema migrations complete.
- **Chosen Approach:** Run PostgreSQL 16 Alpine with a persistent volume (`Recreate` strategy for `ReadWriteOnce`), execute SQL migrations via an idempotent version-tracked Job (`nexops-migrate-r{{ .Release.Revision }}`), and gate backend startup with an `initContainer`.
- **Implementation in NexOps:**
  - `helm/nexops/templates/postgres-pvc.yaml` provisions `nexops-postgres-pvc` (`1Gi` `RWO`), mounted via `subPath: pgdata`.
  - `helm/nexops/templates/migration-job.yaml` runs `node src/db/cli.js migrate`, recording SHA-256 checksums in `schema_migrations`.
  - `helm/nexops/templates/backend-deployment.yaml` runs `initContainer: wait-for-migrations` until `schema_migrations` reports `>= 6` applied migrations.
- **Benefits:** Safe, repeatable schema upgrades across Helm revisions (confirmed `nexops-migrate-r7` cleanly skipping all `6` already-applied migrations) without dropping data.
- **Trade-offs & Limitations:** Single-replica `RWO` PostgreSQL is intentionally sized for single-node local `kind` / Compose rather than multi-AZ HA failover (`CloudNativePG` or managed RDS).

---

## 6. Prometheus Metrics Isolation & Grafana Monitoring

- **Context / Problem:** Exposing `/metrics` on the public frontend proxy leaks process internals and cluster telemetry externally, whereas cluster monitoring still needs Prometheus scraping and dashboards.
- **Chosen Approach:** Separate the Express public API listener (`:4000`) from an internal-only metrics listener (`:9091`), enforce `METRICS_INTERNAL_ONLY=true` on `:4000`/Nginx, and deploy pinned `kube-prometheus-stack` `94.5.0` via Argo CD.
- **Implementation in NexOps:**
  - `backend/src/services/metricsService.js` instruments HTTP requests, errors, duration histograms, and Node.js runtime metrics (`prom-client`).
  - `frontend/nginx.conf` and `helm/nexops/templates/nginx-configmap.yaml` return `403 METRICS_INTERNAL_ONLY` on `/metrics`.
  - `monitoring/manifests/servicemonitor-nexops-backend.yaml` scrapes `nexops-backend-metrics:9091`, and `monitoring/grafana/dashboards/` provisions 5 Grafana dashboards (`NexOps` folder).
  - `backend/src/services/monitoringService.js` runs strictly allowlisted PromQL queries against Prometheus.
- **Benefits:** Strong telemetry isolation (`403` externally, scraped internally only by namespace `monitoring`) with real-time cluster and API dashboards.
- **Trade-offs & Limitations:** Alertmanager routes to `local-null` (no external SMTP/Slack/PagerDuty webhook), and the `monitoring` namespace requires `PodSecurity: privileged` for `prometheus-node-exporter` (`hostNetwork`/`hostPID`).

---

## 7. GitHub Actions CI & Trivy Security Scanning

- **Context / Problem:** Portfolio claims around DevSecOps need enforceable, reproducible CI gates covering application code, PostgreSQL integration, container images, Helm charts, Terraform modules, and secret leaks.
- **Chosen Approach:** Configure a 6-job SHA-pinned GitHub Actions pipeline (`.github/workflows/ci.yml`) with read-only permissions (`permissions: contents: read`) and blocking `HIGH`/`CRITICAL` Trivy gates.
- **Implementation in NexOps:**
  - Jobs: `backend` (Node 22 + `postgres:16-alpine` service), `frontend` (ESLint + Vitest + `vite build`), `security-fs` (`trivy fs` + `trivy config`), `docker` (`docker compose config -q`, builds `backend` and `frontend` images, `trivy image`), `terraform` (`fmt -check` + `validate` for `dev` & `localstack`), and `helm` (`helm lint` + `helm template`).
  - `.dockerignore` trims root-context backend Docker builds so `.git`, `.env`, `.tfstate`, `.tfvars`, and keys never enter the image build context.
- **Benefits:** Catches regressions, misconfigurations, and CVEs on every PR and push to `main` without pushing container images or holding cloud secrets.
- **Trade-offs & Limitations:** `npm audit --omit=dev --audit-level=high` runs as advisory in `backend`/`frontend` CI jobs to surface upstream transitive advisories without breaking builds on unreviewed major bumps, while `trivy fs`/`trivy image` remain blocking.

---

## 8. Terraform Module Organization & LocalStack-First Validation

- **Context / Problem:** Writing raw provider blocks without validation or pointing Terraform at live AWS accounts risks misconfiguration, secret leakage, and unintended cloud billing (`NAT Gateway`, `EIP`, `EC2`).
- **Chosen Approach:** Split infrastructure into five focused AWS modules (`networking`, `ecr`, `iam`, `compute`, `s3-backup`) and two isolated environments: `terraform/environments/dev` (offline syntax/validation blueprint for core AWS infra) and `terraform/environments/localstack` (`networking`, `iam`, `compute`, `s3-backup` against LocalStack Community `4.4.0`).
- **Implementation in NexOps:**
  - `terraform/modules/networking/` disables NAT Gateway by default (`enable_nat_gateway = false`, saving ~$32.85/mo if ever deployed).
  - `terraform/modules/s3-backup/` defines a hardened backup simulation bucket (`AES256` SSE, versioning, 4-flag public access block, lifecycle cleanup, `force_destroy = false`) wired into `terraform/environments/localstack` with explicit `s3 = var.localstack_endpoint` and `s3_use_path_style = true`.
  - `terraform/environments/localstack/` enforces `enable_localstack == true`, skips unsupported `ecr` (LocalStack Pro feature), and `scripts/terraform-localstack-plan.sh` generates a non-sensitive `plan-summary.json` using local dummy credentials (`test`/`test`), `AWS_EC2_METADATA_DISABLED=true`, `AWS_CONFIG_FILE=/dev/null`, `AWS_SHARED_CREDENTIALS_FILE=/dev/null`, and loopback `NO_PROXY=127.0.0.1,localhost`.
- **Benefits:** Clean IaC structure verified by `terraform fmt`, `terraform validate`, `trivy config`, and local planning at `$0` cloud cost.
- **Trade-offs & Limitations:** LocalStack Community does not support Amazon ECR, KMS key rotation, or full IAM enforcement parity with real AWS; `plan-summary.json` reflects planned—not applied—resources, and actual PostgreSQL backup upload/restore automation to LocalStack S3 awaits Phase 15.5.

---

## 9. Read-Only Terraform Configuration Packaging in Backend Runtime

- **Context / Problem:** When running inside Docker Compose or `kind`, `nexops-backend` previously reported `Terraform: Not Initialized` because the container image only copied `backend/src/` without `terraform/`. Installing the Terraform CLI and running Terraform inside the app container would bloat the image and weaken runtime isolation.
- **Chosen Approach:** Package only non-sensitive `.tf` definitions and an optional sanitized `plan-summary.json` into `/app/terraform` inside `backend/Dockerfile` (`TERRAFORM_DIR=/app/terraform`), mount `./terraform:/app/terraform:ro` in `docker-compose.yml`, keep the `terraform` CLI absent in-container, and enforce strict filesystem/schema validation in `infrastructureService.js`.
- **Implementation in NexOps:**
  - `backend/Dockerfile` uses repo-root context + `.dockerignore` and copies `terraform/modules`, `terraform/environments/dev/*.tf`, and `terraform/environments/localstack/*.tf` + `plan-summary.jso[n]`.
  - `backend/src/services/infrastructureService.js` enforces `SAFE_ENV_NAME_RE`, `path.resolve` containment checks, null-byte rejection, symlink exclusion, dotfile/dotdir skipping (ignoring `.terraform`, `.tfstate`, `.tfvars`, `.env`), and Zod schema sanitization rejecting secret-like keys.
- **Benefits:** Enables honest in-cluster `/infrastructure` visibility (`4/4` modules, `+23` planned resources) with zero Terraform CLI execution, zero state access, and `cliAvailable: false` transparency.
- **Trade-offs & Limitations:** Because the `terraform` CLI binary is omitted from the runtime container, `cliStatus` reports `unavailable`, and host-generated `plan-summary.json` updates require rebuilding/loading `nexops-backend:local` in `kind` (while Compose reads `./terraform:ro` live).

---

## 10. GitHub Actions Workflow URL Validation

- **Context / Problem:** Rendering live GitHub Actions runs (`GET /api/v1/pipelines`) in the React dashboard introduces untrusted external URL links (`run.url`) from remote API responses; trusting arbitrary `href` strings risks `javascript:` URIs or off-repo phishing redirects.
- **Chosen Approach:** Validate every workflow URL client-side with structured `URL` parsing before rendering an anchor element.
- **Implementation in NexOps:**
  - `frontend/src/utils/githubWorkflowUrl.js` exports `getSafeGitHubWorkflowRunUrl(rawUrl, configuredRepo)` enforcing `https:`, exact hostname `github.com`, no embedded `username`/`password`, 5-segment path `/<owner>/<repo>/actions/runs/<digits>`, and case-insensitive match against `gh.repo` when configured.
  - `frontend/src/pages/PipelinesPage.jsx` renders validated links with `target="_blank" rel="noopener noreferrer"` and renders plain text (no link) if validation fails.
- **Benefits:** Prevents unsafe schemes (`javascript:`, `http:`), credentialed URLs, arbitrary hosts, and off-repository GitHub paths, verified by unit tests in `frontend/tests/app.test.jsx`.
- **Trade-offs & Limitations:** Assumes standard `github.com` Actions run URLs; GitHub Enterprise Server custom domains would require extending the allowlist explicitly.

---

## 11. Docker Socket Isolation (`Docker Engine: Unavailable` in Containers)

- **Context / Problem:** Mounting `/var/run/docker.sock` into the backend container would let Docker Compose and Kubernetes users see containers on `/docker`, but Docker socket access grants effective root-equivalent control over the host daemon.
- **Chosen Approach:** Never mount `/var/run/docker.sock` inside `docker-compose.yml`, `helm/nexops/`, or `k8s/base/`. Keep `backend/src/services/dockerService.js` strictly as a host-dev integration (`npm run dev:backend`) and surface `Unavailable` cleanly inside containers.
- **Implementation in NexOps:** `dockerService.js` checks `DOCKER_ENABLED` and `fs.existsSync(socketPath)` read-only, returning `{ status: "unavailable", connected: false, reason: "Docker socket not found at /var/run/docker.sock." }` when unmounted.
- **Benefits:** Eliminates host container-escape privileges from containerized workloads and preserves `PodSecurity: restricted` compliance (`runAsNonRoot`, `readOnlyRootFilesystem`, `capabilities.drop: ["ALL"]`).
- **Trade-offs & Limitations:** The `/docker` dashboard page intentionally shows `Unavailable` when NexOps runs inside Compose or `kind`.

---

## 12. Disabling Real AWS Provisioning by Default

- **Context / Problem:** An unauthenticated local portfolio application should never carry active IAM keys, trigger unexpected cloud charges, or invoke `terraform apply`/`destroy` automatically.
- **Chosen Approach:** Disable AWS STS probing (`AWS_STS_ENABLED=false`) and real AWS provisioning by default (`aws.provisioningAllowed: false`), using LocalStack Community and offline `terraform validate` only.
- **Implementation in NexOps:**
  - `backend/src/config/env.js` defaults `AWS_STS_ENABLED=false` and `AWS_REGION=""`.
  - `backend/src/services/infrastructureService.js` returns `{ status: "not_configured", provisioningAllowed: false }` when `AWS_STS_ENABLED` is disabled and exposes no API endpoint that runs Terraform commands.
- **Benefits:** Zero cloud spend, zero long-lived AWS credentials in `.env` or cluster Secrets, and safe local/CI execution.
- **Trade-offs & Limitations:** Live AWS account telemetry and real AWS resource provisioning are intentionally inactive unless an operator deliberately provides explicit credentials, enables `AWS_STS_ENABLED`, and runs Terraform manually outside the app.
