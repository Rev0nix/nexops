#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
MONITORING_NAMESPACE="${MONITORING_NAMESPACE:-monitoring}"
ARGOCD_NAMESPACE="${ARGOCD_NAMESPACE:-argocd}"
TARGET_REVISION="${MONITORING_TARGET_REVISION:-main}"
PRELOAD_KIND_IMAGES="${PRELOAD_KIND_IMAGES:-true}"
AUTO_SYNC="${MONITORING_AUTO_SYNC:-true}"

# Pinned images matching prometheus-community/kube-prometheus-stack v94.5.0
PINNED_IMAGES=(
  "quay.io/prometheus/prometheus:v3.16.0-distroless"
  "docker.io/grafana/grafana:13.3.2-distroless"
  "quay.io/prometheus/alertmanager:v0.35.1"
  "quay.io/prometheus-operator/prometheus-operator:v0.95.2"
  "quay.io/prometheus-operator/prometheus-config-reloader:v0.95.2"
  "registry.k8s.io/kube-state-metrics/kube-state-metrics:v2.20.0"
  "quay.io/prometheus/node-exporter:v1.13.1-distroless"
  "quay.io/kiwigrid/k8s-sidecar:2.14.3"
  "ghcr.io/jkroepke/kube-webhook-certgen:1.11.2"
  "docker.io/library/busybox:1.38.0"
)

command -v kubectl >/dev/null 2>&1 || { echo "Error: kubectl is not installed." >&2; exit 1; }

kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null

echo "Ensuring namespace '${MONITORING_NAMESPACE}' exists (privileged PSA required for node-exporter DaemonSet)..."
kubectl apply -f - <<EOF
apiVersion: v1
kind: Namespace
metadata:
  name: ${MONITORING_NAMESPACE}
  labels:
    app.kubernetes.io/part-of: nexops
    pod-security.kubernetes.io/enforce: privileged
    pod-security.kubernetes.io/warn: baseline
EOF

if kubectl -n "${MONITORING_NAMESPACE}" get secret nexops-grafana-admin >/dev/null 2>&1; then
  echo "Using existing Secret 'nexops-grafana-admin' in namespace '${MONITORING_NAMESPACE}'."
else
  GRAFANA_ADMIN_PASS="${GRAFANA_ADMIN_PASSWORD:-$(python3 -c 'import secrets, string; print("".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(24)))')}"
  echo "Creating Secret 'nexops-grafana-admin' in namespace '${MONITORING_NAMESPACE}' (credentials never committed to Git)..."
  kubectl -n "${MONITORING_NAMESPACE}" create secret generic nexops-grafana-admin \
    --from-literal="admin-user=admin" \
    --from-literal="admin-password=${GRAFANA_ADMIN_PASS}"
fi

if [ "${PRELOAD_KIND_IMAGES}" = "true" ] && command -v docker >/dev/null 2>&1; then
  NODE_CONTAINER="${CLUSTER_NAME}-control-plane"
  if docker ps --format '{{.Names}}' | grep -qx "${NODE_CONTAINER}"; then
    HOST_ARCH="$(uname -m)"
    TARGET_PLATFORM="linux/amd64"
    if [ "${HOST_ARCH}" = "aarch64" ] || [ "${HOST_ARCH}" = "arm64" ]; then
      TARGET_PLATFORM="linux/arm64"
    fi
    echo "Preloading pinned kube-prometheus-stack images into '${NODE_CONTAINER}' (${TARGET_PLATFORM})..."
    for img in "${PINNED_IMAGES[@]}"; do
      if ! docker image inspect "${img}" >/dev/null 2>&1; then
        echo "  Pulling ${img}..."
        docker pull --platform "${TARGET_PLATFORM}" "${img}" >/dev/null
      fi
      echo "  Importing ${img} into kind node..."
      docker save --platform "${TARGET_PLATFORM}" "${img}" \
        | docker exec -i "${NODE_CONTAINER}" ctr --namespace=k8s.io images import --digests --snapshotter=overlayfs - >/dev/null 2>&1 \
        || docker save "${img}" | docker exec -i "${NODE_CONTAINER}" ctr --namespace=k8s.io images import --digests --snapshotter=overlayfs - >/dev/null
    done
  fi
fi

echo "Applying Argo CD AppProject 'monitoring'..."
kubectl apply -f "${REPO_ROOT}/gitops/projects/monitoring-project.yaml"

echo "Applying Argo CD Application 'nexops-monitoring' (targetRevision=${TARGET_REVISION}, autoSync=${AUTO_SYNC})..."
TMP_APP="$(mktemp)"
trap 'rm -f "${TMP_APP}"' EXIT
cp "${REPO_ROOT}/gitops/applications/monitoring.yaml" "${TMP_APP}"

if [ "${TARGET_REVISION}" != "main" ]; then
  sed -i "s|targetRevision: main|targetRevision: ${TARGET_REVISION}|g" "${TMP_APP}"
fi

if [ "${AUTO_SYNC}" != "true" ]; then
  python3 - "${TMP_APP}" <<'PY'
import sys, re
p = sys.argv[1]
txt = open(p).read()
txt = re.sub(r"\n    automated:\n      prune: true\n      selfHeal: true", "", txt)
open(p, "w").write(txt)
PY
fi

kubectl apply -f "${TMP_APP}"

echo ""
echo "Monitoring GitOps resources applied."
echo "Inspect Argo CD status: kubectl -n ${ARGOCD_NAMESPACE} get application nexops-monitoring"
echo "Inspect monitoring pods: kubectl -n ${MONITORING_NAMESPACE} get pods,pvc"
echo "Local-only UI access (after sync):"
echo "  Prometheus: kubectl -n ${MONITORING_NAMESPACE} port-forward svc/kube-prometheus-stack-prometheus 9090:9090"
echo "  Grafana:    kubectl -n ${MONITORING_NAMESPACE} port-forward svc/kube-prometheus-stack-grafana 3001:80"
echo "  Grafana admin password:"
echo "    kubectl -n ${MONITORING_NAMESPACE} get secret nexops-grafana-admin -o jsonpath='{.data.admin-password}' | base64 -d && echo"
