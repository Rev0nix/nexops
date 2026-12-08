#!/usr/bin/env bash
set -euo pipefail

CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
MONITORING_NAMESPACE="${MONITORING_NAMESPACE:-monitoring}"
ARGOCD_NAMESPACE="${ARGOCD_NAMESPACE:-argocd}"
DELETE_NAMESPACE="false"
DELETE_PVC="false"

for arg in "$@"; do
  case "${arg}" in
    --delete-namespace) DELETE_NAMESPACE="true" ;;
    --delete-pvc) DELETE_PVC="true" ;;
    *)
      echo "Usage: $0 [--delete-namespace] [--delete-pvc]" >&2
      exit 1
      ;;
  esac
done

command -v kubectl >/dev/null 2>&1 || { echo "Error: kubectl is not installed." >&2; exit 1; }
kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null

echo "Removing Argo CD Application 'nexops-monitoring' and AppProject 'monitoring'..."
kubectl -n "${ARGOCD_NAMESPACE}" delete application nexops-monitoring --ignore-not-found --wait=true
kubectl -n "${ARGOCD_NAMESPACE}" delete appproject monitoring --ignore-not-found

if [ "${DELETE_PVC}" = "true" ]; then
  echo "Deleting PVCs in namespace '${MONITORING_NAMESPACE}' (nexops-postgres-pvc is untouched)..."
  kubectl -n "${MONITORING_NAMESPACE}" delete pvc --all --ignore-not-found
fi

if [ "${DELETE_NAMESPACE}" = "true" ]; then
  echo "Deleting namespace '${MONITORING_NAMESPACE}'..."
  kubectl delete namespace "${MONITORING_NAMESPACE}" --ignore-not-found
fi

echo "Monitoring cleanup complete. Namespace 'nexops' and 'nexops-postgres-pvc' were preserved."
