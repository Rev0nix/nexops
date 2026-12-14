import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { config } from "../config/env.js";

const execFileAsync = promisify(execFile);

const EXPECTED_MODULES = ["networking", "ecr", "iam", "compute", "s3-backup"];
const SECRET_LIKE_KEY_RE = /(secret|password|token|access_key|private_key|credential|session)/i;
const SAFE_ENV_NAME_RE = /^[a-z0-9_-]{1,64}$/i;
const ALLOWED_LOCALSTACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "localstack", "nexops-localstack"]);

const sanitizedPlanSchema = z.object({
  status: z.enum(["available"]).default("available"),
  environment: z.string().min(1).max(64),
  target: z.string().min(1).max(128),
  endpoint: z.string().max(256).optional().default("http://localhost:4566"),
  generatedAt: z.string().min(1).max(64),
  terraformVersion: z.string().max(32).nullable().optional().default(null),
  skippedModules: z.array(z.string().max(64)).default([]),
  counts: z.object({
    add: z.number().int().min(0),
    change: z.number().int().min(0),
    destroy: z.number().int().min(0),
    total: z.number().int().min(0)
  }),
  resources: z
    .array(
      z.object({
        address: z.string().min(1).max(256),
        module: z.string().max(64),
        type: z.string().max(128),
        name: z.string().max(128),
        actions: z.array(z.string().max(32)).min(1)
      })
    )
    .max(500)
});

function isExistingDirectory(dirPath) {
  try {
    return fs.existsSync(dirPath) && !fs.lstatSync(dirPath).isSymbolicLink() && fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

function findFilesByExtension(dir, ext) {
  if (!isExistingDirectory(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink() || entry.name.startsWith(".")) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFilesByExtension(fullPath, ext));
    } else if (entry.isFile() && entry.name.endsWith(ext)) {
      results.push(path.relative(dir, fullPath));
    }
  }
  return results;
}

function listTfFilesInDir(dirPath) {
  if (!isExistingDirectory(dirPath)) return [];
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.isSymbolicLink() && entry.name.endsWith(".tf"))
    .map((entry) => entry.name)
    .sort();
}

export function resolveTerraformDir(options = {}) {
  const configured = (options.terraformDir ?? config.TERRAFORM_DIR ?? "").trim();
  if (configured) {
    if (configured.includes("\0")) {
      throw new Error("Invalid TERRAFORM_DIR configuration.");
    }
    return path.resolve(configured);
  }

  const candidates = [
    path.join(config.repoRoot, "terraform"),
    path.join(process.cwd(), "terraform"),
    "/app/terraform"
  ];
  for (const candidate of candidates) {
    if (isExistingDirectory(candidate)) {
      return candidate;
    }
  }
  return path.join(config.repoRoot, "terraform");
}

export async function inspectTerraformCli(options = {}) {
  if (options.execTerraformVersion) {
    try {
      const result = await options.execTerraformVersion();
      return {
        status: result?.available ? "available" : "unavailable",
        available: Boolean(result?.available),
        version: result?.version || null,
        reason: result?.reason || null
      };
    } catch (err) {
      return {
        status: "unavailable",
        available: false,
        version: null,
        reason: `Terraform CLI check failed: ${err.message}`
      };
    }
  }

  if (config.NODE_ENV === "test" && !options.allowInTest) {
    return {
      status: "unavailable",
      available: false,
      version: null,
      reason: "Terraform CLI probe skipped in test mode."
    };
  }

  const bin = (options.terraformBin ?? config.TERRAFORM_BIN ?? "terraform").trim() || "terraform";
  try {
    const { stdout } = await execFileAsync(bin, ["version", "-json"], {
      timeout: 2000,
      maxBuffer: 64 * 1024
    });
    const parsed = JSON.parse(stdout);
    return {
      status: "available",
      available: true,
      version: parsed?.terraform_version || null,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      available: false,
      version: null,
      reason:
        err?.code === "ENOENT"
          ? "Terraform CLI binary not found on PATH."
          : `Terraform CLI unavailable: ${err.message}`
    };
  }
}

function getModuleNote(name, localstackSupported) {
  if (!localstackSupported) {
    return "Validated offline in dev only; ECR is unsupported in LocalStack Community.";
  }
  if (name === "s3-backup") {
    return "Supported for LocalStack Community S3 backup simulation (AES256, versioning, public access block).";
  }
  return "Supported for LocalStack Community planning and AWS dev blueprint.";
}

export function inspectTerraformModules(terraformDir) {
  const modulesDir = path.join(terraformDir, "modules");
  return EXPECTED_MODULES.map((name) => {
    const modDir = path.join(modulesDir, name);
    const present = fs.existsSync(modDir);
    const files = listTfFilesInDir(modDir);
    const localstackSupported = name !== "ecr";
    return {
      name,
      present,
      status: present && files.length > 0 ? "available" : "not_initialized",
      tfFilesCount: files.length,
      files,
      localstackSupported,
      note: getModuleNote(name, localstackSupported)
    };
  });
}

export function inspectSanitizedPlanSummary(terraformDir, environmentName = "localstack") {
  if (!SAFE_ENV_NAME_RE.test(String(environmentName || ""))) {
    return {
      status: "unavailable",
      available: false,
      environment: "invalid",
      target: "LocalStack Community",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: ["ecr"],
      counts: null,
      resources: [],
      reason: "Invalid Terraform environment name."
    };
  }

  const envsRoot = path.resolve(terraformDir, "environments");
  const summaryPath = path.resolve(envsRoot, environmentName, "plan-summary.json");
  if (!summaryPath.startsWith(`${envsRoot}${path.sep}`)) {
    return {
      status: "unavailable",
      available: false,
      environment: environmentName,
      target: "LocalStack Community",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: ["ecr"],
      counts: null,
      resources: [],
      reason: "Plan summary path escapes Terraform environments directory."
    };
  }

  if (!fs.existsSync(summaryPath)) {
    return {
      status: "not_generated",
      available: false,
      environment: environmentName,
      target: environmentName === "localstack" ? "LocalStack Community" : "AWS",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: environmentName === "localstack" ? ["ecr"] : [],
      counts: null,
      resources: [],
      reason:
        environmentName === "localstack"
          ? "Sanitized LocalStack plan summary has not been generated yet. Run ./scripts/terraform-localstack-plan.sh."
          : "Real AWS plan is intentionally not generated in Phase 9."
    };
  }

  if (fs.lstatSync(summaryPath).isSymbolicLink()) {
    return {
      status: "unavailable",
      available: false,
      environment: environmentName,
      target: "LocalStack Community",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: ["ecr"],
      counts: null,
      resources: [],
      reason: "Symlinked plan summary files are not permitted."
    };
  }

  let rawText = "";
  try {
    rawText = fs.readFileSync(summaryPath, "utf8");
  } catch (err) {
    return {
      status: "unavailable",
      available: false,
      environment: environmentName,
      target: "LocalStack Community",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: ["ecr"],
      counts: null,
      resources: [],
      reason: `Unable to read plan summary: ${err.message}`
    };
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return {
      status: "unavailable",
      available: false,
      environment: environmentName,
      target: "LocalStack Community",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: ["ecr"],
      counts: null,
      resources: [],
      reason: "Invalid JSON in sanitized plan summary."
    };
  }

  // Reject any unexpected secret-like keys or raw state structures before returning
  const topKeys = parsedJson && typeof parsedJson === "object" ? Object.keys(parsedJson) : [];
  if (
    topKeys.some((k) => SECRET_LIKE_KEY_RE.test(k)) ||
    "outputs" in (parsedJson || {}) ||
    "prior_state" in (parsedJson || {}) ||
    "configuration" in (parsedJson || {})
  ) {
    return {
      status: "unavailable",
      available: false,
      environment: environmentName,
      target: "LocalStack Community",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: ["ecr"],
      counts: null,
      resources: [],
      reason: "Plan summary rejected because it contains disallowed raw state or sensitive fields."
    };
  }

  const validated = sanitizedPlanSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      status: "unavailable",
      available: false,
      environment: environmentName,
      target: "LocalStack Community",
      generatedAt: null,
      terraformVersion: null,
      skippedModules: ["ecr"],
      counts: null,
      resources: [],
      reason: "Sanitized plan summary failed schema validation."
    };
  }

  const data = validated.data;
  return {
    status: "available",
    available: true,
    environment: data.environment,
    target: data.target,
    endpoint: data.endpoint,
    generatedAt: data.generatedAt,
    terraformVersion: data.terraformVersion,
    skippedModules: data.skippedModules,
    counts: data.counts,
    resources: data.resources,
    reason: null
  };
}

export async function checkLocalStackStatus(options = {}) {
  const rawUrl = (options.localstackUrl ?? config.LOCALSTACK_URL ?? "").trim();
  const timeoutMs = options.timeoutMs ?? config.LOCALSTACK_TIMEOUT_MS ?? 1500;

  if (!rawUrl && !options.fetcher) {
    return {
      status: "not_configured",
      connected: false,
      url: null,
      edition: null,
      version: null,
      services: {},
      s3Supported: false,
      ecrSupported: false,
      reason: "LOCALSTACK_URL is not configured. Set LOCALSTACK_URL=http://localhost:4566 to probe LocalStack."
    };
  }

  let parsed = null;
  if (rawUrl) {
    try {
      parsed = new URL(rawUrl);
    } catch {
      return {
        status: "unavailable",
        connected: false,
        url: null,
        edition: null,
        version: null,
        services: {},
        s3Supported: false,
        ecrSupported: false,
        reason: "LOCALSTACK_URL is not a valid URL."
      };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        status: "unavailable",
        connected: false,
        url: null,
        edition: null,
        version: null,
        services: {},
        s3Supported: false,
        ecrSupported: false,
        reason: "LOCALSTACK_URL must use http:// or https://."
      };
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!ALLOWED_LOCALSTACK_HOSTS.has(hostname) || /(^|\.)amazonaws\.com(\.cn)?$/i.test(hostname)) {
      return {
        status: "unavailable",
        connected: false,
        url: null,
        edition: null,
        version: null,
        services: {},
        s3Supported: false,
        ecrSupported: false,
        reason:
          "LOCALSTACK_URL must target localhost, 127.0.0.1, or a local LocalStack host; real AWS or external endpoints are blocked."
      };
    }
  }

  if (!options.fetcher && config.NODE_ENV === "test" && !options.allowInTest) {
    return {
      status: "unavailable",
      connected: false,
      url: parsed?.origin || rawUrl,
      edition: null,
      version: null,
      services: {},
      s3Supported: false,
      ecrSupported: false,
      reason: "LocalStack health probe skipped in test mode."
    };
  }

  try {
    let payload;
    if (options.fetcher) {
      payload = await options.fetcher("/_localstack/health");
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await fetch(`${parsed.origin}/_localstack/health`, {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        payload = await resp.json();
      } finally {
        clearTimeout(timer);
      }
    }

    const services =
      payload?.services && typeof payload.services === "object"
        ? Object.fromEntries(
            Object.entries(payload.services).filter(([, state]) => state === "available" || state === "running")
          )
        : {};

    return {
      status: "available",
      connected: true,
      url: parsed?.origin || "http://localhost:4566",
      edition: payload?.edition || "community",
      version: payload?.version || null,
      services,
      s3Supported: services.s3 === "available" || services.s3 === "running",
      ecrSupported: false,
      reason: null
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      url: parsed?.origin || rawUrl,
      edition: null,
      version: null,
      services: {},
      s3Supported: false,
      ecrSupported: false,
      reason: `LocalStack unreachable: ${err.message}`
    };
  }
}

export async function getInfrastructureStatus(options = {}) {
  const terraformDir = resolveTerraformDir(options);
  const tfFiles = findFilesByExtension(terraformDir, ".tf");
  const tfStateFiles = findFilesByExtension(terraformDir, ".tfstate");

  const [cli, localstack] = await Promise.all([
    inspectTerraformCli(options),
    checkLocalStackStatus(options)
  ]);

  const modules = inspectTerraformModules(terraformDir);
  const devFiles = listTfFilesInDir(path.join(terraformDir, "environments", "dev"));
  const localstackFiles = listTfFilesInDir(path.join(terraformDir, "environments", "localstack"));
  const planSummary = inspectSanitizedPlanSummary(terraformDir, "localstack");

  const hasAwsRegion = Boolean(config.AWS_REGION);
  const stsEnabled = Boolean(options.awsStsEnabled ?? config.AWS_STS_ENABLED);

  // Never probe live AWS STS during Phase 9 unless explicitly opted in; never read credentials.
  const awsStatus = {
    status: "not_configured",
    connected: false,
    provisioningAllowed: false,
    stsCheckEnabled: stsEnabled,
    region: hasAwsRegion ? config.AWS_REGION : null,
    credentialsPresent: false,
    message:
      "No AWS resources provisioned. AWS identity checks and provisioning remain disabled for Phase 9 LocalStack-first workflow."
  };

  return {
    environment: config.NODE_ENV,
    terraform: {
      status: tfFiles.length > 0 ? "configured" : "not_initialized",
      phase: 9,
      cliAvailable: cli.available,
      cliStatus: cli.status,
      version: cli.version,
      cliReason: cli.reason,
      configFilesCount: tfFiles.length,
      stateFilesCount: tfStateFiles.length,
      modules,
      environments: {
        dev: {
          name: "dev",
          present: devFiles.length > 0,
          status: devFiles.length > 0 ? "configured" : "not_initialized",
          tfFilesCount: devFiles.length,
          mode: "aws_blueprint",
          planStatus: "not_generated",
          reason: "Validated offline only; real AWS planning and apply are disabled."
        },
        localstack: {
          name: "localstack",
          present: localstackFiles.length > 0,
          status: localstackFiles.length > 0 ? "configured" : "not_initialized",
          tfFilesCount: localstackFiles.length,
          mode: "localstack_community",
          endpoint: "http://localhost:4566",
          planStatus: planSummary.status,
          skippedModules: ["ecr"]
        }
      },
      planSummary,
      message:
        tfFiles.length === 0
          ? "Terraform configuration directory not detected in runtime context."
          : `Detected ${modules.filter((m) => m.present).length}/${EXPECTED_MODULES.length} Terraform modules across dev and localstack environments.`
    },
    localstack,
    aws: awsStatus,
    argocd: {
      status: config.ARGOCD_SERVER_URL ? "configured" : "not_configured",
      connected: Boolean(config.ARGOCD_SERVER_URL),
      serverUrl: config.ARGOCD_SERVER_URL || null,
      phase: 10,
      message: config.ARGOCD_SERVER_URL
        ? "Argo CD URL configured."
        : "Argo CD GitOps integration is not configured."
    },
    resources: []
  };
}
