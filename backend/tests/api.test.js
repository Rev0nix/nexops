import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { clearTestPool, setPoolForTesting } from "../src/db/pool.js";

const app = createApp();

function createMockDbPool() {
  return {
    query: async (sql) => {
      if (sql.includes("current_database")) {
        return { rows: [{ ok: 1, database_name: "cloudops_mock" }] };
      }
      if (sql.includes("to_regclass")) {
        return { rows: [{ table_name: "schema_migrations" }] };
      }
      if (sql.includes("COUNT(*)::int AS total")) {
        return { rows: [{ total: 0 }] };
      }
      if (sql.includes("AS \"pipelineRuns\"")) {
        return {
          rows: [{ services: 0, deployments: 0, pipelineRuns: 0, infraResources: 0 }]
        };
      }
      return { rows: [] };
    }
  };
}

beforeEach(() => {
  setPoolForTesting(createMockDbPool());
});

afterEach(() => {
  clearTestPool();
});

describe("API v1 Routes (Unit Contract)", () => {
  it("GET /api/v1/overview returns live runtime, counts, and integration status", async () => {
    const res = await request(app).get("/api/v1/overview");
    expect(res.status).toBe(200);
    expect(res.body.storage.status).toBe("up");
    expect(res.body.counts.services).toBe(0);
    expect(res.body.recentDeployments).toEqual([]);
    expect(res.body.integrations).toHaveProperty("database");
    expect(res.body.integrations).toHaveProperty("docker");
    expect(res.body.integrations).toHaveProperty("kubernetes");
  });

  it("GET /api/v1/services returns paginated items with DB status", async () => {
    const res = await request(app).get("/api/v1/services?limit=10&offset=0");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.pagination).toEqual({ limit: 10, offset: 0, total: 0 });
    expect(res.body.storage.connected).toBe(true);
  });

  it("GET /api/v1/pipelines returns persisted runs and integration metadata", async () => {
    const res = await request(app).get("/api/v1/pipelines");
    expect(res.status).toBe(200);
    expect(res.body.storage.connected).toBe(true);
    expect(res.body.githubActions).toHaveProperty("repo");
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it("GET /api/v1/deployments returns paginated items with DB status", async () => {
    const res = await request(app).get("/api/v1/deployments");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.storage.connected).toBe(true);
  });

  it("GET /api/v1/docker returns live Docker state or explicit unavailable reason", async () => {
    const res = await request(app).get("/api/v1/docker");
    expect(res.status).toBe(200);
    expect(["connected", "unavailable", "disabled"]).toContain(res.body.status);
    expect(Array.isArray(res.body.containers)).toBe(true);
    expect(Array.isArray(res.body.images)).toBe(true);
  });

  it("GET /api/v1/kubernetes returns not_connected when cluster is absent", async () => {
    const res = await request(app).get("/api/v1/kubernetes");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("not_connected");
    expect(res.body.connected).toBe(false);
    expect(res.body.pods).toEqual([]);
  });

  it("GET /api/v1/monitoring returns real process, host, and HTTP metrics", async () => {
    const res = await request(app).get("/api/v1/monitoring");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.process.rssBytes).toBeGreaterThan(0);
    expect(res.body.host.cpuCount).toBeGreaterThan(0);
    expect(res.body.prometheus.status).toBe("not_configured");
  });

  it("GET /api/v1/infrastructure reports Terraform modules, AWS guardrails, and DB resources", async () => {
    const res = await request(app).get("/api/v1/infrastructure");
    expect(res.status).toBe(200);
    expect(res.body.terraform.status).toBe("configured");
    expect(res.body.terraform.modules).toHaveLength(5);
    expect(res.body.terraform.modules.map((m) => m.name)).toContain("s3-backup");
    expect(res.body.aws.status).toBe("not_configured");
    expect(res.body.aws.provisioningAllowed).toBe(false);
    expect(res.body.resources).toEqual([]);
  });

  it("GET /api/v1/activity returns items with filter echo", async () => {
    const res = await request(app).get("/api/v1/activity?category=deployment&limit=15");
    expect(res.status).toBe(200);
    expect(res.body.filters).toMatchObject({ category: "deployment", limit: 15 });
    expect(res.body.items).toEqual([]);
  });

  it("GET /api/v1/integrations lists all platform integrations", async () => {
    const res = await request(app).get("/api/v1/integrations");
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.integrations)).toEqual([
      "database",
      "docker",
      "kubernetes",
      "prometheus",
      "githubActions",
      "terraform",
      "aws",
      "argocd"
    ]);
  });
});
