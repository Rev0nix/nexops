# NexOps Five-Minute Live Demonstration Guide

This walkthrough demonstrates the running **NexOps** local Kubernetes stack (`nexops-local` `kind` cluster) end-to-end in five minutes without mutating PostgreSQL data or cluster state.

> **Proxy note:** If your shell sets `http_proxy` / `https_proxy`, export `NO_PROXY=127.0.0.1,localhost` or pass `--noproxy '*'` to `curl` for local loopback requests.

---

## Pre-Demo Check (Optional Quick Verification)

```bash
export NO_PROXY=127.0.0.1,localhost
kubectl config current-context   # Expected: kind-nexops-local
```

---

## Minute 0:00 – 1:00 — Kubernetes Status, NetworkPolicy & Backend `ClusterIP` Hardening

Show that the cluster workloads, PostgreSQL PVC, and restrictive network rules are healthy, with the backend isolated behind `ClusterIP`:

```bash
./scripts/k8s-status.sh
kubectl -n nexops get networkpolicy,pvc
```

Verify health, readiness, and internal-only `/metrics` through the frontend Nginx NodePort (`http://127.0.0.1:30080`):

```bash
curl -sS --noproxy '*' http://127.0.0.1:30080/health
curl -sS --noproxy '*' http://127.0.0.1:30080/ready
curl -sS --noproxy '*' -w '\nHTTP_CODE:%{http_code}\n' http://127.0.0.1:30080/metrics
```

**Expected output highlights:**
- `nexops-backend` Service is `ClusterIP` (`:4000`) — never exposed on a public NodePort.
- `nexops-postgres-pvc` is `Bound` (`1Gi RWO`).
- `/health` returns `200 OK`, `/ready` returns `200 OK` (`appliedCount: 6, pendingCount: 0`), and `/metrics` returns `HTTP 403 METRICS_INTERNAL_ONLY`.
- *(Optional direct backend debugging)*: `kubectl -n nexops port-forward svc/nexops-backend 4000:4000`

---

## Minute 1:00 – 2:00 — Dashboard Overview & Integration Matrix

Open **`http://127.0.0.1:30080/`** in a browser (or query `/api/v1/overview` and `/api/v1/integrations`):

```bash
curl -sS --noproxy '*' http://127.0.0.1:30080/api/v1/integrations
```

**What to point out on `/`:**
- **Zero fake telemetry:** Every card reflects live probes or real PostgreSQL row counts.
- **Connected integrations:** `PostgreSQL` (`Up`, `6` migrations), `Kubernetes` (`Connected`), `Prometheus` (`Connected`), `GitHub Actions` (`Connected` for `Rev0nix/nexops`), and `Argo CD` (`Connected`, `v3.6.4`).
- **Intentional security & runtime boundaries:** `Docker Engine` shows `Unavailable` (no `/var/run/docker.sock` mounted in Kubernetes) and `AWS` shows `Not Configured` (`AWS_STS_ENABLED=false`). `Terraform` inspects packaged read-only `.tf` module/environment definitions inside containers (and `./terraform:ro` in Compose), while `terraform` CLI stays absent from the runtime image, missing `plan-summary.json` reports `not_generated`, LocalStack ECR remains unsupported in Community edition, and runtime visibility never implies Terraform apply or real AWS provisioning.

---

## Minute 2:00 – 3:00 — GitHub Actions, Kubernetes & Terraform Visibility

1. Navigate to **CI/CD Pipeline** (`/pipelines`) or inspect live workflow telemetry:
   ```bash
   curl -sS --noproxy '*' http://127.0.0.1:30080/api/v1/pipelines | head -c 600 && echo
   ```
   Point out live `Rev0nix/nexops` workflow runs rendered from the GitHub Actions REST API (workflow name, branch, commit SHA, status, conclusion, and validated `github.com` links), clearly separated from persisted PostgreSQL `pipeline_runs`, alongside [.github/workflows/ci.yml](../.github/workflows/ci.yml) (`backend`, `frontend`, `security-fs` Trivy scans, `docker` image Trivy scans, `terraform`, `helm`).
2. Navigate to **Kubernetes** (`/kubernetes`) or inspect `/api/v1/kubernetes`:
   - Highlight `K8s v1.37.0`, `ns: nexops` (`PodSecurity: restricted`), `nexops-backend`, `nexops-frontend`, `nexops-postgres`, and completed migration job `nexops-migrate-r7`.
3. Navigate to **Infrastructure** (`/infrastructure`) to show `4/4` packaged Terraform modules (`22 .tf files`), the sanitized `+23` LocalStack plan summary (`ecr` skipped), `LocalStack: Unconfigured` in-cluster, and `AWS: Not Provisioned` guardrails.

---

## Minute 3:00 – 4:00 — Argo CD GitOps & Prometheus / Grafana Observability

Check Argo CD and monitoring workloads in the terminal:

```bash
kubectl -n argocd get applications
kubectl -n monitoring get pods
```

1. Navigate to **Argo CD** (`/argocd`):
   - Show `nexops-demo` (`Synced`, `Healthy`, `prune: on`, `self-heal: on`, targeting `nexops-gitops-demo`) and `nexops-monitoring` (`Synced`, `Healthy`, targeting `monitoring`), with clear separation from Helm-owned `nexops`.
2. Navigate to **Monitoring** (`/monitoring`):
   - Show live cluster CPU/memory utilization, pod/deployment health, healthy Prometheus scrape targets (including `nexops-backend-metrics:9091`), HTTP request rate, P50/P95/P99 latency, and active `PrometheusRule` alerts.
3. *(Optional)* Open **Grafana** over loopback `port-forward`:
   ```bash
   kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3001:80
   # Retrieve runtime admin password:
   kubectl -n monitoring get secret nexops-grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d && echo
   ```
   Browse `http://127.0.0.1:3001` to show the 5 provisioned NexOps dashboards.

---

## Minute 4:00 – 5:00 — Terraform Validation & LocalStack Plan Summary

Demonstrate offline AWS validation and LocalStack Community planning (without running `apply` or touching cloud accounts):

```bash
terraform fmt -check -recursive terraform/
terraform -chdir=terraform/environments/dev validate
terraform -chdir=terraform/environments/localstack validate
cat terraform/environments/localstack/plan-summary.json | head -n 30
```

**Closing points:**
- `dev` validates all 4 modules (`networking`, `ecr`, `iam`, `compute`) offline with NAT Gateway disabled by default (`enable_nat_gateway = false`).
- `localstack` generates a sanitized `23`-resource `plan-summary.json` against LocalStack Community (`4.4.0`), cleanly recording `skippedModules: ["ecr"]` and stripping secrets/state.
