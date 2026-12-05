import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const app = createApp();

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

  it("returns 503 DATABASE_NOT_CONFIGURED for valid POST /api/v1/services in Phase 2", async () => {
    const res = await request(app)
      .post("/api/v1/services")
      .send({ name: "payments-api", environment: "staging", owner: "sre" });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("DATABASE_NOT_CONFIGURED");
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
