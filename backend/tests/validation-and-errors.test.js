import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { clearTestPool, setPoolForTesting } from "../src/db/pool.js";

const app = createApp();

afterEach(() => {
  clearTestPool();
});

describe("Validation and Centralized Error Handling", () => {
  it("returns 400 VALIDATION_ERROR for invalid query params on /api/v1/services", async () => {
    const res = await request(app).get("/api/v1/services?limit=9999");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(Array.isArray(res.body.error.details)).toBe(true);
  });

  it("returns 400 VALIDATION_ERROR for invalid POST /api/v1/services body", async () => {
    const res = await request(app)
      .post("/api/v1/services")
      .send({ name: "Invalid Name!" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 503 DATABASE_UNAVAILABLE when database connection refuses queries", async () => {
    setPoolForTesting({
      query: async () => {
        const err = new Error("connect ECONNREFUSED 127.0.0.1:5432");
        err.code = "ECONNREFUSED";
        throw err;
      },
      connect: async () => {
        const err = new Error("connect ECONNREFUSED 127.0.0.1:5432");
        err.code = "ECONNREFUSED";
        throw err;
      }
    });

    const res = await request(app)
      .post("/api/v1/services")
      .send({ name: "payments-api", environment: "staging", owner: "sre" });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(res.body.error.message).not.toContain("127.0.0.1");
  });

  it("returns 400 INVALID_JSON on malformed JSON payload", async () => {
    const res = await request(app)
      .post("/api/v1/services")
      .set("Content-Type", "application/json")
      .send("{ bad-json");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("returns 404 NOT_FOUND for unknown routes", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("returns 403 CORS_FORBIDDEN for disallowed Origin header", async () => {
    const res = await request(app)
      .get("/api/v1/overview")
      .set("Origin", "https://malicious.example.com");
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CORS_FORBIDDEN");
  });
});
