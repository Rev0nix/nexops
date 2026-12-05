import fs from "node:fs";
import path from "node:path";
import { config } from "../config/env.js";

function findFilesByExtension(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".terraform") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFilesByExtension(fullPath, ext));
    } else if (entry.name.endsWith(ext)) {
      results.push(path.relative(config.repoRoot, fullPath));
    }
  }
  return results;
}

export function getInfrastructureStatus() {
  const terraformDir = path.join(config.repoRoot, "terraform");
  const tfFiles = findFilesByExtension(terraformDir, ".tf");
  const tfStateFiles = findFilesByExtension(terraformDir, ".tfstate");

  const hasAwsRegion = Boolean(config.AWS_REGION);
  const hasAwsCreds = Boolean(
    process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_PROFILE ||
      process.env.AWS_WEB_IDENTITY_TOKEN_FILE
  );

  return {
    environment: config.NODE_ENV,
    terraform: {
      status: tfFiles.length > 0 ? "configured" : "not_initialized",
      phase: 9,
      configFilesCount: tfFiles.length,
      stateFilesCount: tfStateFiles.length,
      message:
        tfFiles.length === 0
          ? "Terraform AWS modules are scheduled for Phase 9."
          : "Terraform configuration detected."
    },
    aws: {
      status: hasAwsRegion && hasAwsCreds ? "configured" : "not_configured",
      connected: false,
      region: config.AWS_REGION || null,
      credentialsPresent: hasAwsCreds,
      message:
        hasAwsRegion && hasAwsCreds
          ? "AWS environment variables detected; live provisioning remains disabled until explicit approval."
          : "AWS credentials/region are not configured. AWS deployment is optional and scheduled for Phase 9."
    },
    argocd: {
      status: config.ARGOCD_SERVER_URL ? "configured" : "not_configured",
      connected: false,
      serverUrl: config.ARGOCD_SERVER_URL || null,
      phase: 10,
      message: config.ARGOCD_SERVER_URL
        ? "Argo CD URL configured."
        : "Argo CD GitOps integration is scheduled for Phase 10."
    },
    resources: []
  };
}
