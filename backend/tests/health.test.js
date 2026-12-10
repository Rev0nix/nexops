import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { clearTestPool, setPoolForTesting } from "../src/db/pool.js";

const app = createApp();

afterEach(() => {
  clearTestPool();
});

describe("Core Health, Readiness & Metrics Endpoints", () => {
  it("GET /health returns 200 with service status", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("nexops-backend");
    expect(res.body.version).toBe("0.6.0");
    expect(typeof res.body.uptimeSeconds).toBe("number");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("GET /ready returns 503 when database pool is unavailable", async () => {
    setPoolForTesting({
      query: async () => {
        const err = new Error("connect ECONNREFUSED");
        err.code = "ECONNREFUSED";
        throw err;
      }
    });

    const res = await request(app).get("/ready");
    expect(res.status).toBe(503);
    expect(res.body.status).toBe("not_ready");
    expect(res.body.checks.api.status).toBe("up");
    expect(res.body.checks.database.connected).toBe(false);
    expect(res.body.checks.database.status).toBe("unavailable");
  });

  it("GET /ready returns 200 when database pool is connected", async () => {
    setPoolForTesting({
      query: async (sql) => {
        if (sql.includes("current_database")) {
          return { rows: [{ ok: 1, database_name: "cloudops_unit" }] };
        }
        if (sql.includes("to_regclass")) {
          return { rows: [{ table_name: "schema_migrations" }] };
        }
        return { rows: [] };
      }
    });

    const res = await request(app).get("/ready");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ready");
    expect(res.body.checks.database.connected).toBe(true);
    expect(res.body.checks.database.status).toBe("up");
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
