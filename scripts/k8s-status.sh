#!/usr/bin/env bash
set -euo pipefail

CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
NAMESPACE="${KUBE_NAMESPACE:-nexops}"

command -v kubectl >/dev/null 2>&1 || { echo "Error: kubectl is not installed." >&2; exit 1; }

kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null

echo "=== Cluster & Nodes ==="
kubectl get nodes -o wide

echo ""
echo "=== Namespace Resources (${NAMESPACE}) ==="
kubectl -n "${NAMESPACE}" get deployments,pods,svc,jobs,pvc -o wide

echo ""
echo "=== Helm Releases ==="
if command -v helm >/dev/null 2>&1; then
  helm list -n "${NAMESPACE}"
fi

echo ""
echo "Access URLs:"
echo "  Frontend UI:    http://127.0.0.1:30080"
echo "  Health / Ready: http://127.0.0.1:30080/health and http://127.0.0.1:30080/ready"
echo "  Backend Debug:  kubectl -n ${NAMESPACE} port-forward svc/nexops-backend 4000:4000"
