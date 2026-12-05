#!/usr/bin/env bash
set -euo pipefail

ARGOCD_NAMESPACE="${ARGOCD_NAMESPACE:-argocd}"
DEMO_NAMESPACE="${DEMO_NAMESPACE:-nexops-gitops-demo}"
NEXOPS_NAMESPACE="${KUBE_NAMESPACE:-nexops}"
CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
DELETE_ARGOCD_NAMESPACE=false

for arg in "$@"; do
  case "${arg}" in
    --delete-argocd)
      DELETE_ARGOCD_NAMESPACE=true
      ;;
    *)
      echo "Unknown option: ${arg}" >&2
      echo "Usage: $0 [--delete-argocd]" >&2
      exit 1
      ;;
  esac
done

command -v kubectl >/dev/null 2>&1 || { echo "Error: kubectl is not installed." >&2; exit 1; }
kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null

echo "Removing demo Argo CD Application and AppProject (preserving 'nexops' namespace & PostgreSQL PVC)..."
kubectl -n "${ARGOCD_NAMESPACE}" delete application nexops-demo --ignore-not-found --wait=true
kubectl -n "${ARGOCD_NAMESPACE}" delete appproject nexops-demo --ignore-not-found --wait=true
kubectl delete namespace "${DEMO_NAMESPACE}" --ignore-not-found --wait=true

if [ "${DELETE_ARGOCD_NAMESPACE}" = true ]; then
  echo "Removing Argo CD installation namespace '${ARGOCD_NAMESPACE}' and dashboard token Secret..."
  kubectl -n "${NEXOPS_NAMESPACE}" delete secret nexops-argocd-secret --ignore-not-found
  kubectl delete namespace "${ARGOCD_NAMESPACE}" --ignore-not-found --wait=true
else
  echo "Argo CD control plane kept in '${ARGOCD_NAMESPACE}' (pass --delete-argocd to remove it completely)."
fi

echo "Cleanup complete. Existing 'nexops' workloads and PVC remain untouched."
