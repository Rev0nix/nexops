import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const app = createApp();

describe("API v1 Routes", () => {
  it("GET /api/v1/overview returns live runtime and integration status without fake records", async () => {
    const res = await request(app).get("/api/v1/overview");
    expect(res.status).toBe(200);
    expect(res.body.storage.status).toBe("not_configured");
    expect(res.body.counts.services).toBeNull();
    expect(res.body.recentDeployments).toEqual([]);
    expect(res.body.integrations).toHaveProperty("database");
    expect(res.body.integrations).toHaveProperty("docker");
    expect(res.body.integrations).toHaveProperty("kubernetes");
  });

  it("GET /api/v1/services returns empty items with honest DB status", async () => {
    const res = await request(app).get("/api/v1/services?limit=10");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.filters.limit).toBe(10);
    expect(res.body.storage.phase).toBe(3);
  });

  it("GET /api/v1/pipelines returns integration metadata", async () => {
    const res = await request(app).get("/api/v1/pipelines");
    expect(res.status).toBe(200);
    expect(res.body.storage.status).toBe("not_configured");
    expect(res.body.githubActions).toHaveProperty("repo");
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it("GET /api/v1/deployments returns empty items with DB status", async () => {
    const res = await request(app).get("/api/v1/deployments");
    expect(res.status).toBe(200);
    expect(res.body.items).toEqual([]);
    expect(res.body.storage.status).toBe("not_configured");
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

  it("GET /api/v1/infrastructure reports Terraform/AWS unconfigured state", async () => {
    const res = await request(app).get("/api/v1/infrastructure");
    expect(res.status).toBe(200);
    expect(res.body.terraform.status).toBe("not_initialized");
    expect(res.body.aws.status).toBe("not_configured");
    expect(res.body.resources).toEqual([]);
  });

  it("GET /api/v1/activity returns empty items with filter echo", async () => {
    const res = await request(app).get("/api/v1/activity?category=deployment&limit=15");
    expect(res.status).toBe(200);
    expect(res.body.filters).toEqual({ category: "deployment", limit: 15 });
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
