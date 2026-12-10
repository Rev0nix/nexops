import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../../..");

let packageVersion = "0.6.0";
try {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../package.json"), "utf8"));
  if (typeof pkg.version === "string" && pkg.version.trim()) {
    packageVersion = pkg.version.trim();
  }
} catch {
  // Preserve fallback version if package.json is unavailable
}

dotenv.config({ path: path.join(repoRoot, ".env"), quiet: true });
dotenv.config({ quiet: true });

const booleanFlag = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((val) => val === "true" || val === "1");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  POSTGRES_HOST: z.string().optional().default(""),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  POSTGRES_DB: z.string().optional().default(""),
  POSTGRES_USER: z.string().optional().default(""),
  POSTGRES_PASSWORD: z.string().optional().default(""),
  DATABASE_URL: z.string().optional().default(""),
  TEST_DATABASE_URL: z.string().optional().default(""),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(5000),
  DB_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(500).max(60_000).default(10_000),
  DOCKER_SOCKET_PATH: z.string().optional().default("/var/run/docker.sock"),
  DOCKER_ENABLED: z
    .enum(["true", "false", "1", "0", ""])
    .optional()
    .transform((val) => val !== "false" && val !== "0"),
  KUBE_ENABLED: booleanFlag,
  KUBE_NAMESPACE: z.string().default("cloudops"),
  PROMETHEUS_URL: z.string().optional().default(""),
  PROMETHEUS_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(4000),
  METRICS_PORT: z.coerce.number().int().min(0).max(65535).default(0),
  METRICS_INTERNAL_ONLY: booleanFlag,
  ARGOCD_SERVER_URL: z.string().optional().default(""),
  ARGOCD_TOKEN: z.string().optional().default(""),
  ARGOCD_INSECURE_TLS: booleanFlag,
  ARGOCD_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(4000),
  GITHUB_REPO: z.string().optional().default("Rev0nix/nexops"),
  GITHUB_TOKEN: z.string().optional().default(""),
  TERRAFORM_DIR: z.string().optional().default(""),
  TERRAFORM_BIN: z.string().optional().default("terraform"),
  LOCALSTACK_URL: z.string().optional().default(""),
  LOCALSTACK_TIMEOUT_MS: z.coerce.number().int().min(500).max(15_000).default(1500),
  AWS_REGION: z.string().optional().default(""),
  AWS_STS_ENABLED: booleanFlag,
  APP_VERSION: z.string().default(packageVersion)
});

export function resolveDatabaseUrl(data) {
  if (data.DATABASE_URL) {
    return data.DATABASE_URL;
  }
  if (
    data.POSTGRES_HOST &&
    data.POSTGRES_DB &&
    data.POSTGRES_USER &&
    data.POSTGRES_PASSWORD
  ) {
    const user = encodeURIComponent(data.POSTGRES_USER);
    const pass = encodeURIComponent(data.POSTGRES_PASSWORD);
    return `postgresql://${user}:${pass}@${data.POSTGRES_HOST}:${data.POSTGRES_PORT}/${data.POSTGRES_DB}`;
  }
  return "";
}

export function loadConfig(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const corsOrigins = data.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    ...data,
    effectiveDatabaseUrl: resolveDatabaseUrl(data),
    repoRoot,
    corsOrigins
  };
}

export const config = loadConfig();
