import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import {
  getArgoCdApplication,
  getArgoCdStatus,
  listArgoCdApplications
} from "../src/services/argocdService.js";

const MOCK_APP = {
  metadata: {
    name: "nexops-demo",
    namespace: "argocd"
  },
  spec: {
    project: "nexops-demo",
    source: {
      repoURL: "https://github.com/Rev0nix/nexops",
      targetRevision: "main",
      path: "gitops/demo-app"
    },
    destination: {
      server: "https://kubernetes.default.svc",
      namespace: "nexops-gitops-demo"
    },
    syncPolicy: {
      automated: {
        prune: true,
        selfHeal: true
      }
    }
  },
  status: {
    sync: {
      status: "Synced",
      revision: "abc123def4567890"
    },
    health: {
      status: "Healthy"
    },
    reconciledAt: "2026-12-05T16:50:00Z",
    operationState: {
      phase: "Succeeded",
      message: "successfully synced (all tasks run)",
      finishedAt: "2026-12-05T16:49:55Z"
    },
    history: [
      {
        id: 0,
        revision: "abc123def4567890",
        deployStartedAt: "2026-12-05T16:49:40Z",
        deployedAt: "2026-12-05T16:49:55Z"
      }
    ],
    resources: [
      {
        group: "apps",
        version: "v1",
        kind: "Deployment",
        namespace: "nexops-gitops-demo",
        name: "nexops-demo-web",
        status: "Synced",
        health: { status: "Healthy" }
      },
      {
        group: "",
        version: "v1",
        kind: "Service",
        namespace: "nexops-gitops-demo",
        name: "nexops-demo-web",
        status: "Synced",
        health: { status: "Healthy" }
      }
    ],
    conditions: []
  }
};

describe("Argo CD Service Integration", () => {
  it("returns not_configured when ARGOCD_SERVER_URL is unset", async () => {
    const res = await getArgoCdStatus({ serverUrl: "" });
    expect(res.status).toBe("not_configured");
    expect(res.connected).toBe(false);
    expect(res.applicationCount).toBe(0);
  });

  it("maps status, applications, and single application details from mocked API", async () => {
    const mockFetcher = async (reqPath) => {
      if (reqPath === "/api/version") {
        return { Version: "v3.6.4+abcd123" };
      }
      if (reqPath === "/api/v1/applications") {
        return { items: [MOCK_APP] };
      }
      if (reqPath === "/api/v1/applications/nexops-demo") {
        return MOCK_APP;
      }
      throw new Error(`Unexpected path: ${reqPath}`);
    };

    const status = await getArgoCdStatus({
      serverUrl: "https://argocd-server.argocd.svc.cluster.local",
      fetcher: mockFetcher
    });
    expect(status.status).toBe("connected");
    expect(status.connected).toBe(true);
    expect(status.version).toBe("v3.6.4+abcd123");
    expect(status.applicationCount).toBe(1);
    expect(status.summary).toEqual({
      total: 1,
      synced: 1,
      outOfSync: 0,
      healthy: 1,
      degraded: 0
    });

    const list = await listArgoCdApplications({
      serverUrl: "https://argocd-server.argocd.svc.cluster.local",
      fetcher: mockFetcher
    });
    expect(list.applications).toHaveLength(1);
    expect(list.applications[0]).toMatchObject({
      name: "nexops-demo",
      project: "nexops-demo",
      syncStatus: "Synced",
      healthStatus: "Healthy",
      repoURL: "https://github.com/Rev0nix/nexops",
      targetRevision: "main",
      path: "gitops/demo-app",
      automatedSync: true,
      pruneEnabled: true,
      selfHealEnabled: true,
      resourcesCount: 2,
      historyCount: 1
    });

    const detail = await getArgoCdApplication("nexops-demo", {
      serverUrl: "https://argocd-server.argocd.svc.cluster.local",
      fetcher: mockFetcher
    });
    expect(detail.application.resources).toHaveLength(2);
    expect(detail.application.history[0].revision).toBe("abc123def4567890");
  });

  it("returns unavailable cleanly when Argo CD API times out or errors", async () => {
    const list = await listArgoCdApplications({
      serverUrl: "https://argocd-server.argocd.svc.cluster.local",
      fetcher: async () => {
        throw new Error("Argo CD API request timed out after 4000ms");
      }
    });
    expect(list.status).toBe("unavailable");
    expect(list.connected).toBe(false);
    expect(list.applications).toEqual([]);
    expect(list.reason).toContain("timed out");
  });

  it("rejects invalid application names with 400 AppError", async () => {
    await expect(
      getArgoCdApplication("../secret", {
        serverUrl: "https://argocd-server.argocd.svc.cluster.local",
        fetcher: async () => MOCK_APP
      })
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_ARGOCD_APP_NAME" });
  });
});

describe("Argo CD HTTP Routes (/api/v1/argocd)", () => {
  const app = createApp();

  it("GET /api/v1/argocd/status returns safe status payload without exposing tokens", async () => {
    const res = await request(app).get("/api/v1/argocd/status");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("status");
    expect(res.body).toHaveProperty("connected");
    expect(JSON.stringify(res.body)).not.toContain("ARGOCD_TOKEN");
  });

  it("GET /api/v1/argocd/applications returns structured applications payload", async () => {
    const res = await request(app).get("/api/v1/argocd/applications");
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.body.applications)).toBe(true);
    expect(res.body).toHaveProperty("summary");
  });

  it("GET /api/v1/argocd/applications/:name rejects invalid app name with 400", async () => {
    const res = await request(app).get("/api/v1/argocd/applications/Bad_Name!");
    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe("INVALID_ARGOCD_APP_NAME");
  });
});
