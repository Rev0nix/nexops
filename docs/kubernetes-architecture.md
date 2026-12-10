# NexOps Kubernetes & Helm Architecture (Phase 6)

NexOps runs locally on a single-node **kind** Kubernetes cluster (`nexops-local`) using either the reusable Helm chart ([helm/nexops/](../helm/nexops/)) or raw Kustomize manifests ([k8s/base/](../k8s/base/)).

## Cluster & Workload Architecture

```mermaid
flowchart TB
  Browser["Local Browser / curl<br/>127.0.0.1:30080 (UI & /api/* Proxy)"]
  Browser --> FE_SVC["Service: frontend (NodePort 30080 -> 8080)"]

  subgraph NS["Namespace: nexops (PodSecurity: restricted)"]
    FE_SVC --> FE_POD["Deployment: frontend<br/>nginx-unprivileged (UID 101)<br/>readOnlyRootFilesystem"]
    FE_POD -->|"/api/*, /health, /ready"| BE_SVC["Service: backend (ClusterIP :4000)"]
    BE_SVC --> BE_POD["Deployment: backend<br/>Node.js (UID 1000) + SA nexops-backend<br/>init: wait-for-migrations"]
    MIG_JOB["Job: migrate<br/>node src/db/cli.js migrate<br/>init: wait-for-postgres"] --> PG_SVC
    BE_POD --> PG_SVC["Service: postgres (ClusterIP 5432)"]
    PG_SVC --> PG_POD["Deployment: postgres<br/>postgres:16-alpine (UID 70)<br/>Recreate strategy"]
    PG_POD --> PVC["PVC: nexops-postgres-pvc (1Gi RWO)"]
    BE_POD -->|"RBAC get/list (in-cluster SA)"| K8S_API["Kubernetes API<br/>(pods, deployments, services, nodes, namespaces)"]
    BE_POD -->|"Read-only token (Secret)"| ARGO["Service: argocd-server<br/>(namespace: argocd, ClusterIP :443)"]
  end
```

See [docs/argocd-gitops.md](argocd-gitops.md) for the Phase 10 Argo CD installation, least-privilege `nexops-demo` GitOps sandbox (`nexops-gitops-demo`), and separation of ownership between Helm (`nexops`) and Argo CD, and [docs/observability.md](observability.md) for the Phase 8 Prometheus, Grafana, and Alertmanager observability stack in namespace `monitoring`.

## Cluster Setup & Deployment Procedure

1. **Create the `nexops-local` kind cluster** (`127.0.0.1:30080` → frontend NodePort):
   ```bash
   ./scripts/kind-create.sh
   ```
2. **Build & load local Docker images into `nexops-local`** (no external registry required):
   ```bash
   ./scripts/kind-load-images.sh
   ```
3. **Deploy NexOps with Helm (default) or kubectl:**
   ```bash
   # Helm deployment (creates Secret safely if missing, validates chart, waits for readiness)
   ./scripts/k8s-deploy.sh

   # Or deploy using raw Kustomize manifests:
   DEPLOY_METHOD=kubectl ./scripts/k8s-deploy.sh
   ```
4. **Inspect status & access the application:**
   ```bash
   ./scripts/k8s-status.sh
   ```
   - **Frontend Dashboard:** `http://127.0.0.1:30080`
   - **Backend Health / Readiness (via frontend proxy):** `http://127.0.0.1:30080/health` and `http://127.0.0.1:30080/ready`
   - **Direct Backend Debugging (internal `ClusterIP`):** `kubectl -n nexops port-forward svc/nexops-backend 4000:4000`

## Helm Chart Commands

```bash
helm lint ./helm/nexops
helm template nexops ./helm/nexops --namespace nexops
helm upgrade --install nexops ./helm/nexops --namespace nexops --wait --timeout 5m
helm uninstall nexops --namespace nexops
```

## Persistence & Startup Ordering

1. **PostgreSQL PVC:** `nexops-postgres-pvc` (`1Gi`, `ReadWriteOnce`) mounts at `/var/lib/postgresql/data` with `subPath: pgdata` to prevent `lost+found` init errors. The Deployment uses `strategy: Recreate` so only one pod mounts the RWO volume at a time.
2. **Ordered initialization:**
   - The migration `Job` runs `initContainer: wait-for-postgres` until `postgres:5432` accepts TCP connections, then runs `node src/db/cli.js migrate`.
   - The backend `Deployment` runs `initContainer: wait-for-migrations` until `schema_migrations` reports all 6 migrations applied before starting Express.
3. **Pod restart durability:** Restarting `postgres`, `backend`, or `frontend` pods preserves all persisted PostgreSQL rows.

## Security Controls

- **Pod Security Standard (`restricted`):** Namespace enforces `pod-security.kubernetes.io/enforce: restricted`.
- **Non-root containers:** Postgres (`UID 70`), Backend/Migrate (`UID 1000`), Frontend Nginx (`UID 101`), `allowPrivilegeEscalation: false`, `capabilities.drop: ["ALL"]`, `seccompProfile: RuntimeDefault`.
- **Read-only root filesystems:** Enabled on `migrate`, `backend`, and `frontend` with scoped `emptyDir` mounts.
- **Least-privilege RBAC:** `nexops-backend` ServiceAccount grants read-only `get`/`list` access on `pods`, `services`, `deployments` in `nexops` plus `nodes`/`namespaces` at cluster scope; `postgres`, `migrate`, and `frontend` set `automountServiceAccountToken: false`.
- **Secrets hygiene:** `k8s/base/secret.example.yaml` is a placeholder template only; `scripts/k8s-deploy.sh` generates `nexops-db-secret` at deploy time without committing credentials.
- **NetworkPolicies:** `NetworkPolicy` manifests restrict PostgreSQL ingress to `backend` and `migrate` pods (`:5432`) and backend ingress to `frontend` pods (`:4000`) plus namespace `monitoring` (`:9091`). In `kind` (`kindnetd` with `kube-network-policies` / `nftables`), `kindnet` actively enforces these policies, keeping the `ClusterIP` backend internal and blocking unpermitted external ingress.

## Troubleshooting & Cleanup

- **ImagePullBackOff:** Confirm images were loaded into `nexops-local` via `./scripts/kind-load-images.sh` and `imagePullPolicy` is `IfNotPresent`.
- **Migration Job failed / backend stuck in `Init`:** Inspect `kubectl -n nexops logs job/<job-name>` and `kubectl -n nexops logs deploy/<postgres-deploy>` to confirm secret credentials match any pre-existing PVC volume.
- **Safe cleanup (preserves PostgreSQL PVC):**
  ```bash
  ./scripts/k8s-cleanup.sh
  ```
- **Full cleanup including PVC and kind cluster (destructive):**
  ```bash
  ./scripts/k8s-cleanup.sh --delete-pvc --delete-cluster
  ```
