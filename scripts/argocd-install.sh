#!/usr/bin/env bash
set -euo pipefail

ARGOCD_VERSION="${ARGOCD_VERSION:-v3.6.4}"
ARGOCD_NAMESPACE="${ARGOCD_NAMESPACE:-argocd}"
NEXOPS_NAMESPACE="${KUBE_NAMESPACE:-nexops}"
CLUSTER_NAME="${KIND_CLUSTER_NAME:-nexops-local}"
PRELOAD_KIND_IMAGES="${PRELOAD_KIND_IMAGES:-true}"
ARGOCD_MANIFEST_URL="https://raw.githubusercontent.com/argoproj/argo-cd/${ARGOCD_VERSION}/manifests/install.yaml"

command -v kubectl >/dev/null 2>&1 || { echo "Error: kubectl is not installed." >&2; exit 1; }
command -v curl >/dev/null 2>&1 || { echo "Error: curl is not installed." >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "Error: python3 is not installed." >&2; exit 1; }

kubectl config use-context "kind-${CLUSTER_NAME}" >/dev/null

echo "Ensuring namespace '${ARGOCD_NAMESPACE}' exists..."
kubectl create namespace "${ARGOCD_NAMESPACE}" --dry-run=client -o yaml | kubectl apply -f -

TMP_MANIFEST="$(mktemp)"
PF_PID=""
cleanup() {
  if [ -n "${PF_PID}" ]; then
    kill "${PF_PID}" >/dev/null 2>&1 || true
  fi
  rm -f "${TMP_MANIFEST}"
}
trap cleanup EXIT

echo "Downloading Argo CD ${ARGOCD_VERSION} official installation manifest..."
curl -sSfL "${ARGOCD_MANIFEST_URL}" -o "${TMP_MANIFEST}"

if [ "${PRELOAD_KIND_IMAGES}" = "true" ] && command -v docker >/dev/null 2>&1; then
  echo "Preloading pinned Argo CD images into kind node '${CLUSTER_NAME}-control-plane'..."
  NODE_CONTAINER="${CLUSTER_NAME}-control-plane"
  if docker ps --format '{{.Names}}' | grep -qx "${NODE_CONTAINER}"; then
    # Switch Always -> IfNotPresent so kind uses the preloaded pinned images reliably
    sed -i 's/imagePullPolicy: Always/imagePullPolicy: IfNotPresent/g' "${TMP_MANIFEST}"
    HOST_ARCH="$(uname -m)"
    TARGET_PLATFORM="linux/amd64"
    if [ "${HOST_ARCH}" = "aarch64" ] || [ "${HOST_ARCH}" = "arm64" ]; then
      TARGET_PLATFORM="linux/arm64"
    fi
    IMAGES="$(grep -E '^[[:space:]]+image:[[:space:]]+' "${TMP_MANIFEST}" | awk '{print $2}' | tr -d '"' | sort -u)"
    for img in ${IMAGES}; do
      if ! docker image inspect "${img}" >/dev/null 2>&1; then
        docker pull --platform "${TARGET_PLATFORM}" "${img}"
      fi
      docker save --platform "${TARGET_PLATFORM}" "${img}" \
        | docker exec -i "${NODE_CONTAINER}" ctr --namespace=k8s.io images import --digests --snapshotter=overlayfs - >/dev/null 2>&1 \
        || docker save "${img}" | docker exec -i "${NODE_CONTAINER}" ctr --namespace=k8s.io images import --digests --snapshotter=overlayfs - >/dev/null
    done
  fi
fi

echo "Applying Argo CD ${ARGOCD_VERSION} in namespace '${ARGOCD_NAMESPACE}'..."
kubectl apply --server-side --force-conflicts -n "${ARGOCD_NAMESPACE}" -f "${TMP_MANIFEST}"
if [ "${PRELOAD_KIND_IMAGES}" = "true" ]; then
  # Ensure StatefulSet pod recreates if previously stuck with ImagePullBackOff
  if kubectl -n "${ARGOCD_NAMESPACE}" get pod argocd-application-controller-0 -o jsonpath='{.spec.containers[0].imagePullPolicy}' 2>/dev/null | grep -qx 'Always'; then
    kubectl -n "${ARGOCD_NAMESPACE}" delete pod argocd-application-controller-0 --ignore-not-found --wait=false
  fi
fi

echo "Configuring least-privilege read-only Argo CD account ('nexops')..."
kubectl -n "${ARGOCD_NAMESPACE}" patch configmap argocd-cm --type merge -p '{
  "data": {
    "accounts.nexops": "apiKey",
    "accounts.nexops.enabled": "true"
  }
}'

kubectl -n "${ARGOCD_NAMESPACE}" patch configmap argocd-rbac-cm --type merge -p '{
  "data": {
    "policy.default": "",
    "policy.csv": "p, role:nexops-readonly, applications, get, */*, allow\np, role:nexops-readonly, projects, get, *, allow\np, role:nexops-readonly, repositories, get, *, allow\np, role:nexops-readonly, clusters, get, *, allow\ng, nexops, role:nexops-readonly\n"
  }
}'

echo "Waiting for Argo CD core workloads to become Ready..."
for deploy in \
  argocd-redis \
  argocd-repo-server \
  argocd-dex-server \
  argocd-notifications-controller \
  argocd-applicationset-controller \
  argocd-server; do
  kubectl -n "${ARGOCD_NAMESPACE}" rollout status "deployment/${deploy}" --timeout=300s
done
kubectl -n "${ARGOCD_NAMESPACE}" rollout status statefulset/argocd-application-controller --timeout=300s

# Mint read-only API token into Secret nexops-argocd-secret inside nexops namespace if absent
if kubectl -n "${NEXOPS_NAMESPACE}" get secret nexops-argocd-secret >/dev/null 2>&1; then
  echo "Using existing Secret 'nexops-argocd-secret' in namespace '${NEXOPS_NAMESPACE}'."
else
  echo "Provisioning read-only API token in Secret 'nexops-argocd-secret' (${NEXOPS_NAMESPACE})..."
  PF_PORT=18443
  kubectl -n "${ARGOCD_NAMESPACE}" port-forward svc/argocd-server "${PF_PORT}:443" >/dev/null 2>&1 &
  PF_PID=$!

  for _ in $(seq 1 25); do
    if curl -sk --noproxy "*" "https://127.0.0.1:${PF_PORT}/healthz" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done

  ADMIN_PASS="$(kubectl -n "${ARGOCD_NAMESPACE}" get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d)"
  READONLY_TOKEN="$(
    ARGOCD_PF_PORT="${PF_PORT}" ARGOCD_ADMIN_PASS="${ADMIN_PASS}" python3 - <<'PY'
import json
import os
import ssl
import urllib.request

ctx = ssl._create_unverified_context()
opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({}),
    urllib.request.HTTPSHandler(context=ctx),
)
base = f"https://127.0.0.1:{os.environ['ARGOCD_PF_PORT']}"

def post(path, payload, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(
        f"{base}{path}",
        data=json.dumps(payload).encode(),
        headers=headers,
        method="POST",
    )
    with opener.open(req, timeout=10) as resp:
        return json.loads(resp.read().decode())

session = post("/api/v1/session", {"username": "admin", "password": os.environ["ARGOCD_ADMIN_PASS"]})
jwt = session["token"]
tok = post("/api/v1/account/nexops/token", {"id": "nexops-dashboard-ro"}, token=jwt)
print(tok["token"], end="")
PY
  )"

  kubectl create namespace "${NEXOPS_NAMESPACE}" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
  kubectl -n "${NEXOPS_NAMESPACE}" create secret generic nexops-argocd-secret \
    --from-literal="ARGOCD_TOKEN=${READONLY_TOKEN}"

  unset ADMIN_PASS READONLY_TOKEN
  kill "${PF_PID}" >/dev/null 2>&1 || true
  PF_PID=""
fi

echo ""
echo "Argo CD ${ARGOCD_VERSION} is installed and healthy in namespace '${ARGOCD_NAMESPACE}'."
kubectl -n "${ARGOCD_NAMESPACE}" get pods
echo ""
echo "Service exposure check:"
kubectl -n "${ARGOCD_NAMESPACE}" get svc argocd-server -o wide
echo ""
echo "Access the Argo CD UI locally via port-forward (loopback only):"
echo "  kubectl -n ${ARGOCD_NAMESPACE} port-forward svc/argocd-server 8443:443"
echo "  Then open https://127.0.0.1:8443"
