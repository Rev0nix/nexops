import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadConfig, resolveDatabaseUrl } from "../src/config/env.js";
import { getDockerOverview } from "../src/services/dockerService.js";
import { fetchGitHubPipelineRuns } from "../src/services/githubService.js";
import { getMonitoringStatus } from "../src/services/monitoringService.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("Docker Service Adapter", () => {
  it("returns disabled cleanly when DOCKER_ENABLED is false", async () => {
    const result = await getDockerOverview({ enabled: false, socketPath: "/var/run/docker.sock" });
    expect(result.status).toBe("disabled");
    expect(result.connected).toBe(false);
    expect(result.containers).toEqual([]);
    expect(result.images).toEqual([]);
  });

  it("returns unavailable when Docker socket file is missing", async () => {
    const result = await getDockerOverview({
      enabled: true,
      socketPath: "/tmp/nonexistent-nexops-docker.sock"
    });
    expect(result.status).toBe("unavailable");
    expect(result.connected).toBe(false);
    expect(result.reason).toContain("Docker socket not found");
  });

  it("maps live Docker engine info, containers, health status, and images from socket", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nexops-dock-"));
    const fakeSock = path.join(tmpDir, "docker.sock");
    fs.writeFileSync(fakeSock, "");

    try {
      const fetcher = async (_sock, reqPath) => {
        if (reqPath === "/info") {
          return {
            ServerVersion: "29.10.1",
            OperatingSystem: "Ubuntu 24.04",
            Architecture: "x86_64",
            Containers: 2,
            ContainersRunning: 1
          };
        }
        if (reqPath === "/containers/json?all=1") {
          return [
            {
              Id: "abcdef1234567890",
              Names: ["/cloudops-backend"],
              Image: "cloudops-backend:local",
              State: "running",
              Status: "Up 2 hours (healthy)",
              Created: 1765000000,
              Ports: [{ PrivatePort: 4000, PublicPort: 4000, Type: "tcp" }]
            },
            {
              Id: "fedcba6543210987",
              Names: ["/cloudops-migrate"],
              Image: "cloudops-backend:local",
              State: "exited",
              Status: "Exited (0) 2 hours ago",
              Created: 1764999900,
              Ports: []
            }
          ];
        }
        if (reqPath === "/images/json") {
          return [
            {
              Id: "sha256:1122334455667788",
              RepoTags: ["cloudops-backend:local"],
              Size: 150000000,
              Created: 1764990000
            }
          ];
        }
        throw new Error(`Unexpected path: ${reqPath}`);
      };

      const result = await getDockerOverview({
        enabled: true,
        socketPath: fakeSock,
        fetcher
      });

      expect(result.status).toBe("connected");
      expect(result.connected).toBe(true);
      expect(result.engine.serverVersion).toBe("29.10.1");
      expect(result.summary).toEqual({
        totalContainers: 2,
        runningContainers: 1,
        stoppedContainers: 1,
        totalImages: 1
      });
      expect(result.containers[0]).toMatchObject({
        id: "abcdef123456",
        name: "cloudops-backend",
        health: "healthy"
      });
      expect(result.containers[1].health).toBe("none");
      expect(result.images[0].id).toBe("112233445566");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("handles Docker Engine socket errors gracefully", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nexops-dock-err-"));
    const fakeSock = path.join(tmpDir, "docker.sock");
    fs.writeFileSync(fakeSock, "");

    try {
      const result = await getDockerOverview({
        enabled: true,
        socketPath: fakeSock,
        fetcher: async () => {
          throw new Error("socket permission denied");
        }
      });

      expect(result.status).toBe("unavailable");
      expect(result.connected).toBe(false);
      expect(result.reason).toContain("socket permission denied");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("GitHub Actions Service Adapter", () => {
  it("returns not_configured when repository is empty", async () => {
    const result = await fetchGitHubPipelineRuns({ repo: "" });
    expect(result.status).toBe("not_configured");
    expect(result.connected).toBe(false);
    expect(result.runs).toEqual([]);
  });

  it("maps GitHub workflow runs and handles 404 or network failures cleanly", async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        workflow_runs: [
          {
            id: 987654,
            name: "NexOps CI",
            head_branch: "main",
            head_sha: "635722ebeb3f3cd70a801c85ca0a7e9b5190c099",
            status: "completed",
            conclusion: "success",
            created_at: "2026-12-08T05:00:00Z",
            updated_at: "2026-12-08T05:05:00Z",
            html_url: "https://github.com/Rev0nix/nexops/actions/runs/987654"
          }
        ]
      })
    });

    const okResult = await fetchGitHubPipelineRuns({
      repo: "Rev0nix/nexops",
      allowInTest: true
    });
    expect(okResult.status).toBe("connected");
    expect(okResult.connected).toBe(true);
    expect(okResult.runs[0]).toMatchObject({
      id: "987654",
      name: "NexOps CI",
      branch: "main",
      commitSha: "635722e",
      conclusion: "success"
    });

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 404
    });

    const missingResult = await fetchGitHubPipelineRuns({
      repo: "Rev0nix/missing-repo",
      allowInTest: true
    });
    expect(missingResult.status).toBe("unavailable");
    expect(missingResult.reason).toContain("not yet published");

    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error("network timeout"));
    const errorResult = await fetchGitHubPipelineRuns({
      repo: "Rev0nix/nexops",
      allowInTest: true
    });
    expect(errorResult.status).toBe("unavailable");
    expect(errorResult.reason).toContain("network timeout");
  });
});

describe("Environment Config & Prometheus Error Resilience", () => {
  it("resolves database URLs and preserves safe security defaults", () => {
    const resolved = resolveDatabaseUrl({
      DATABASE_URL: "",
      POSTGRES_HOST: "localhost",
      POSTGRES_PORT: 5432,
      POSTGRES_DB: "cloudops",
      POSTGRES_USER: "cloudops_user",
      POSTGRES_PASSWORD: "p@ss/word#1"
    });
    expect(resolved).toBe(
      "postgresql://cloudops_user:p%40ss%2Fword%231@localhost:5432/cloudops"
    );

    const cfg = loadConfig({ NODE_ENV: "production" });
    expect(cfg.AWS_STS_ENABLED).toBe(false);
    expect(cfg.KUBE_ENABLED).toBe(false);
    expect(cfg.METRICS_INTERNAL_ONLY).toBe(false);
    expect(cfg.ARGOCD_INSECURE_TLS).toBe(false);
    expect(cfg.GITHUB_REPO).toBe("Rev0nix/nexops");
  });

  it("throws descriptive validation error on invalid environment config", () => {
    expect(() =>
      loadConfig({ NODE_ENV: "invalid_env", PORT: "99999" })
    ).toThrow(/Invalid environment configuration/);
  });

  it("returns unavailable cleanly when Prometheus API query throws", async () => {
    const status = await getMonitoringStatus({
      prometheusUrl: "http://localhost:9090",
      fetcher: async () => {
        throw new Error("ECONNREFUSED prometheus");
      }
    });
    expect(status.status).toBe("unavailable");
    expect(status.connected).toBe(false);
    expect(status.reason).toContain("ECONNREFUSED prometheus");
  });
});
