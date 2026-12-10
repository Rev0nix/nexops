# NexOps Portfolio Screenshots Checklist

This directory stores portfolio screenshots captured from live **NexOps** environments. All images are captured directly from running views without fabricated mockups or placeholder graphics.

## Screenshot Inventory

| # | Filename | Status | Source URL / Environment | What It Demonstrates |
| --- | --- | --- | --- | --- |
| 1 | `01-overview-dashboard.png` | **Captured** (`v0.6.0`) | `http://127.0.0.1:30080/` (`kind`) | Platform Overview, PostgreSQL status, runtime telemetry, `Terraform: Configured`, and 8-card Integration Connection Matrix |
| 2 | `02-pipelines-github-actions.png` | **Captured** (`v0.6.0`) | `http://127.0.0.1:30080/pipelines` (`kind`) | Live `Rev0nix/nexops` GitHub Actions workflow runs table separated from PostgreSQL pipeline records |
| 3 | `03-kubernetes-cluster.png` | **Captured** (`v0.6.0`) | `http://127.0.0.1:30080/kubernetes` (`kind`) | Live `K8s v1.37.0` nodes, namespaces, deployments, `nexops-migrate-r7`, and `ClusterIP`/`NodePort` services |
| 4 | `04-argocd-gitops.png` | **Captured** (`v0.6.0`) | `http://127.0.0.1:30080/argocd` (`kind`) | Argo CD `v3.6.4` live sync (`nexops-demo` & `nexops-monitoring`), managed resources, and history |
| 5 | `05-monitoring-metrics.png` | **Captured** (`v0.6.0`) | `http://127.0.0.1:30080/monitoring` (`kind`) | Prometheus `v3.16.0` cluster CPU/memory, HTTP rate/latency charts, and `15/15` healthy scrape targets |
| 6 | `06-grafana-dashboard.png` | **Captured** (`v13.3.2`) | `http://127.0.0.1:3001` (`port-forward`) | Provisioned Grafana `NexOps — Backend API Monitoring` dashboard with live request rate, P50/P95/P99 latency, and Node.js runtime panels |
| 7 | `07-infrastructure-terraform-localstack.png` | **Captured** (`v0.6.0`) | `http://127.0.0.1:30080/infrastructure` (`kind`) | Packaged `4/4` Terraform modules (`22 .tf files`), sanitized `+23` LocalStack plan summary (`ecr` skipped), `LocalStack: Unconfigured`, and `AWS: Not Provisioned` guardrails |

---

## Re-Capture Instructions (Grafana & Host LocalStack Probe)

### 6. `06-grafana-dashboard.png`
1. Forward Grafana locally:
   ```bash
   kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3001:80
   ```
2. Retrieve the generated runtime admin password:
   ```bash
   kubectl -n monitoring get secret nexops-grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d && echo
   ```
3. Open `http://127.0.0.1:3001`, log in as `admin`, open **Dashboards → NexOps → NexOps — Backend API Monitoring** (or **Kubernetes Cluster Overview**), and save a `1440×900` screenshot as `docs/images/06-grafana-dashboard.png`.

### 7. Optional Host LocalStack Live-Probe View (`07-infrastructure-terraform-localstack.png`)
To capture the same `/infrastructure` route with LocalStack actively probed on the host instead of in-cluster packaged mode:
1. Ensure PostgreSQL, LocalStack, and host dev servers are running:
   ```bash
   npm run db:up
   ./scripts/localstack-start.sh
   ./scripts/terraform-localstack-plan.sh
   LOCALSTACK_URL=http://127.0.0.1:4566 npm run dev:backend
   npm run dev:frontend
   ```
2. Open `http://localhost:5173/infrastructure` in a browser (`1440×900`).
3. Stop LocalStack afterward with `./scripts/localstack-stop.sh`.
