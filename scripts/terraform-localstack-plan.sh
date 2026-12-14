#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
TF_DIR="${REPO_ROOT}/terraform/environments/localstack"
LOCALSTACK_ENDPOINT="${LOCALSTACK_ENDPOINT:-http://127.0.0.1:4566}"
SUMMARY_PATH="${TF_DIR}/plan-summary.json"
PLAN_FILE="${TF_DIR}/tfplan"
RAW_JSON="$(mktemp)"

command -v terraform >/dev/null 2>&1 || { echo "Error: terraform is not installed." >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "Error: python3 is not installed." >&2; exit 1; }

if ! curl --noproxy '*' -sf "${LOCALSTACK_ENDPOINT}/_localstack/health" >/dev/null 2>&1; then
  echo "Error: LocalStack is not reachable at ${LOCALSTACK_ENDPOINT}. Run ./scripts/localstack-start.sh first." >&2
  exit 1
fi

cleanup() {
  rm -f "${PLAN_FILE}" "${RAW_JSON}"
}
trap cleanup EXIT

# Ensure LocalStack endpoint strictly targets loopback so real AWS is never contacted
if ! echo "${LOCALSTACK_ENDPOINT}" | grep -qE '^http://(localhost|127\.0\.0\.1)(:[0-9]+)?$'; then
  echo "Error: LOCALSTACK_ENDPOINT must be a http://localhost or http://127.0.0.1 URL." >&2
  exit 1
fi

# Local-only dummy credentials, proxy bypass, and shared AWS config isolation for LocalStack Community.
export AWS_ACCESS_KEY_ID="test"
export AWS_SECRET_ACCESS_KEY="test"
export AWS_DEFAULT_REGION="us-east-1"
export AWS_EC2_METADATA_DISABLED="true"
export AWS_CONFIG_FILE="/dev/null"
export AWS_SHARED_CREDENTIALS_FILE="/dev/null"
export NO_PROXY="127.0.0.1,localhost"
export no_proxy="127.0.0.1,localhost"

terraform -chdir="${TF_DIR}" init -upgrade=false >/dev/null
terraform -chdir="${TF_DIR}" plan \
  -input=false \
  -lock=false \
  -var="enable_localstack=true" \
  -var="localstack_endpoint=${LOCALSTACK_ENDPOINT/127.0.0.1/localhost}" \
  -out=tfplan

terraform -chdir="${TF_DIR}" show -json tfplan > "${RAW_JSON}"
python3 - "${RAW_JSON}" "${SUMMARY_PATH}" <<'PY'
import datetime, json, sys

raw_path, out_path = sys.argv[1], sys.argv[2]
with open(raw_path, encoding="utf-8") as f:
    plan = json.load(f)
changes = plan.get("resource_changes", [])

counts = {"add": 0, "change": 0, "destroy": 0, "total": 0}
resources = []

for item in changes:
    actions = item.get("change", {}).get("actions", [])
    if actions == ["no-op"]:
        continue
    if "create" in actions:
        counts["add"] += 1
    if "update" in actions:
        counts["change"] += 1
    if "delete" in actions:
        counts["destroy"] += 1
    counts["total"] += 1

    address = item.get("address", "")
    module = item.get("module_address") or "root"
    resources.append({
        "address": address,
        "module": module.replace("module.", "") if module.startswith("module.") else module,
        "type": item.get("type", ""),
        "name": item.get("name", ""),
        "actions": actions,
    })

summary = {
    "status": "available",
    "environment": "localstack",
    "target": "LocalStack Community",
    "endpoint": "http://localhost:4566",
    "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
    "terraformVersion": plan.get("terraform_version"),
    "skippedModules": ["ecr"],
    "counts": counts,
    "resources": resources,
}

with open(out_path, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)
    f.write("\n")

print(f"Wrote sanitized plan summary ({counts['add']} add, {counts['change']} change, {counts['destroy']} destroy) to {out_path}")
PY
