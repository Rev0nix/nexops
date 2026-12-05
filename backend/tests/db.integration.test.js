import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { config } from "../src/config/env.js";
import { getMigrationSummary, runMigrations } from "../src/db/migrator.js";
import {
  checkConnection,
  clearTestPool,
  createPool,
  setPoolForTesting,
  withTransaction
} from "../src/db/pool.js";

const { Pool } = pg;

function resolveTestDatabaseUrl() {
  if (config.TEST_DATABASE_URL) {
    return config.TEST_DATABASE_URL;
  }
  if (config.effectiveDatabaseUrl) {
    const parsed = new URL(config.effectiveDatabaseUrl);
    const dbName = parsed.pathname.replace(/^\//, "");
    parsed.pathname = dbName.endsWith("_test") ? `/${dbName}` : `/${dbName}_test`;
    return parsed.toString();
  }
  return "";
}

const TEST_DB_URL = resolveTestDatabaseUrl();

async function ensureIsolatedTestDatabase(targetUrl) {
  const parsed = new URL(targetUrl);
  const targetDb = parsed.pathname.replace(/^\//, "");

  if (!targetDb.endsWith("_test")) {
    throw new Error(
      `Refusing to run destructive integration tests against non-test database "${targetDb}"`
    );
  }

  const adminUrl = new URL(targetUrl);
  adminUrl.pathname = "/postgres";
  const adminPool = new Pool({ connectionString: adminUrl.toString() });

  try {
    const existsRes = await adminPool.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [targetDb]
    );
    if (existsRes.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${targetDb}"`);
    }
  } finally {
    await adminPool.end();
  }
}

const describeWithDb = TEST_DB_URL ? describe : describe.skip;

describeWithDb("PostgreSQL Integration Suite (Isolated Test DB)", () => {
  const app = createApp();
  let testPool;

  beforeAll(async () => {
    await ensureIsolatedTestDatabase(TEST_DB_URL);
    testPool = createPool(TEST_DB_URL);
    setPoolForTesting(testPool);
    await runMigrations(testPool);
  });

  beforeEach(async () => {
    setPoolForTesting(testPool);
    await testPool.query(
      "TRUNCATE TABLE pipeline_stages, pipeline_runs, deployments, activity_events, infra_resources, services RESTART IDENTITY CASCADE"
    );
  });

  afterAll(async () => {
    clearTestPool();
    if (testPool) {
      await testPool.end();
    }
  });

  it("verifies database connection and migration idempotency", async () => {
    const conn = await checkConnection();
    expect(conn.connected).toBe(true);
    expect(conn.databaseName.endsWith("_test")).toBe(true);

    const secondRun = await runMigrations(testPool);
    expect(secondRun.applied).toEqual([]);
    expect(secondRun.skipped.length).toBe(6);

    const summary = await getMigrationSummary(testPool);
    expect(summary.appliedCount).toBe(6);
    expect(summary.pendingCount).toBe(0);
  });

  it("GET /ready reports database ready when connected", async () => {
    const res = await request(app).get("/ready");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ready");
    expect(res.body.checks.database.connected).toBe(true);
    expect(res.body.checks.database.migrations.appliedCount).toBe(6);
  });

  it("creates and retrieves services and enforces unique constraint", async () => {
    const createRes = await request(app).post("/api/v1/services").send({
      name: "billing-api",
      environment: "staging",
      owner: "payments-team",
      repositoryUrl: "https://github.com/Rev0nix/cloudops-platform"
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.item.name).toBe("billing-api");

    const dupRes = await request(app).post("/api/v1/services").send({
      name: "billing-api",
      environment: "staging",
      owner: "payments-team"
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe("DUPLICATE_RECORD");

    const listRes = await request(app).get("/api/v1/services");
    expect(listRes.status).toBe(200);
    expect(listRes.body.pagination.total).toBe(1);
    expect(listRes.body.items[0].name).toBe("billing-api");
  });

  it("creates and retrieves deployments and enforces foreign-key constraints", async () => {
    const svcRes = await request(app).post("/api/v1/services").send({
      name: "gateway",
      environment: "production"
    });
    const serviceId = svcRes.body.item.id;

    const depRes = await request(app).post("/api/v1/deployments").send({
      serviceId,
      environment: "production",
      imageTag: "ghcr.io/rev0nix/gateway:1.0.0",
      commitSha: "abcdef12",
      status: "succeeded",
      triggeredBy: "Rev0nix"
    });
    expect(depRes.status).toBe(201);
    expect(depRes.body.item.serviceName).toBe("gateway");

    const missingServiceRes = await request(app).post("/api/v1/deployments").send({
      serviceId: "00000000-0000-0000-0000-000000000000",
      environment: "production",
      imageTag: "v1.0.0"
    });
    expect(missingServiceRes.status).toBe(404);
    expect(missingServiceRes.body.error.code).toBe("SERVICE_NOT_FOUND");

    await expect(
      testPool.query(
        "INSERT INTO deployments (service_id, environment, image_tag) VALUES ($1, $2, $3)",
        ["00000000-0000-0000-0000-000000000000", "production", "v1.0.0"]
      )
    ).rejects.toMatchObject({ code: "23503" });

    const listRes = await request(app).get("/api/v1/deployments");
    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.items[0].imageTag).toBe("ghcr.io/rev0nix/gateway:1.0.0");
  });

  it("creates pipeline runs with stages, infra resources, and persisted activity events", async () => {
    const pipeRes = await request(app)
      .post("/api/v1/pipelines")
      .send({
        pipelineName: "cloudops-ci",
        branch: "feature/phase-3-postgresql",
        commitSha: "1234567abcdef",
        triggerType: "push",
        status: "succeeded",
        stages: [
          { stageName: "lint", stageOrder: 1, status: "succeeded", durationMs: 900 },
          { stageName: "test", stageOrder: 2, status: "succeeded", durationMs: 2500 }
        ]
      });
    expect(pipeRes.status).toBe(201);
    expect(pipeRes.body.item.stages).toHaveLength(2);

    const infraRes = await request(app).post("/api/v1/infrastructure").send({
      resourceName: "cloudops_postgres_data",
      resourceType: "docker_volume",
      provider: "docker",
      environment: "development",
      status: "active",
      region: "local"
    });
    expect(infraRes.status).toBe(201);

    const pipesList = await request(app).get("/api/v1/pipelines");
    expect(pipesList.status).toBe(200);
    expect(pipesList.body.items[0].stages.map((s) => s.stageName)).toEqual([
      "lint",
      "test"
    ]);

    const activityRes = await request(app).get("/api/v1/activity");
    expect(activityRes.status).toBe(200);
    expect(activityRes.body.pagination.total).toBe(2);

    const overviewRes = await request(app).get("/api/v1/overview");
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.counts.pipelineRuns).toBe(1);
    expect(overviewRes.body.counts.infraResources).toBe(1);
  });

  it("rolls back failed transactions without partial writes", async () => {
    await expect(
      withTransaction(async (client) => {
        await client.query(
          "INSERT INTO services (name, environment, owner) VALUES ($1, $2, $3)",
          ["rollback-svc", "development", "tester"]
        );
        throw new Error("Simulated failure mid-transaction");
      })
    ).rejects.toThrow();

    const checkRes = await testPool.query(
      "SELECT COUNT(*)::int AS total FROM services WHERE name = $1",
      ["rollback-svc"]
    );
    expect(checkRes.rows[0].total).toBe(0);
  });

  it("supports pagination and validation errors", async () => {
    for (let i = 1; i <= 5; i += 1) {
      await request(app).post("/api/v1/services").send({
        name: `svc-${i}`,
        environment: "development"
      });
    }

    const pageRes = await request(app).get("/api/v1/services?limit=2&offset=1");
    expect(pageRes.status).toBe(200);
    expect(pageRes.body.items).toHaveLength(2);
    expect(pageRes.body.pagination).toEqual({ limit: 2, offset: 1, total: 5 });

    const invalidRes = await request(app).get("/api/v1/services?offset=-1");
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("returns 503 when database is unavailable", async () => {
    const unreachablePool = createPool(
      "postgresql://invalid:invalid@127.0.0.1:59999/cloudops_test"
    );
    setPoolForTesting(unreachablePool);

    const readyRes = await request(app).get("/ready");
    expect(readyRes.status).toBe(503);
    expect(readyRes.body.status).toBe("not_ready");

    const svcRes = await request(app).get("/api/v1/services");
    expect(svcRes.status).toBe(503);
    expect(svcRes.body.error.code).toBe("DATABASE_UNAVAILABLE");

    await unreachablePool.end();
  });
});
