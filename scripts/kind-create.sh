#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
KIND_CONFIG="${REPO_ROOT}/k8s/kind-config.yaml"

command -v kind >/dev/null 2>&1 || { echo "Error: kind is not installed." >&2; exit 1; }
command -v kubectl >/dev/null 2>&1 || { echo "Error: kubectl is not installed." >&2; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "Error: docker is not installed." >&2; exit 1; }

if kind get clusters | grep -qx "${CLUSTER_NAME}"; then
  echo "kind cluster '${CLUSTER_NAME}' already exists."
else
  echo "Creating kind cluster '${CLUSTER_NAME}' using ${KIND_CONFIG}..."
  kind create cluster --config "${KIND_CONFIG}" --wait 120s
fi

kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null
kubectl cluster-info --context "kind-${CLUSTER_NAME}"
kubectl get nodes -o wide
