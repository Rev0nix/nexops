import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const app = createApp();

describe("Core Health, Readiness & Metrics Endpoints", () => {
  it("GET /health returns 200 with service status", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("cloudops-backend");
    expect(typeof res.body.uptimeSeconds).toBe("number");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("GET /ready returns 200 and reports Phase 3 database status honestly", async () => {
    const res = await request(app).get("/ready");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ready");
    expect(res.body.checks.api.status).toBe("up");
    expect(res.body.checks.database.status).toBe("not_configured");
    expect(res.body.checks.database.phase).toBe(3);
  });

  it("GET /metrics returns Prometheus text exposition format", async () => {
    await request(app).get("/health");
    const res = await request(app).get("/metrics");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/plain");
    expect(res.text).toContain("cloudops_http_requests_total");
    expect(res.text).toContain("cloudops_process_");
  });
});
