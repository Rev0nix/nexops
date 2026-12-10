# NexOps Portfolio Screenshots Checklist

This directory stores portfolio screenshots captured from live **NexOps** environments. All images are captured directly from running views without fabricated mockups or placeholder graphics.

## Screenshot Inventory

| # | Filename | Status | Source URL / Environment | What It Demonstrates |
| --- | --- | --- | --- | --- |
| 1 | `01-overview-dashboard.png` | **Captured** | `http://127.0.0.1:30080/` (`kind`) | Platform Overview, PostgreSQL status, runtime telemetry, and 8-card Integration Connection Matrix |
| 2 | `02-pipelines-github-actions.png` | **Captured** | `http://127.0.0.1:30080/pipelines` (`kind`) | CI/CD Pipelines view showing live `Rev0nix/nexops` GitHub Actions connection and PostgreSQL state |
| 3 | `03-kubernetes-cluster.png` | **Captured** | `http://127.0.0.1:30080/kubernetes` (`kind`) | Live `K8s v1.37.0` nodes, namespaces, deployments, pods, and `ClusterIP`/`NodePort` services |
| 4 | `04-argocd-gitops.png` | **Captured** | `http://127.0.0.1:30080/argocd` (`kind`) | Argo CD `v3.6.4` live sync (`nexops-demo` & `nexops-monitoring`), managed resources, and history |
| 5 | `05-monitoring-metrics.png` | **Captured** | `http://127.0.0.1:30080/monitoring` (`kind`) | Prometheus `v3.16.0` cluster CPU/memory, HTTP rate/latency charts, and `15/15` healthy scrape targets |
| 6 | `06-grafana-dashboard.png` | **Pending Manual Capture** | `http://127.0.0.1:3001` (`port-forward`) | Provisioned Grafana `v13.3.2` dashboard (`NexOps Backend API` or `Kubernetes Cluster Overview`) |
| 7 | `07-infrastructure-terraform-localstack.png` | **Pending Manual Capture** | `http://localhost:5173/infrastructure` (Host dev + LocalStack) | Terraform `v1.17.3` 4 modules, LocalStack `4.4.0` status, `+23` plan summary, and AWS guardrails |

---

## Manual Capture Instructions for Pending Screenshots

### 6. `06-grafana-dashboard.png`
1. Forward Grafana locally:
   ```bash
   kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3001:80
   ```
2. Retrieve the generated runtime admin password:
   ```bash
   kubectl -n monitoring get secret nexops-grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d && echo
   ```
3. Open `http://127.0.0.1:3001`, log in as `admin`, open **Dashboards → NexOps → NexOps Backend API** (or **Kubernetes Cluster Overview**), and save a `1440×900` screenshot as `docs/images/06-grafana-dashboard.png`.

### 7. `07-infrastructure-terraform-localstack.png`
1. Ensure PostgreSQL, LocalStack, and host dev servers are running:
   ```bash
   npm run db:up
   ./scripts/localstack-start.sh
   ./scripts/terraform-localstack-plan.sh
   LOCALSTACK_URL=http://127.0.0.1:4566 npm run dev:backend
   npm run dev:frontend
   ```
2. Open `http://localhost:5173/infrastructure` in a browser (`1440×900`) and save the screenshot as `docs/images/07-infrastructure-terraform-localstack.png`.
3. Stop LocalStack afterward with `./scripts/localstack-stop.sh`.
