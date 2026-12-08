#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="${LOCALSTACK_CONTAINER_NAME:-nexops-localstack}"
REMOVE_CONTAINER="false"

for arg in "$@"; do
  case "${arg}" in
    --remove) REMOVE_CONTAINER="true" ;;
    *)
      echo "Usage: $0 [--remove]" >&2
      exit 1
      ;;
  esac
done

command -v docker >/dev/null 2>&1 || { echo "Error: docker is not installed." >&2; exit 1; }

if ! docker ps -a --format '{{.Names}}' | grep -qx "${CONTAINER_NAME}"; then
  echo "Container '${CONTAINER_NAME}' does not exist."
  exit 0
fi

echo "Stopping dedicated LocalStack container '${CONTAINER_NAME}' (other containers untouched)..."
docker stop "${CONTAINER_NAME}" >/dev/null

if [ "${REMOVE_CONTAINER}" = "true" ]; then
  docker rm "${CONTAINER_NAME}" >/dev/null
  echo "Removed container '${CONTAINER_NAME}'."
fi
