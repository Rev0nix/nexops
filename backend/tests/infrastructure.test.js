import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { clearTestPool, setPoolForTesting } from "../src/db/pool.js";
import {
  checkLocalStackStatus,
  getInfrastructureStatus,
  inspectSanitizedPlanSummary,
  inspectTerraformCli,
  resolveTerraformDir
} from "../src/services/infrastructureService.js";

const tempDirs = [];

function makeTempTerraformDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexops-tf-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  clearTestPool();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Infrastructure & Terraform Service (Phase 9)", () => {
  it("reports modules, CLI version, LocalStack health, and sanitized plan summary", async () => {
    const tfDir = makeTempTerraformDir();
    for (const mod of ["networking", "ecr", "iam", "compute"]) {
      const modDir = path.join(tfDir, "modules", mod);
      fs.mkdirSync(modDir, { recursive: true });
      fs.writeFileSync(path.join(modDir, "main.tf"), "# module");
    }
    fs.mkdirSync(path.join(tfDir, "environments", "dev"), { recursive: true });
    fs.writeFileSync(path.join(tfDir, "environments", "dev", "main.tf"), "# dev");

    const lsDir = path.join(tfDir, "environments", "localstack");
    fs.mkdirSync(lsDir, { recursive: true });
    fs.writeFileSync(path.join(lsDir, "main.tf"), "# localstack");
    fs.writeFileSync(
      path.join(lsDir, "plan-summary.json"),
      JSON.stringify({
        status: "available",
        environment: "localstack",
        target: "LocalStack Community",
        endpoint: "http://localhost:4566",
        generatedAt: "2026-12-08T05:18:41Z",
        terraformVersion: "1.17.3",
        skippedModules: ["ecr"],
        counts: { add: 23, change: 0, destroy: 0, total: 23 },
        resources: [
          {
            address: "module.networking.aws_vpc.main",
            module: "networking",
            type: "aws_vpc",
            name: "main",
            actions: ["create"]
          }
        ]
      })
    );

    const status = await getInfrastructureStatus({
      terraformDir: tfDir,
      localstackUrl: "http://127.0.0.1:4566",
      execTerraformVersion: async () => ({ available: true, version: "1.17.3" }),
      fetcher: async () => ({
        edition: "community",
        version: "4.4.0",
        services: { ec2: "available", iam: "available", ecr: "disabled" }
      })
    });

    expect(status.terraform.status).toBe("configured");
    expect(status.terraform.cliAvailable).toBe(true);
    expect(status.terraform.version).toBe("1.17.3");
    expect(status.terraform.modules.map((m) => m.name)).toEqual([
      "networking",
      "ecr",
      "iam",
      "compute"
    ]);
    expect(status.terraform.modules.find((m) => m.name === "ecr").localstackSupported).toBe(false);
    expect(status.terraform.planSummary.status).toBe("available");
    expect(status.terraform.planSummary.counts).toEqual({
      add: 23,
      change: 0,
      destroy: 0,
      total: 23
    });
    expect(status.localstack.status).toBe("available");
    expect(status.localstack.connected).toBe(true);
    expect(status.localstack.ecrSupported).toBe(false);
    expect(status.localstack.services).toEqual({ ec2: "available", iam: "available" });
    expect(status.aws.status).toBe("not_configured");
    expect(status.aws.provisioningAllowed).toBe(false);
    expect(status.aws.stsCheckEnabled).toBe(false);
  });

  it("handles unavailable Terraform CLI and missing terraform directory cleanly", async () => {
    const missingDir = path.join(os.tmpdir(), "nexops-does-not-exist-99999");
    const cli = await inspectTerraformCli({
      execTerraformVersion: async () => {
        throw new Error("spawn terraform ENOENT");
      }
    });
    expect(cli.status).toBe("unavailable");
    expect(cli.available).toBe(false);
    expect(cli.reason).toContain("ENOENT");

    const status = await getInfrastructureStatus({
      terraformDir: missingDir,
      execTerraformVersion: async () => ({ available: false, reason: "Not installed" })
    });
    expect(status.terraform.status).toBe("not_initialized");
    expect(status.terraform.configFilesCount).toBe(0);
    expect(status.terraform.planSummary.status).toBe("not_generated");
  });

  it("handles unconfigured and unreachable LocalStack gracefully", async () => {
    const unconfigured = await checkLocalStackStatus({ localstackUrl: "" });
    expect(unconfigured.status).toBe("not_configured");
    expect(unconfigured.connected).toBe(false);

    const invalid = await checkLocalStackStatus({ localstackUrl: "ftp://invalid" });
    expect(invalid.status).toBe("unavailable");

    const unreachable = await checkLocalStackStatus({
      localstackUrl: "http://127.0.0.1:4566",
      fetcher: async () => {
        throw new Error("ECONNREFUSED");
      }
    });
    expect(unreachable.status).toBe("unavailable");
    expect(unreachable.connected).toBe(false);
    expect(unreachable.reason).toContain("ECONNREFUSED");
  });

  it("rejects malformed or secret-containing plan summaries and never exposes raw state", () => {
    const tfDir = makeTempTerraformDir();
    const lsDir = path.join(tfDir, "environments", "localstack");
    fs.mkdirSync(lsDir, { recursive: true });

    // Missing plan summary
    expect(inspectSanitizedPlanSummary(tfDir, "localstack").status).toBe("not_generated");

    // Malformed JSON
    fs.writeFileSync(path.join(lsDir, "plan-summary.json"), "{not-valid-json");
    const malformed = inspectSanitizedPlanSummary(tfDir, "localstack");
    expect(malformed.status).toBe("unavailable");
    expect(malformed.reason).toContain("Invalid JSON");

    // Raw state / sensitive fields must be rejected
    fs.writeFileSync(
      path.join(lsDir, "plan-summary.json"),
      JSON.stringify({
        status: "available",
        environment: "localstack",
        target: "LocalStack Community",
        generatedAt: "2026-12-08T05:18:41Z",
        aws_secret_access_key: "must-never-leak",
        prior_state: { values: {} },
        counts: { add: 1, change: 0, destroy: 0, total: 1 },
        resources: []
      })
    );
    const rejected = inspectSanitizedPlanSummary(tfDir, "localstack");
    expect(rejected.status).toBe("unavailable");
    expect(rejected.reason).toContain("rejected");
    expect(JSON.stringify(rejected)).not.toContain("must-never-leak");
  });

  it("serves GET /api/v1/infrastructure with PostgreSQL records and never exposes raw tfstate", async () => {
    setPoolForTesting({
      query: async (sql) => {
        if (sql.includes("COUNT(*)::int AS total")) {
          return { rows: [{ total: 1 }] };
        }
        return {
          rows: [
            {
              id: "infra-1",
              resourceName: "nexops-ls-vpc",
              resourceType: "aws_vpc",
              provider: "terraform",
              environment: "development",
              status: "planned",
              region: "us-east-1",
              metadata: {},
              createdAt: "2026-12-08T05:00:00.000Z",
              updatedAt: "2026-12-08T05:00:00.000Z"
            }
          ]
        };
      }
    });

    const app = createApp();
    const res = await request(app).get("/api/v1/infrastructure");
    expect(res.status).toBe(200);
    expect(res.body.storage.connected).toBe(true);
    expect(res.body.resources).toHaveLength(1);
    expect(res.body.resources[0].resourceName).toBe("nexops-ls-vpc");
    expect(res.body.terraform.modules).toHaveLength(4);
    expect(res.body.aws.provisioningAllowed).toBe(false);
    expect(res.body).not.toHaveProperty("rawState");
  });

  it("blocks path traversal and symlinked plan summaries while resolving TERRAFORM_DIR safely", () => {
    const tfDir = makeTempTerraformDir();
    const lsDir = path.join(tfDir, "environments", "localstack");
    fs.mkdirSync(lsDir, { recursive: true });
    fs.mkdirSync(path.join(tfDir, ".terraform"), { recursive: true });
    fs.writeFileSync(path.join(tfDir, ".terraform", "ignored.tf"), "# hidden dir");
    fs.writeFileSync(path.join(tfDir, "terraform.tfstate"), '{"secret_leak":"never-read"}');
    fs.writeFileSync(path.join(tfDir, "secret.tfvars"), 'db_password = "never-read"');

    const outsideSecret = path.join(tfDir, "secret-outside.json");
    fs.writeFileSync(outsideSecret, JSON.stringify({ token: "never-expose" }));
    fs.symlinkSync(outsideSecret, path.join(lsDir, "plan-summary.json"));

    expect(inspectSanitizedPlanSummary(tfDir, "../dev").status).toBe("unavailable");
    expect(inspectSanitizedPlanSummary(tfDir, "../../etc").status).toBe("unavailable");
    const symlinkRes = inspectSanitizedPlanSummary(tfDir, "localstack");
    expect(symlinkRes.status).toBe("unavailable");
    expect(symlinkRes.reason).toContain("Symlinked");

    expect(() => resolveTerraformDir({ terraformDir: "/app/terraform\0evil" })).toThrow(
      /Invalid TERRAFORM_DIR/
    );
    expect(resolveTerraformDir({ terraformDir: tfDir })).toBe(path.resolve(tfDir));
  });

  it("reads packaged Terraform definitions without Terraform CLI and excludes sensitive files", async () => {
    const tfDir = makeTempTerraformDir();
    for (const mod of ["networking", "ecr", "iam", "compute"]) {
      const modDir = path.join(tfDir, "modules", mod);
      fs.mkdirSync(modDir, { recursive: true });
      fs.writeFileSync(path.join(modDir, "main.tf"), "# module");
    }
    fs.mkdirSync(path.join(tfDir, "environments", "dev"), { recursive: true });
    fs.writeFileSync(path.join(tfDir, "environments", "dev", "main.tf"), "# dev");
    fs.mkdirSync(path.join(tfDir, "environments", "localstack"), { recursive: true });
    fs.writeFileSync(path.join(tfDir, "environments", "localstack", "main.tf"), "# ls");
    fs.writeFileSync(path.join(tfDir, "terraform.tfstate"), '{"resources":[{"secret":"nope"}]}');
    fs.writeFileSync(path.join(tfDir, ".env"), "AWS_SECRET_ACCESS_KEY=nope");

    const status = await getInfrastructureStatus({
      terraformDir: tfDir,
      execTerraformVersion: async () => ({ available: false, reason: "Terraform CLI absent" })
    });

    expect(status.terraform.status).toBe("configured");
    expect(status.terraform.cliAvailable).toBe(false);
    expect(status.terraform.configFilesCount).toBe(6);
    expect(status.terraform.planSummary.status).toBe("not_generated");
    expect(status.aws.provisioningAllowed).toBe(false);
    expect(JSON.stringify(status)).not.toContain("nope");
  });

  it("packages non-sensitive Terraform files safely in backend Dockerfile and .dockerignore", () => {
    const repoRoot = path.resolve(process.cwd(), "..");
    const dockerfile = fs.readFileSync(path.join(repoRoot, "backend", "Dockerfile"), "utf8");
    const dockerignore = fs.readFileSync(path.join(repoRoot, ".dockerignore"), "utf8");

    expect(dockerfile).toContain("TERRAFORM_DIR=/app/terraform");
    expect(dockerfile).toContain("COPY --chown=node:node terraform/modules ./terraform/modules");
    expect(dockerfile).toContain("terraform/environments/dev/*.tf");
    expect(dockerfile).toContain("terraform/environments/localstack/*.tf");
    expect(dockerignore).toContain("**/.terraform");
    expect(dockerignore).toContain("**/*.tfstate");
    expect(dockerignore).toContain("**/*.tfvars");
    expect(dockerignore).toContain(".env");
  });
});
