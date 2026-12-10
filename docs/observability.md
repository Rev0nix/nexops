# NexOps Monitoring & Observability Architecture (Phase 8)

NexOps deploys a complete, local-first Kubernetes observability stack in namespace **`monitoring`** using the pinned **`prometheus-community/kube-prometheus-stack` `94.5.0`** Helm chart, managed declaratively via **Argo CD GitOps** (`nexops-monitoring`), and integrated read-only into the NexOps backend and React dashboard.

---

## Architecture

```mermaid
flowchart TB
  subgraph K8S["kind Cluster: nexops-local"]
    subgraph NS_MON["Namespace: monitoring (AppProject: monitoring)"]
      PROM["Prometheus v3.16.0<br/>ClusterIP :9090 · 48h retention · 2Gi PVC"]
      GRAF["Grafana v13.3.2<br/>ClusterIP :80 -> 3000 · 512Mi PVC<br/>5 Provisioned Dashboards"]
      AM["Alertmanager v0.35.1<br/>ClusterIP :9093 · local-null receiver"]
      OP["Prometheus Operator v0.95.2"]
      KSM["kube-state-metrics v2.20.0"]
      NE["node-exporter v1.13.1<br/>DaemonSet (hostNetwork/hostPID)"]
      SM["ServiceMonitor: nexops-backend"]
      PR["PrometheusRule: nexops-observability-rules"]
    end

    subgraph NS_NEX["Namespace: nexops (Helm Release: nexops)"]
      BE_SVC["Service: nexops-backend (ClusterIP :4000)<br/>Internal only · /metrics blocked (403 METRICS_INTERNAL_ONLY)"]
      BE_MET["Service: nexops-backend-metrics (ClusterIP :9091)"]
      BE["Deployment: nexops-backend<br/>Port 4000 (API) · Port 9091 (/metrics)"]
      FE["Deployment: nexops-frontend (Nginx :8080)<br/>/metrics blocked (403)"]
    end
  end

  PROM -->|"Scrape /metrics :9091"| BE_MET
  PROM -->|"Scrape cluster & node targets"| KSM
  PROM -->|"Scrape host metrics"| NE
  GRAF -->|"PromQL datasource"| PROM
  PROM -->|"Evaluated alerts"| AM
  BE -->|"Read-only Prometheus HTTP API<br/>/api/v1/monitoring/*"| PROM
  FE -->|"/api/v1/monitoring/*"| BE_SVC
  OP_USER["Local Operator<br/>kubectl port-forward (127.0.0.1 only)"] --> GRAF
  OP_USER --> PROM
```

---

## Components & Pinned Versions

| Component | Version / Chart | Namespace | Service Type | Purpose |
| --- | --- | --- | --- | --- |
| `kube-prometheus-stack` | Chart `94.5.0` | `monitoring` | — | Umbrella stack managed by Argo CD |
| Prometheus | `v3.16.0-distroless` | `monitoring` | `ClusterIP :9090` | TSDB metrics scraping (`48h` / `1500MB` retention, `2Gi` PVC) |
| Grafana | `v13.3.2-distroless` | `monitoring` | `ClusterIP :80` | Visualization & 5 provisioned dashboards (`512Mi` PVC) |
| Alertmanager | `v0.35.1` | `monitoring` | `ClusterIP :9093` | Alert routing (`local-null` receiver only) |
| Prometheus Operator | `v0.95.2` | `monitoring` | `ClusterIP :443` | Reconciles `Prometheus`, `Alertmanager`, `ServiceMonitor`, `PrometheusRule` |
| `kube-state-metrics` | `v2.20.0` | `monitoring` | `ClusterIP :8080` | Kubernetes pod, deployment, service, and node object metrics |
| `node-exporter` | `v1.13.1-distroless` | `monitoring` | `ClusterIP :9100` | Linux CPU, memory, disk, load, and network metrics |

---

## Installation & GitOps Ownership

### Ownership Model
- **`nexops` namespace:** Exclusively owned by **Helm** (`helm/nexops/`). Argo CD never writes to `nexops`, preventing dual-controller conflicts or risk to `nexops-postgres-pvc`.
- **`monitoring` namespace:** Exclusively owned by **Argo CD** (`gitops/projects/monitoring-project.yaml` + `gitops/applications/monitoring.yaml`).
- **`nexops-monitoring` Multi-Source Application:**
  1. `https://prometheus-community.github.io/helm-charts` (`kube-prometheus-stack` `94.5.0`) using `$values/monitoring/helm-values.yaml`.
  2. `https://github.com/Rev0nix/nexops` (`ref: values`) providing `monitoring/helm-values.yaml`.
  3. `https://github.com/Rev0nix/nexops` (`path: monitoring/manifests`) providing `ServiceMonitor`, `PrometheusRule`, and `NetworkPolicy` manifests.
  4. `https://github.com/Rev0nix/nexops` (`path: monitoring/grafana/dashboards`) using Kustomize `configMapGenerator` to provision dashboard `ConfigMap`s with label `grafana_dashboard: "1"`.

### Install Procedure

```bash
# 1. Build/load updated NexOps images and upgrade Helm release (preserves nexops-postgres-pvc)
./scripts/kind-load-images.sh
./scripts/k8s-deploy.sh

# 2. Create monitoring namespace + runtime Grafana admin Secret, preload pinned images, and apply Argo CD Application
./scripts/monitoring-install.sh
```

> **Pre-merge branch testing:** Before merging a feature branch into `main`, run `MONITORING_TARGET_REVISION=<branch> ./scripts/monitoring-install.sh` (or `MONITORING_AUTO_SYNC=false` first to validate manual sync before enabling automated sync). After merging to `main`, re-apply `kubectl apply -f gitops/applications/monitoring.yaml` so `nexops-monitoring` tracks `main`.

### Local-Only Access (Port-Forward)

Prometheus, Grafana, and Alertmanager are `ClusterIP` services and are **never** exposed via `NodePort` or `LoadBalancer`.

```bash
# Grafana UI -> http://127.0.0.1:3001 (user: admin)
kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3001:80

# Retrieve generated Grafana admin password from Kubernetes Secret
kubectl -n monitoring get secret nexops-grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d && echo

# Prometheus UI -> http://127.0.0.1:9090
kubectl -n monitoring port-forward svc/kube-prometheus-stack-prometheus 9090:9090

# Alertmanager UI -> http://127.0.0.1:9093
kubectl -n monitoring port-forward svc/kube-prometheus-stack-alertmanager 9093:9093
```

---

## Backend Metrics & Read-Only Monitoring API

### Internal-Only `/metrics` Exposure
- `backend/src/services/metricsService.js` instruments HTTP request count (`cloudops_http_requests_total`), errors (`cloudops_http_errors_total`), duration histogram (`cloudops_http_request_duration_seconds`), active requests (`cloudops_http_active_requests`), and Node.js runtime metrics (`cloudops_process_*`).
- Unmatched routes map to `route="unmatched"` in `metricsMiddleware.js` to prevent high-cardinality label explosion.
- In Kubernetes (`helm/nexops/`), `METRICS_INTERNAL_ONLY=true` blocks `GET /metrics` (`403 METRICS_INTERNAL_ONLY`) on the backend API listener (`:4000`) and Nginx frontend NodePort (`30080`), while a dedicated internal HTTP listener (`METRICS_PORT=9091`) serves `GET /metrics` only over the `ClusterIP` service `nexops-backend-metrics:9091`.
- `NetworkPolicy` restricts ingress to port `9091` exclusively from namespace `monitoring`.

### Backend API Endpoints (Read-Only Prometheus Proxy)
All routes below query `PROMETHEUS_URL` (`http://kube-prometheus-stack-prometheus.monitoring.svc.cluster.local:9090`) with `PROMETHEUS_TIMEOUT_MS=4000`, Zod query validation, and allowlisted PromQL expressions (no arbitrary PromQL injection or admin endpoints):

| Endpoint | Query Params | Description |
| --- | --- | --- |
| `GET /api/v1/monitoring` | — | Runtime `prom-client` snapshot + Prometheus connection status |
| `GET /api/v1/monitoring/status` | — | Prometheus version, active targets summary, alerts summary |
| `GET /api/v1/monitoring/targets` | `state=active\|dropped\|all` | Active/dropped Prometheus scrape targets and health |
| `GET /api/v1/monitoring/cluster` | — | Cluster CPU/memory utilization, node health, pod phases/restarts, deployment replicas, active alerts |
| `GET /api/v1/monitoring/metrics` | `window=15m\|30m\|1h\|3h\|6h` | Backend HTTP request rate, error rate, latency P50/P95/P99, route breakdown, time-series points |
| `GET /api/v1/monitoring/alerts` | — | Active/pending alerts and loaded `PrometheusRule` groups |

---

## Provisioned Grafana Dashboards

Stored in [monitoring/grafana/dashboards/](../monitoring/grafana/dashboards/) and provisioned automatically into Grafana folder **NexOps**:

1. **NexOps — Kubernetes Cluster Overview** (`k8s-cluster-overview.json`): Cluster CPU %, memory %, ready pods, unavailable replicas, pod phase distribution, and container restart spikes.
2. **NexOps — Kubernetes Nodes** (`k8s-nodes.json`): Node readiness, 1m load average, CPU by mode, memory breakdown, root filesystem %, and network Rx/Tx bytes/sec.
3. **NexOps — Kubernetes Pods and Deployments** (`k8s-pods-deployments.json`): Deployment available vs desired replicas, ready pods by namespace, top pod CPU/memory working set, and restarts.
4. **NexOps — Backend API Monitoring** (`nexops-backend-api.json`): HTTP request rate, error rate %, P50/P95/P99 latency, in-flight requests, route breakdown, Node.js RSS/heap memory, CPU, and event loop lag P99.
5. **NexOps — Prometheus Health** (`prometheus-health.json`): Targets Up/Down, per-job scrape duration, TSDB active head series, samples appended/sec, and non-Watchdog firing alerts.

### Key PromQL Queries Used

- **Cluster CPU %:** `100 - (avg(rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)`
- **Cluster Memory %:** `(1 - (sum(node_memory_MemAvailable_bytes) / sum(node_memory_MemTotal_bytes))) * 100`
- **Backend Request Rate:** `sum(rate(cloudops_http_requests_total[5m]))`
- **Backend P95 Latency (ms):** `histogram_quantile(0.95, sum by (le) (rate(cloudops_http_request_duration_seconds_bucket[5m]))) * 1000`
- **Backend 5xx Ratio (%):** `(sum(rate(cloudops_http_requests_total{status_code=~"5.."}[5m])) / clamp_min(sum(rate(cloudops_http_requests_total[5m])), 0.001)) * 100`

---

## Alert Rules

Defined in [monitoring/manifests/prometheusrule-nexops.yaml](../monitoring/manifests/prometheusrule-nexops.yaml) (plus curated `kube-prometheus-stack` default rules):

| Alert | Severity | Condition | `for` |
| --- | --- | --- | --- |
| `NexOpsKubernetesPodUnavailable` | `warning` | `kube_pod_status_ready{namespace=~"nexops\|monitoring\|nexops-gitops-demo",condition="true"} == 0` (excluding `phase="Succeeded"` Jobs) | `2m` |
| `NexOpsDeploymentReplicasUnavailable` | `warning` | `kube_deployment_status_replicas_unavailable{namespace=~"nexops\|monitoring\|nexops-gitops-demo"} > 0` | `2m` |
| `NexOpsContainerRestartSpike` | `warning` | `increase(kube_pod_container_status_restarts_total{...}[15m]) >= 3` | `1m` |
| `NexOpsHighNodeCpuUtilization` | `warning` | Node CPU utilization > `85%` | `5m` |
| `NexOpsHighNodeMemoryUtilization` | `warning` | Node memory utilization > `85%` | `5m` |
| `NexOpsBackendUnavailable` | `critical` | `up{job="nexops-backend-metrics"} == 0` or `absent(...)` | `1m` |
| `NexOpsBackendHigh5xxErrorRate` | `critical` | 5xx ratio > `5%` with traffic > `0.05 req/s` | `2m` |

Alertmanager uses a `local-null` receiver only—no external email, SMS, Slack, or paid notification channels are configured.

---

## Security Controls & Local `kind` Notes

- **Secret Management:** Grafana admin credentials are generated at runtime in Kubernetes Secret `nexops-grafana-admin` by `scripts/monitoring-install.sh`; no passwords or tokens are committed to Git.
- **No Admin API Exposure:** `prometheus.prometheusSpec.enableAdminAPI` is `false`, and the backend only calls read-only query/metadata endpoints.
- **Pod Security Standards:** Namespace `nexops` stays `restricted`. Namespace `monitoring` uses `privileged` enforcement solely because `prometheus-node-exporter` requires `hostNetwork`, `hostPID`, and host `/proc`/`/sys`/`/` read-only mounts.
- **kind Control-Plane Limitation:** Standard `kind` clusters bind `kube-controller-manager`, `kube-scheduler`, `etcd`, and `kube-proxy` metrics endpoints to `127.0.0.1` inside the control-plane node. Rather than recreating `nexops-local` or leaving permanently broken targets and false `TargetDown` alerts, those four scrape targets are disabled in `monitoring/helm-values.yaml`, while `kube-apiserver`, `kubelet`/`cAdvisor`, `coredns`, `kube-state-metrics`, `node-exporter`, `prometheus`, `alertmanager`, `grafana`, `prometheus-operator`, and `nexops-backend-metrics` are actively scraped.

---

## Troubleshooting & Safe Cleanup

- **ImagePullBackOff on `kind` nodes behind host proxies:** Re-run `./scripts/monitoring-install.sh` (with `PRELOAD_KIND_IMAGES=true`, default) to import pinned images into `nexops-local-control-plane` via `ctr`.
- **Safe Monitoring Teardown (preserves `nexops` and `nexops-postgres-pvc`):**
  ```bash
  # Remove Argo CD monitoring Application & AppProject (keeps monitoring PVCs by default)
  ./scripts/monitoring-cleanup.sh

  # Also delete monitoring PVCs and namespace (never touches nexops namespace)
  ./scripts/monitoring-cleanup.sh --delete-pvc --delete-namespace
  ```
