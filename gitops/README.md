# NexOps GitOps Repository Structure (`gitops/`)

This directory defines the declarative **Argo CD** GitOps configuration for NexOps on the `nexops-local` `kind` cluster.

## Directory Layout

- `projects/nexops-demo-project.yaml` — Scoped `AppProject` (`nexops-demo`) permitting deployments **only** to namespace `nexops-gitops-demo` from `https://github.com/Rev0nix/nexops`, and whitelisting only `Namespace`, `Deployment`, and `Service`.
- `applications/nexops-demo.yaml` — Argo CD `Application` (`nexops-demo`) tracking `main` branch path `gitops/demo-app` with `automated.prune: true` and `automated.selfHeal: true`.
- `demo-app/` — Non-root, `restricted` Pod Security Standard workload (`nexops-demo-web`) deployed into `nexops-gitops-demo` solely to verify GitOps sync, pruning, self-healing, and rollback.
- `projects/monitoring-project.yaml` — Dedicated `AppProject` (`monitoring`) scoped to `https://prometheus-community.github.io/helm-charts` and `https://github.com/Rev0nix/nexops`, targeting namespace `monitoring` (plus headless CoreDNS Service in `kube-system` and monitoring CRDs/RBAC).
- `applications/monitoring.yaml` — Multi-source Argo CD `Application` (`nexops-monitoring`) pinning `kube-prometheus-stack` `94.5.0` with `monitoring/helm-values.yaml`, `monitoring/manifests/`, and `monitoring/grafana/dashboards/`, using `ServerSideApply=true`, `prune: true`, and `selfHeal: true`.

## Ownership Separation (Helm vs Argo CD)

The primary NexOps stack (`nexops-postgres`, `nexops-backend`, `nexops-frontend`, and `nexops-postgres-pvc`) in namespace `nexops` continues to be managed exclusively by **Helm** (`helm/nexops/`). Argo CD manages **only** `nexops-gitops-demo` (`nexops-demo`) and `monitoring` (`nexops-monitoring`), never competing with Helm over `nexops` workloads or `nexops-postgres-pvc`. See [docs/argocd-gitops.md](../docs/argocd-gitops.md) and [docs/observability.md](../docs/observability.md) for details.
