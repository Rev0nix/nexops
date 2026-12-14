#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="${LOCALSTACK_CONTAINER_NAME:-nexops-localstack}"
LOCALSTACK_IMAGE="${LOCALSTACK_IMAGE:-localstack/localstack:4.4.0}"
LOCALSTACK_PORT="${LOCALSTACK_PORT:-4566}"
SERVICES="${LOCALSTACK_SERVICES:-ec2,iam,sts,logs,kms,s3}"

command -v docker >/dev/null 2>&1 || { echo "Error: docker is not installed." >&2; exit 1; }

if docker ps -a --format '{{.Names}}' | grep -qx "${CONTAINER_NAME}"; then
  state="$(docker inspect -f '{{.State.Status}}' "${CONTAINER_NAME}")"
  if [ "${state}" = "running" ]; then
    echo "Container '${CONTAINER_NAME}' is already running."
    exit 0
  fi
  echo "Error: container '${CONTAINER_NAME}' already exists in state '${state}'. Inspect or remove only '${CONTAINER_NAME}' before starting." >&2
  exit 1
fi

if ss -tln 2>/dev/null | grep -qE ":${LOCALSTACK_PORT}\b"; then
  echo "Error: port ${LOCALSTACK_PORT} is already in use by another process." >&2
  exit 1
fi

echo "Starting dedicated LocalStack Community container '${CONTAINER_NAME}' on 127.0.0.1:${LOCALSTACK_PORT}..."
docker run -d \
  --name "${CONTAINER_NAME}" \
  --restart no \
  -p "127.0.0.1:${LOCALSTACK_PORT}:4566" \
  -e "SERVICES=${SERVICES}" \
  -e "EAGER_SERVICE_LOADING=1" \
  "${LOCALSTACK_IMAGE}" >/dev/null

echo "Waiting for LocalStack health endpoint..."
for _ in $(seq 1 30); do
  if curl --noproxy '*' -sf "http://127.0.0.1:${LOCALSTACK_PORT}/_localstack/health" >/dev/null 2>&1; then
    curl --noproxy '*' -s "http://127.0.0.1:${LOCALSTACK_PORT}/_localstack/health"
    echo ""
    exit 0
  fi
  sleep 2
done

echo "Error: '${CONTAINER_NAME}' did not become healthy in time." >&2
exit 1
