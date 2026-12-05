import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "../../..");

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
  DATABASE_URL: z.string().optional().default(""),
  DOCKER_SOCKET_PATH: z.string().optional().default("/var/run/docker.sock"),
  DOCKER_ENABLED: z
    .enum(["true", "false", "1", "0", ""])
    .optional()
    .transform((val) => val !== "false" && val !== "0"),
  KUBE_ENABLED: booleanFlag,
  KUBE_NAMESPACE: z.string().default("cloudops"),
  PROMETHEUS_URL: z.string().optional().default(""),
  ARGOCD_SERVER_URL: z.string().optional().default(""),
  ARGOCD_TOKEN: z.string().optional().default(""),
  GITHUB_REPO: z.string().optional().default("Rev0nix/cloudops-platform"),
  GITHUB_TOKEN: z.string().optional().default(""),
  AWS_REGION: z.string().optional().default(""),
  APP_VERSION: z.string().default("0.2.0")
});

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
    repoRoot,
    corsOrigins
  };
}

export const config = loadConfig();
