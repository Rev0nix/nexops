# Security Policy & Posture (`NexOps`)

## Supported Deployment Scope

NexOps is built and validated for **local developer workstations and isolated local `kind` Kubernetes clusters** (`nexops-local`). It is **not** intended or hardened for direct, unauthenticated exposure on the public internet.

| Component / Mode | Scope Status | Notes |
| --- | --- | --- |
| Local `kind` cluster (`helm/nexops/`, `k8s/base/`) | **Supported (Local)** | Runs under `PodSecurity: restricted` (`nexops`), internal `ClusterIP` backend, enforced `NetworkPolicy`. |
| Local Docker Compose (`docker-compose.yml`) | **Supported (Local)** | Non-root, read-only rootfs containers; keep host firewall / loopback isolation in place. |
| Public Internet / Multi-Tenant Cloud Production | **Unsupported Without Auth & TLS** | Requires adding API/UI authentication, Ingress TLS, external Secret Manager, and CA-verified Argo CD TLS. |

---

## Local-Only Deployment Warning

> **Important:** NexOps does **not** implement user authentication or role-based access control (RBAC) in the web dashboard or REST API. Anyone who can reach the frontend NodePort (`127.0.0.1:30080`) or Docker Compose frontend (`:3000`) can query operational metadata and invoke write endpoints (`POST /api/v1/services`, `/deployments`, `/pipelines`, `/infrastructure`).
>
> Always run NexOps on trusted loopback/local networks, and never expose its ports publicly without placing an authenticating reverse proxy (e.g., OIDC/OAuth2 proxy + TLS) in front of it.

---

## Security Controls Implemented

### Container & Kubernetes Hardening
- **Non-root execution:** PostgreSQL (`UID 70`), Backend/Migrate (`UID 1000`), and Nginx Frontend (`UID 101`) all run as non-root users (`runAsNonRoot: true`).
- **Immutable root filesystems & dropped capabilities:** `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `no-new-privileges:true`, and `seccompProfile: RuntimeDefault` across workloads.
- **Kubernetes Pod Security Standards:** Namespace `nexops` and `nexops-gitops-demo` enforce `pod-security.kubernetes.io/enforce: restricted`.
- **NetworkPolicy enforcement (`kindnetd` `nftables`):**
  - `nexops-backend` is `ClusterIP`-only (`:4000`) and allows ingress **only** from `nexops-frontend` pods on port `4000` and namespace `monitoring` on port `9091`.
  - `nexops-postgres` (`ClusterIP :5432`) allows ingress **only** from `nexops-backend` and `nexops-migrate` pods.
  - Monitoring services (`Prometheus`, `Grafana`, `Alertmanager`) and `Argo CD` remain `ClusterIP`-only (accessed via `kubectl port-forward` to `127.0.0.1`).
- **Metrics isolation:** `METRICS_INTERNAL_ONLY=true` returns `HTTP 403 METRICS_INTERNAL_ONLY` on `/metrics` over the API and Nginx frontend, serving Prometheus scrapes exclusively on internal port `9091` (`nexops-backend-metrics`).
- **Least-privilege RBAC & ServiceAccounts:** `nexops-backend` ServiceAccount grants read-only `get`/`list` access on `pods`, `services`, `deployments`, `nodes`, and `namespaces`; `postgres`, `migrate`, and `frontend` set `automountServiceAccountToken: false`.

### Application & API Hardening
- **HTTP security headers & CSP:** Express uses `helmet()`; Nginx sets `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy` (`connect-src 'self'`).
- **Input validation & SQL injection protection:** All API payloads and query parameters are validated with **Zod** (`backend/src/middleware/validate.js`), and PostgreSQL queries use parameterized `$1, $2, ...` bindings via `pg`.
- **Rate limiting & body size cap:** Express enforces `express-rate-limit` (`300` req/min default) and `256kb` JSON body limit.
- **Allowlisted read-only integrations:** Prometheus queries use strictly allowlisted PromQL expressions; Argo CD uses a dedicated read-only account (`role:nexops-readonly`); Docker socket is omitted in Compose and Kubernetes; Terraform integration never executes `apply`/`destroy`/`import` and rejects `plan-summary.json` files containing secret-like keys.

### Supply Chain & CI/CD Controls
- **SHA-pinned GitHub Actions:** All third-party workflow actions in `.github/workflows/ci.yml` are pinned to immutable commit SHAs with top-level `permissions: contents: read`.
- **Automated Trivy & dependency gates:** CI blocks on `HIGH` and `CRITICAL` findings across `trivy fs` (`vuln,misconfig,secret`), `trivy config` (Dockerfiles, Helm, K8s, Terraform), and `trivy image` (`cloudops-backend`, `cloudops-frontend`), alongside `npm audit --omit=dev`.

---

## No Credentials or Secrets in Repository

- **No committed secrets:** `.gitignore` excludes `.env`, `.env.local`, `*.pem`, `*.key`, `*.crt`, `*.kubeconfig`, `*.tfstate`, `*.tfvars`, and `tfplan`. Only `.env.example`, `k8s/base/secret.example.yaml`, and `*.tfvars.example` templates are tracked.
- **Runtime secret generation:**
  - `scripts/k8s-deploy.sh` generates or reuses Kubernetes Secret `nexops-db-secret` at deploy time without writing credentials to Git.
  - `scripts/monitoring-install.sh` generates `nexops-grafana-admin` dynamically in cluster state.
  - `scripts/argocd-install.sh` provisions `nexops-argocd-secret` dynamically for the read-only `nexops` account.
  - `scripts/terraform-localstack-plan.sh` exports dummy `test`/`test` credentials in-process solely for LocalStack Community planning.

---

## Known Security Limitations

1. **No user authentication or API authorization:** Intended for trusted local loopback access only.
2. **Docker Compose frontend bind address:** `docker-compose.yml` binds `${FRONTEND_BIND_ADDRESS:-127.0.0.1}:${FRONTEND_PORT:-3000}:8080` (`127.0.0.1:3000` localhost default). Explicitly setting `FRONTEND_BIND_ADDRESS=0.0.0.0` exposes the unauthenticated frontend dashboard and proxied write API on all host network interfaces and should only be used intentionally on trusted networks with suitable protections (such as a host firewall or authenticating reverse proxy).
3. **Cluster-internal Argo CD TLS (`ARGOCD_INSECURE_TLS=true`):** Enabled in `helm/nexops/values.yaml` for self-signed `kind` Argo CD certificates; mount a cluster CA bundle before production use.
4. **Nginx proxy & static asset headers:** Because Nginx `add_header` inside a `location` block resets server-level header inheritance, `/assets/` explicitly sets `Content-Security-Policy`, `Permissions-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy` alongside `Cache-Control`, while proxy locations hide duplicate upstream security headers.
5. **Monitoring namespace `PodSecurity: privileged`:** Required in `monitoring` for `prometheus-node-exporter` (`hostNetwork`/`hostPID`); isolated from `nexops` and `nexops-gitops-demo`.
6. **Alertmanager `local-null` receiver:** No authenticated external alerting webhook/SMTP integration is configured.

---

## Vulnerability Reporting

If you discover a security issue in NexOps:

- **Sensitive vulnerabilities:** Please report privately through GitHub Security Advisories for this repository:
  `https://github.com/Rev0nix/nexops/security/advisories/new`
  *(Do not disclose unpatched security vulnerabilities or secret material in public issues or pull requests.)*
- **Non-sensitive security hardening suggestions or documentation gaps:** Open an issue in the repository issue tracker (`https://github.com/Rev0nix/nexops/issues`) with reproduction steps and affected file paths.
