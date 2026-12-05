# NexOps GitOps Repository Structure (`gitops/`)

This directory defines the declarative **Argo CD** GitOps configuration for NexOps on the `nexops-local` `kind` cluster.

## Directory Layout

- `projects/nexops-demo-project.yaml` — Scoped `AppProject` (`nexops-demo`) permitting deployments **only** to namespace `nexops-gitops-demo` from `https://github.com/Rev0nix/nexops`, and whitelisting only `Namespace`, `Deployment`, and `Service`.
- `applications/nexops-demo.yaml` — Argo CD `Application` (`nexops-demo`) tracking `main` branch path `gitops/demo-app` with `automated.prune: true` and `automated.selfHeal: true`.
- `demo-app/` — Non-root, `restricted` Pod Security Standard workload (`nexops-demo-web`) deployed into `nexops-gitops-demo` solely to verify GitOps sync, pruning, self-healing, and rollback.

## Ownership Separation (Helm vs Argo CD)

The primary NexOps stack (`nexops-postgres`, `nexops-backend`, `nexops-frontend`, and `nexops-postgres-pvc`) in namespace `nexops` continues to be managed exclusively by **Helm** (`helm/nexops/`). Argo CD does **not** manage `nexops` workloads to avoid dual-controller ownership conflicts and accidental pruning of stateful volumes. See [docs/argocd-gitops.md](../docs/argocd-gitops.md) for the documented cutover checklist before ever migrating `nexops` to Argo CD.
