# NexOps Argo CD GitOps Architecture & Runbook (Phase 10)

NexOps integrates **Argo CD `v3.6.4`** on the local `nexops-local` `kind` cluster to demonstrate declarative Git-to-cluster reconciliation, automated synchronization, self-healing, rollback, and live read-only observability inside the NexOps dashboard.

## Architecture

```mermaid
flowchart LR
  GitRepo["GitHub Repo<br/>https://github.com/Rev0nix/nexops<br/>(gitops/demo-app)"] -->|HTTPS Poll / Sync| ArgoRepo["argocd-repo-server<br/>(namespace: argocd)"]
  ArgoCtrl["argocd-application-controller<br/>(namespace: argocd)"] --> ArgoRepo
  ArgoCtrl -->|"prune + selfHeal<br/>AppProject: nexops-demo"| DemoNS["Namespace: nexops-gitops-demo<br/>Deployment/nexops-demo-web + Service"]

  Backend["NexOps Backend<br/>(namespace: nexops)"] -->|"HTTPS + Read-Only Bearer Token<br/>(Secret: nexops-argocd-secret)"| ArgoSrv["Service: argocd-server<br/>ClusterIP :443"]
  Frontend["NexOps UI (/argocd)"] -->|"/api/v1/argocd/*"| Backend

  Operator["Local Operator<br/>kubectl port-forward 8443:443"] -->|"Loopback Only (127.0.0.1)"| ArgoSrv
  Helm["Helm Release: nexops"] -.->|"Exclusive Ownership<br/>(No Argo CD Sync)"| NexopsNS["Namespace: nexops<br/>PostgreSQL PVC + Backend + Frontend"]
```

## Installation (Pinned Version & Preloaded Images)

1. Install Argo CD `v3.6.4` in namespace `argocd` and provision the read-only API token into `nexops-argocd-secret` inside namespace `nexops`:
   ```bash
   ./scripts/argocd-install.sh
   ```
   - `argocd-install.sh` downloads `https://raw.githubusercontent.com/argoproj/argo-cd/v3.6.4/manifests/install.yaml`.
   - When running on a local `kind` node (`PRELOAD_KIND_IMAGES=true`, default), it pulls `quay.io/argoproj/argocd:v3.6.4`, `public.ecr.aws/docker/library/redis:8.10.1-alpine`, and `ghcr.io/dexidp/dex:v2.46.0`, imports them into `nexops-local-control-plane` via `ctr`, and sets `imagePullPolicy: IfNotPresent` so air-gapped or proxy-constrained `kind` nodes start immediately.
   - It creates a non-admin Argo CD local account named `nexops` with `apiKey` enabled and a least-privilege RBAC policy (`role:nexops-readonly`, allowing `get` only on `applications`, `projects`, `repositories`, and `clusters`, with `policy.default: ""`).

2. Access the Argo CD UI privately over loopback port-forwarding (never exposed via `NodePort` or `LoadBalancer`):
   ```bash
   kubectl -n argocd port-forward svc/argocd-server 8443:443
   ```
   Open `https://127.0.0.1:8443`. Retrieve the initial admin password without storing it on disk:
   ```bash
   kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d && echo
   ```

## GitOps Repository Structure (`gitops/`)

- `gitops/projects/nexops-demo-project.yaml` — `AppProject` `nexops-demo` restricting `sourceRepos` to `https://github.com/Rev0nix/nexops` and `destinations` strictly to namespace `nexops-gitops-demo`, permitting only `Namespace`, `Deployment`, and `Service` kinds.
- `gitops/applications/nexops-demo.yaml` — `Application` `nexops-demo` tracking `targetRevision: main`, `path: gitops/demo-app`, with `syncPolicy.automated` (`prune: true`, `selfHeal: true`).
- `gitops/demo-app/` — Non-root, `restricted` Pod Security Standard workload (`nexops-demo-web` using `nginxinc/nginx-unprivileged:1.29-alpine`, `readOnlyRootFilesystem: true`, `ClusterIP` Service).

## GitOps Workflow Verification

1. **Apply project & application:**
   ```bash
   kubectl apply -f gitops/projects/nexops-demo-project.yaml
   kubectl apply -f gitops/applications/nexops-demo.yaml
   kubectl -n argocd get application nexops-demo
   ```
2. **Git-driven change:** Commit a replica count change in `gitops/demo-app/deployment.yaml` and push to the tracked branch. Argo CD reconciles the change automatically and updates `nexops-demo-web`.
3. **Drift detection & self-healing:** Running `kubectl -n nexops-gitops-demo scale deployment/nexops-demo-web --replicas=3` creates live drift; Argo CD's `selfHeal: true` automatically reconciles replicas back to the Git-declared count.
4. **Safe rollback:** Temporarily suspend auto-sync if rolling back via Argo CD revision history, or commit/revert the previous manifest state in Git so Git remains the single source of truth.

## Migration Plan: Helm (`nexops`) to Argo CD

Currently, **Helm** owns namespace `nexops` (PostgreSQL PVC, database migrations, backend, and frontend), while **Argo CD** owns namespace `nexops-gitops-demo`. Letting both controllers manage `nexops` simultaneously risks configuration wars and unintended pruning of `nexops-postgres-pvc`. Before ever transferring `nexops` workloads to Argo CD:
1. Annotate `nexops-postgres-pvc` with `argocd.argoproj.io/sync-options: Delete=false,Prune=false` and `helm.sh/resource-policy: keep`.
2. Export active Helm values without secrets into a dedicated `gitops/nexops-app/` overlay.
3. Scale/quiesce Helm ownership cleanly (`helm uninstall --keep-history` or orphan release secret) before applying an Argo CD `Application` with `prune: false` initially, verifying `Synced` state prior to enabling automated sync.

## Security Review & Local `kind` Limitations

- **Argo CD Exposure:** `argocd-server` stays `ClusterIP` inside `argocd`; human access uses `kubectl port-forward` to `127.0.0.1` only.
- **Least-Privilege API Integration:** NexOps backend uses `https://argocd-server.argocd.svc.cluster.local` with the read-only `nexops` account token stored in runtime Kubernetes Secret `nexops-argocd-secret` (`optional: true`). Tokens are never committed or returned to the browser.
- **Internal Self-Signed TLS:** `argocd-server` uses a self-signed certificate inside `kind`; `ARGOCD_INSECURE_TLS=true` is restricted to cluster-internal `ConfigMap` defaults for local `kind` development. Production deployments should mount a cluster CA bundle instead of disabling TLS certificate verification.
- **Kind Proxy Constraint:** On Docker hosts with loopback HTTP proxies, containerd inside `kind` nodes cannot reach host `127.0.0.1` proxies, so `scripts/argocd-install.sh` preloads pinned images via `docker save | ctr images import` while cluster pods communicate outbound normally.

## Troubleshooting & Safe Cleanup

- **Application stuck `ComparisonError` on `main` before PR merge:** Prior to merging `feature/phase-10-argocd-gitops` into `main`, point `targetRevision` at the feature branch for local verification, then re-apply `gitops/applications/nexops-demo.yaml` targeting `main` after merge.
- **Safe demo removal (preserves `nexops` workloads and PostgreSQL PVC):**
  ```bash
  ./scripts/argocd-cleanup.sh
  ```
- **Remove Argo CD control plane & demo namespace (preserves `nexops` and PostgreSQL PVC):**
  ```bash
  ./scripts/argocd-cleanup.sh --delete-argocd
  ```
