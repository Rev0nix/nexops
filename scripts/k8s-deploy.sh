#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
NAMESPACE="${KUBE_NAMESPACE:-nexops}"
RELEASE_NAME="${HELM_RELEASE_NAME:-nexops}"
DEPLOY_METHOD="${DEPLOY_METHOD:-helm}"
IMAGE_TAG="${IMAGE_TAG:-local}"

command -v kubectl >/dev/null 2>&1 || { echo "Error: kubectl is not installed." >&2; exit 1; }
if [ "${DEPLOY_METHOD}" = "helm" ]; then
  command -v helm >/dev/null 2>&1 || { echo "Error: helm is not installed." >&2; exit 1; }
fi

kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null

# Ensure namespace exists with restricted Pod Security labels
kubectl apply -f "${REPO_ROOT}/k8s/base/namespace.yaml"

# Create database secret only if not already present (preserves existing PVC credentials)
if kubectl -n "${NAMESPACE}" get secret nexops-db-secret >/dev/null 2>&1; then
  echo "Using existing Secret 'nexops-db-secret' in namespace '${NAMESPACE}'."
else
  DB_USER="cloudops_user"
  DB_PASS=""

  if [ -f "${REPO_ROOT}/.env" ]; then
    env_user="$(grep -E '^POSTGRES_USER=' "${REPO_ROOT}/.env" | head -n1 | cut -d= -f2- || true)"
    env_pass="$(grep -E '^POSTGRES_PASSWORD=' "${REPO_ROOT}/.env" | head -n1 | cut -d= -f2- || true)"
    [ -n "${env_user}" ] && DB_USER="${env_user}"
    [ -n "${env_pass}" ] && DB_PASS="${env_pass}"
  fi

  if [ -z "${DB_PASS}" ]; then
    DB_PASS="$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 24)"
  fi

  echo "Creating Secret 'nexops-db-secret' in namespace '${NAMESPACE}'..."
  kubectl -n "${NAMESPACE}" create secret generic nexops-db-secret \
    --from-literal="POSTGRES_USER=${DB_USER}" \
    --from-literal="POSTGRES_PASSWORD=${DB_PASS}"
fi

if [ "${DEPLOY_METHOD}" = "helm" ]; then
  echo "Validating Helm chart..."
  helm lint "${REPO_ROOT}/helm/nexops"

  echo "Deploying NexOps via Helm (release: ${RELEASE_NAME}, namespace: ${NAMESPACE})..."
  helm upgrade --install "${RELEASE_NAME}" "${REPO_ROOT}/helm/nexops" \
    --namespace "${NAMESPACE}" \
    --set "backend.image.tag=${IMAGE_TAG}" \
    --set "frontend.image.tag=${IMAGE_TAG}" \
    --set "secret.create=false" \
    --set "secret.existingSecret=nexops-db-secret" \
    --wait \
    --timeout 5m
elif [ "${DEPLOY_METHOD}" = "kubectl" ]; then
  echo "Deploying NexOps via kubectl/kustomize (namespace: ${NAMESPACE})..."
  kubectl apply -k "${REPO_ROOT}/k8s/base"
  kubectl -n "${NAMESPACE}" wait --for=condition=complete job/nexops-db-migrate --timeout=180s
  kubectl -n "${NAMESPACE}" rollout status deployment/postgres --timeout=180s
  kubectl -n "${NAMESPACE}" rollout status deployment/backend --timeout=180s
  kubectl -n "${NAMESPACE}" rollout status deployment/frontend --timeout=180s
else
  echo "Error: unsupported DEPLOY_METHOD='${DEPLOY_METHOD}'. Use 'helm' or 'kubectl'." >&2
  exit 1
fi

echo ""
echo "Deployment complete. Run ./scripts/k8s-status.sh to inspect resources."
echo "Frontend UI:    http://127.0.0.1:30080"
echo "Health / Ready: http://127.0.0.1:30080/health and http://127.0.0.1:30080/ready"
if [ "${DEPLOY_METHOD}" = "helm" ]; then
  echo "Backend Debug:  kubectl -n ${NAMESPACE} port-forward svc/${RELEASE_NAME}-backend 4000:4000"
else
  echo "Backend Debug:  kubectl -n ${NAMESPACE} port-forward svc/backend 4000:4000"
fi
