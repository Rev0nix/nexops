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

  it("returns 400 VALIDATION_ERROR when deployment lacks both serviceId and serviceName", async () => {
    const res = await request(app)
      .post("/api/v1/deployments")
      .send({ environment: "staging", imageTag: "v1.0.0" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 VALIDATION_ERROR when pipeline commitSha is shorter than 7 characters", async () => {
    const res = await request(app)
      .post("/api/v1/pipelines")
      .send({ pipelineName: "nexops-ci", branch: "main", commitSha: "abc" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 400 VALIDATION_ERROR with issue details for invalid service repositoryUrl and infra provider", async () => {
    const badService = await request(app)
      .post("/api/v1/services")
      .send({ name: "auth-api", repositoryUrl: "not-a-valid-url" });
    expect(badService.status).toBe(400);
    expect(badService.body.error.code).toBe("VALIDATION_ERROR");
    expect(badService.body.error.details[0].path).toBe("repositoryUrl");

    const badInfra = await request(app)
      .post("/api/v1/infrastructure")
      .send({ resourceName: "vpc-dev", resourceType: "aws_vpc", provider: "unknown" });
    expect(badInfra.status).toBe(400);
    expect(badInfra.body.error.code).toBe("VALIDATION_ERROR");
    expect(badInfra.body.error.details[0].path).toBe("provider");
  });

  it("validates infrastructure metadata record entries under Zod 4 schema", async () => {
    const mockClient = {
      query: async (sql, params = []) => {
        if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
          return { rows: [] };
        }
        if (sql.includes("INSERT INTO infra_resources")) {
          return {
            rows: [
              {
                id: "infra-1",
                resourceName: params[0],
                resourceType: params[1],
                provider: params[2],
                environment: params[3],
                status: params[4],
                region: params[5],
                metadata: JSON.parse(params[6]),
                createdAt: "2026-12-08T06:00:00Z",
                updatedAt: "2026-12-08T06:00:00Z"
              }
            ]
          };
        }
        return { rows: [] };
      },
      release: () => {}
    };
    setPoolForTesting({
      connect: async () => mockClient,
      query: mockClient.query
    });

    const res = await request(app)
      .post("/api/v1/infrastructure")
      .send({
        resourceName: "nexops-vpc",
        resourceType: "aws_vpc",
        provider: "terraform",
        region: "us-east-1",
        metadata: { cidr: "10.0.0.0/16", simulated: true }
      });

    expect(res.status).toBe(201);
    expect(res.body.item.metadata).toEqual({ cidr: "10.0.0.0/16", simulated: true });
  });
});
