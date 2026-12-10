#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
IMAGE_TAG="${IMAGE_TAG:-local}"

command -v kind >/dev/null 2>&1 || { echo "Error: kind is not installed." >&2; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "Error: docker is not installed." >&2; exit 1; }

if ! kind get clusters | grep -qx "${CLUSTER_NAME}"; then
  echo "Error: kind cluster '${CLUSTER_NAME}' does not exist. Run ./scripts/kind-create.sh first." >&2
  exit 1
fi

echo "Building nexops-backend:${IMAGE_TAG}..."
docker build -f "${REPO_ROOT}/backend/Dockerfile" -t "nexops-backend:${IMAGE_TAG}" "${REPO_ROOT}"

echo "Building nexops-frontend:${IMAGE_TAG}..."
docker build \
  --build-arg "VITE_API_BASE_URL=/api/v1" \
  -t "nexops-frontend:${IMAGE_TAG}" \
  "${REPO_ROOT}/frontend"

if ! docker image inspect postgres:16-alpine >/dev/null 2>&1; then
  echo "Pulling postgres:16-alpine..."
  docker pull postgres:16-alpine
fi

echo "Loading images into kind cluster '${CLUSTER_NAME}'..."
kind load docker-image \
  "nexops-backend:${IMAGE_TAG}" \
  "nexops-frontend:${IMAGE_TAG}" \
  --name "${CLUSTER_NAME}"

ARCH="$(uname -m)"
case "${ARCH}" in
  x86_64|amd64) PLATFORM="linux/amd64" ;;
  aarch64|arm64) PLATFORM="linux/arm64" ;;
  *) PLATFORM="linux/amd64" ;;
esac

TMP_TAR="$(mktemp /tmp/postgres-kind-XXXXXX.tar)"
trap 'rm -f "${TMP_TAR}"' EXIT
docker save --platform "${PLATFORM}" postgres:16-alpine -o "${TMP_TAR}"
kind load image-archive "${TMP_TAR}" --name "${CLUSTER_NAME}"

echo "Images loaded successfully."
