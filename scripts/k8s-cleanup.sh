#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
NAMESPACE="${KUBE_NAMESPACE:-nexops}"
RELEASE_NAME="${HELM_RELEASE_NAME:-nexops}"

DELETE_PVC=false
DELETE_CLUSTER=false

for arg in "$@"; do
  case "${arg}" in
    --delete-pvc) DELETE_PVC=true ;;
    --delete-cluster) DELETE_CLUSTER=true ;;
    -h|--help)
      echo "Usage: $0 [--delete-pvc] [--delete-cluster]"
      echo "  Default: removes Helm release / workloads while preserving PVCs and cluster."
      exit 0
      ;;
    *)
      echo "Unknown option: ${arg}" >&2
      exit 1
      ;;
  esac
done

if command -v kubectl >/dev/null 2>&1 && kind get clusters | grep -qx "${CLUSTER_NAME}"; then
  kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null

  if command -v helm >/dev/null 2>&1 && helm status "${RELEASE_NAME}" -n "${NAMESPACE}" >/dev/null 2>&1; then
    echo "Uninstalling Helm release '${RELEASE_NAME}' in namespace '${NAMESPACE}' (PVC preserved)..."
    helm uninstall "${RELEASE_NAME}" -n "${NAMESPACE}"
  elif kubectl get namespace "${NAMESPACE}" >/dev/null 2>&1; then
    echo "Deleting workloads from namespace '${NAMESPACE}' (preserving PVC)..."
    kubectl -n "${NAMESPACE}" delete deployment,service,job,configmap,networkpolicy,role,rolebinding,serviceaccount --all --ignore-not-found
  fi

  if [ "${DELETE_PVC}" = "true" ]; then
    echo "Deleting PVCs and Secrets in namespace '${NAMESPACE}' (--delete-pvc specified)..."
    kubectl -n "${NAMESPACE}" delete pvc,secret --all --ignore-not-found
    kubectl delete -f "${REPO_ROOT}/k8s/base/namespace.yaml" --ignore-not-found
  else
    echo "PersistentVolumeClaims and Secrets preserved in namespace '${NAMESPACE}'."
  fi
fi

if [ "${DELETE_CLUSTER}" = "true" ]; then
  echo "Deleting kind cluster '${CLUSTER_NAME}' (--delete-cluster specified)..."
  kind delete cluster --name "${CLUSTER_NAME}"
fi
