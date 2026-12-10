import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/App.jsx";
import { api } from "../src/api/endpoints.js";

function mockStandardApi(overrides = {}) {
  vi.spyOn(api, "getHealth").mockResolvedValue({
    status: "ok",
    service: "nexops-backend",
    version: "0.6.0",
    environment: "test",
    uptimeSeconds: 42
  });
  vi.spyOn(api, "getReady").mockResolvedValue({
    status: "ready",
    mode: "postgresql",
    checks: {
      api: { status: "up", connected: true },
      database: { status: "up", connected: true, databaseName: "cloudops" }
    }
  });
  vi.spyOn(api, "getOverview").mockResolvedValue({
    storage: { status: "up", configured: true, connected: true, databaseName: "cloudops" },
    counts: {
      services: 1,
      deployments: 1,
      pipelineRuns: 1,
      infraResources: 0,
      dockerContainersRunning: 2,
      kubernetesPods: null
    },
    runtime: { uptimeSeconds: 42, httpRequestsTotal: 5, httpErrorRatePercent: 0 },
    recentDeployments: [
      {
        id: "dep-1",
        serviceName: "cloudops-api",
        environment: "development",
        imageTag: "v0.3.0",
        status: "succeeded",
        triggeredBy: "Rev0nix"
      }
    ],
    recentActivity: [
      {
        id: "act-1",
        title: "Service registered: cloudops-api",
        message: "Registered service cloudops-api",
        createdAt: "2026-12-05T12:00:00.000Z"
      }
    ],
    integrations: {
      database: { name: "PostgreSQL", status: "up", connected: true, phase: 3, databaseName: "cloudops", message: "Connected to PostgreSQL" },
      docker: { name: "Docker Engine", status: "connected", phase: 4, message: "Connected" },
      kubernetes: { name: "Kubernetes", status: "not_connected", phase: 6, message: "Not connected" }
    }
  });
  vi.spyOn(api, "getServices").mockResolvedValue({
    storage: { status: "up", connected: true },
    items: [{ id: "svc-1", name: "cloudops-api", environment: "development" }]
  });
  vi.spyOn(api, "createService").mockResolvedValue({
    item: { id: "svc-2", name: "worker-api", environment: "development" }
  });
  vi.spyOn(api, "getPipelines").mockResolvedValue({
    storage: { status: "up", connected: true },
    githubActions: { status: "unavailable", connected: false, repo: "Rev0nix/nexops", reason: "Not published yet" },
    items: []
  });
  vi.spyOn(api, "getDocker").mockResolvedValue({
    status: "connected",
    connected: true,
    engine: { serverVersion: "29.10.1", operatingSystem: "Ubuntu 24.04", architecture: "x86_64" },
    summary: { totalContainers: 1, runningContainers: 1, stoppedContainers: 0, totalImages: 1 },
    containers: [
      { id: "abc123def456", name: "cloudops-postgres", image: "postgres:16-alpine", state: "running", health: "healthy", status: "Up 2 hours (healthy)" }
    ],
    images: [{ id: "img123456789", tags: ["postgres:16-alpine"], sizeBytes: 250000000 }]
  });
  vi.spyOn(api, "getKubernetes").mockResolvedValue({
    status: "not_connected",
    connected: false,
    namespace: "cloudops",
    reason: "Cluster not connected",
    summary: { nodes: 0, namespaces: 0, pods: 0, deployments: 0, services: 0 },
    pods: []
  });
  vi.spyOn(api, "getArgoCdStatus").mockResolvedValue({
    status: "not_configured",
    connected: false,
    version: null,
    applicationCount: 0,
    summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
    reason: "ARGOCD_SERVER_URL is not configured."
  });
  vi.spyOn(api, "getArgoCdApplications").mockResolvedValue({
    status: "not_configured",
    connected: false,
    serverUrl: null,
    version: null,
    summary: { total: 0, synced: 0, outOfSync: 0, healthy: 0, degraded: 0 },
    applications: [],
    reason: "ARGOCD_SERVER_URL is not configured."
  });
  vi.spyOn(api, "getArgoCdApplication").mockResolvedValue({
    status: "connected",
    connected: true,
    application: {
      name: "nexops-demo",
      project: "nexops-demo",
      syncStatus: "Synced",
      healthStatus: "Healthy",
      repoURL: "https://github.com/Rev0nix/nexops",
      targetRevision: "main",
      path: "gitops/demo-app",
      revision: "abc123def",
      destination: { server: "https://kubernetes.default.svc", namespace: "nexops-gitops-demo" },
      automatedSync: true,
      pruneEnabled: true,
      selfHealEnabled: true,
      operationPhase: "Succeeded",
      resources: [],
      history: []
    }
  });
  vi.spyOn(api, "getMonitoring").mockResolvedValue({
    status: "ok",
    uptimeSeconds: 120,
    prometheus: { status: "not_configured", connected: false, reason: "Scheduled for Phase 8" },
    process: {
      pid: 1001,
      nodeVersion: "v26.12.1",
      rssBytes: 64 * 1024 * 1024,
      heapUsedBytes: 24 * 1024 * 1024,
      heapTotalBytes: 32 * 1024 * 1024,
      externalBytes: 2 * 1024 * 1024,
      cpuUserMicros: 50000,
      cpuSystemMicros: 12000
    },
    host: {
      platform: "linux",
      arch: "x64",
      cpuCount: 8,
      loadAvg1m: 0.45,
      totalMemoryBytes: 16 * 1024 ** 3,
      freeMemoryBytes: 8 * 1024 ** 3
    },
    http: {
      totalRequests: 12,
      totalErrors: 0,
      errorRatePercent: 0,
      avgLatencyMs: 3.4,
      routeBreakdown: [{ route: "/api/v1/overview", requests: 12, errors: 0 }]
    }
  });
  vi.spyOn(api, "getMonitoringStatus").mockResolvedValue({
    status: "not_configured",
    connected: false,
    url: null,
    version: null,
    targetsSummary: { total: 0, up: 0, down: 0, unknown: 0 },
    alertsSummary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
    reason: "PROMETHEUS_URL is not configured."
  });
  vi.spyOn(api, "getMonitoringCluster").mockResolvedValue({
    status: "not_configured",
    connected: false,
    cluster: { cpuUtilizationPercent: null, memoryUtilizationPercent: null, memoryUsedBytes: null, memoryTotalBytes: null },
    nodes: { total: 0, ready: 0, items: [] },
    pods: { total: 0, ready: 0, running: 0, pending: 0, failed: 0, succeeded: 0, restartsTotal: 0 },
    deployments: { total: 0, healthy: 0, unavailableReplicas: 0, items: [] },
    alerts: { summary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 }, items: [] }
  });
  vi.spyOn(api, "getMonitoringMetrics").mockResolvedValue({
    status: "not_configured",
    connected: false,
    window: "1h",
    backend: {
      requestRatePerSec: null,
      errorRatePercent: null,
      error5xxRatePerSec: null,
      latencyP50Ms: null,
      latencyP95Ms: null,
      latencyP99Ms: null,
      activeRequests: null,
      rssBytes: null,
      heapUsedBytes: null,
      eventLoopLagP99Ms: null,
      processCpuCores: null
    },
    routes: [],
    series: []
  });
  vi.spyOn(api, "getMonitoringTargets").mockResolvedValue({
    status: "not_configured",
    connected: false,
    state: "active",
    summary: { total: 0, up: 0, down: 0, unknown: 0 },
    targets: []
  });
  vi.spyOn(api, "getMonitoringAlerts").mockResolvedValue({
    status: "not_configured",
    connected: false,
    summary: { total: 0, firing: 0, actionableFiring: 0, pending: 0 },
    alerts: [],
    ruleGroups: []
  });
  vi.spyOn(api, "getInfrastructure").mockResolvedValue({
    environment: "development",
    terraform: {
      status: "not_initialized",
      phase: 9,
      cliAvailable: false,
      version: null,
      configFilesCount: 0,
      stateFilesCount: 0,
      modules: [],
      planSummary: { status: "not_generated", resources: [] },
      message: "Scheduled for Phase 9"
    },
    localstack: { status: "not_configured", connected: false, services: {}, ecrSupported: false },
    aws: {
      status: "not_configured",
      connected: false,
      provisioningAllowed: false,
      stsCheckEnabled: false,
      region: null,
      credentialsPresent: false,
      message: "AWS unconfigured"
    },
    argocd: { status: "not_configured", phase: 10, serverUrl: null },
    resources: []
  });
  vi.spyOn(api, "getActivity").mockResolvedValue({
    storage: { status: "up", connected: true },
    items: []
  });
  vi.spyOn(api, "getIntegrations").mockResolvedValue({
    integrations: {
      database: { name: "PostgreSQL", status: "up", connected: true, message: "Connected to PostgreSQL" }
    }
  });

  Object.entries(overrides).forEach(([fn, impl]) => {
    vi.spyOn(api, fn).mockImplementation(impl);
  });
}

describe("NexOps Frontend Dashboard", () => {
  it("renders Overview with persisted records and navigates across all routes", async () => {
    mockStandardApi();
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("Platform Overview")).toBeInTheDocument();
    expect(screen.getByText("0.6.0")).toBeInTheDocument();
    expect(screen.getByText("PostgreSQL: Connected")).toBeInTheDocument();
    expect(screen.getByText("Service registered: cloudops-api")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "CI/CD Pipeline" }));
    expect(await screen.findByText("No Local Pipeline Executions Recorded")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Docker" }));
    expect(await screen.findByText("cloudops-postgres")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Kubernetes" }));
    expect(await screen.findByText("Cluster Status: Not Connected")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Argo CD" }));
    expect(await screen.findByText("Argo CD Status: Not Configured")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Monitoring" }));
    expect(await screen.findByText("Monitoring & Telemetry")).toBeInTheDocument();
    expect(screen.getByText("Node.js Process Memory (MB)")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Infrastructure" }));
    expect(await screen.findByText("No Infrastructure Resources Tracked")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Activity" }));
    expect(await screen.findByText("No Activity Events Recorded")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Settings" }));
    expect(await screen.findByText("Platform Settings & Diagnostics")).toBeInTheDocument();
  });

  it("submits a new service from the Overview form", async () => {
    mockStandardApi();
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    await screen.findByText("Platform Overview");
    await user.click(screen.getByRole("button", { name: /Register Service/i }));
    await user.type(screen.getByPlaceholderText(/service-name/i), "worker-api");
    await user.click(screen.getByRole("button", { name: /Save Service/i }));

    await waitFor(() => {
      expect(api.createService).toHaveBeenCalledWith({
        name: "worker-api",
        environment: "development",
        owner: "platform-team"
      });
    });
  });

  it("toggles between dark and light theme", async () => {
    mockStandardApi();
    const user = userEvent.setup();
    document.documentElement.classList.add("dark");

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    await screen.findByText("Platform Overview");
    await user.click(screen.getByRole("button", { name: /Switch to light theme/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    await user.click(screen.getByRole("button", { name: /Switch to dark theme/i }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("displays a loading state while API request is pending", async () => {
    mockStandardApi({
      getOverview: () => new Promise(() => {})
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByRole("status")).toHaveTextContent("Loading platform overview...");
    expect(await screen.findByText("API Connected")).toBeInTheDocument();
  });

  it("displays an error state and retries when API request fails", async () => {
    const overviewMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("PostgreSQL database is currently unavailable."))
      .mockResolvedValueOnce({
        storage: { status: "up", configured: true, connected: true },
        counts: { services: 0, deployments: 0, pipelineRuns: 0, infraResources: 0 },
        runtime: { uptimeSeconds: 10, httpRequestsTotal: 1 },
        recentDeployments: [],
        recentActivity: [],
        integrations: {}
      });

    mockStandardApi({ getOverview: overviewMock });
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("PostgreSQL database is currently unavailable.");

    await user.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText("Platform Overview")).toBeInTheDocument();
    });
    expect(overviewMock).toHaveBeenCalledTimes(2);
  });

  it("renders connected Kubernetes resources when cluster API is available", async () => {
    mockStandardApi({
      getKubernetes: async () => ({
        status: "connected",
        connected: true,
        namespace: "nexops",
        cluster: { gitVersion: "v1.33.0" },
        summary: { nodes: 1, namespaces: 4, pods: 3, deployments: 3, services: 3 },
        nodes: [
          {
            name: "nexops-local-control-plane",
            status: "ready",
            kubeletVersion: "v1.33.0",
            cpuCapacity: "8",
            memoryCapacity: "14Gi"
          }
        ],
        namespaces: [{ name: "nexops", status: "Active" }],
        deployments: [
          {
            name: "nexops-backend",
            replicas: 1,
            readyReplicas: 1,
            updatedReplicas: 1,
            availableReplicas: 1,
            status: "healthy"
          }
        ],
        pods: [
          {
            name: "nexops-backend-xyz",
            phase: "Running",
            ready: "1/1",
            restarts: 0,
            nodeName: "nexops-local-control-plane",
            podIP: "10.244.0.8",
            resources: [{ container: "backend", requests: { cpu: "100m", memory: "128Mi" } }]
          }
        ],
        services: [
          {
            name: "backend",
            type: "ClusterIP",
            clusterIP: "10.96.0.2",
            ports: [{ port: 4000, protocol: "TCP" }]
          }
        ]
      })
    });

    render(
      <MemoryRouter initialEntries={["/kubernetes"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("nexops-backend-xyz")).toBeInTheDocument();
    expect(screen.getAllByText("nexops-local-control-plane")).toHaveLength(2);
    expect(screen.getByText("K8s v1.33.0")).toBeInTheDocument();
  });

  it("renders connected Argo CD applications and detail resources", async () => {
    mockStandardApi({
      getArgoCdApplications: async () => ({
        status: "connected",
        connected: true,
        serverUrl: "https://argocd-server.argocd.svc.cluster.local",
        version: "v3.6.4+abcd123",
        summary: { total: 1, synced: 1, outOfSync: 0, healthy: 1, degraded: 0 },
        applications: [
          {
            name: "nexops-demo",
            project: "nexops-demo",
            syncStatus: "Synced",
            healthStatus: "Healthy",
            repoURL: "https://github.com/Rev0nix/nexops",
            targetRevision: "main",
            path: "gitops/demo-app",
            revision: "1234567abcdef",
            destination: {
              server: "https://kubernetes.default.svc",
              namespace: "nexops-gitops-demo"
            },
            lastSyncedAt: "2026-12-05T16:50:00Z",
            resourcesCount: 2,
            historyCount: 1
          }
        ]
      }),
      getArgoCdApplication: async (name) => ({
        status: "connected",
        connected: true,
        application: {
          name,
          project: "nexops-demo",
          syncStatus: "Synced",
          healthStatus: "Healthy",
          repoURL: "https://github.com/Rev0nix/nexops",
          targetRevision: "main",
          path: "gitops/demo-app",
          revision: "1234567abcdef",
          destination: {
            server: "https://kubernetes.default.svc",
            namespace: "nexops-gitops-demo"
          },
          automatedSync: true,
          pruneEnabled: true,
          selfHealEnabled: true,
          operationPhase: "Succeeded",
          resources: [
            {
              kind: "Deployment",
              namespace: "nexops-gitops-demo",
              name: "nexops-demo-web",
              status: "Synced",
              healthStatus: "Healthy"
            }
          ],
          history: [
            {
              id: 1,
              revision: "1234567abcdef",
              deployedAt: "2026-12-05T16:50:00Z"
            }
          ]
        }
      })
    });

    render(
      <MemoryRouter initialEntries={["/argocd"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("Application Details: nexops-demo")).toBeInTheDocument();
    expect(await screen.findByText("Deployment/nexops-demo-web")).toBeInTheDocument();
    expect(screen.getByText("v3.6.4")).toBeInTheDocument();
    expect(screen.getAllByText("nexops-gitops-demo").length).toBeGreaterThanOrEqual(1);
  });

  it("renders connected Prometheus cluster metrics, scrape targets, and alerts on Monitoring page", async () => {
    mockStandardApi({
      getMonitoringStatus: async () => ({
        status: "connected",
        connected: true,
        url: "http://kube-prometheus-stack-prometheus.monitoring.svc.cluster.local:9090",
        version: "3.16.0",
        targetsSummary: { total: 2, up: 2, down: 0, unknown: 0 },
        alertsSummary: { total: 1, firing: 1, actionableFiring: 0, pending: 0 }
      }),
      getMonitoringCluster: async () => ({
        status: "connected",
        connected: true,
        cluster: {
          cpuUtilizationPercent: 22.4,
          memoryUtilizationPercent: 48.5,
          memoryUsedBytes: 7 * 1024 ** 3,
          memoryTotalBytes: 14 * 1024 ** 3
        },
        nodes: {
          total: 1,
          ready: 1,
          items: [
            {
              node: "nexops-local-control-plane",
              ready: true,
              cpuPercent: 22.4,
              memoryPercent: 48.5,
              load1m: 0.85
            }
          ]
        },
        pods: { total: 24, ready: 24, running: 23, pending: 0, failed: 0, succeeded: 1, restartsTotal: 0 },
        deployments: {
          total: 1,
          healthy: 1,
          unavailableReplicas: 0,
          items: [{ namespace: "nexops", name: "nexops-backend", desired: 1, available: 1, unavailable: 0 }]
        },
        alerts: { summary: { total: 1, firing: 1, actionableFiring: 0, pending: 0 }, items: [] }
      }),
      getMonitoringMetrics: async () => ({
        status: "connected",
        connected: true,
        window: "1h",
        backend: {
          requestRatePerSec: 1.25,
          errorRatePercent: 0,
          error5xxRatePerSec: 0,
          latencyP50Ms: 3.2,
          latencyP95Ms: 11.4,
          latencyP99Ms: 19.8,
          activeRequests: 1,
          rssBytes: 72 * 1024 ** 2,
          heapUsedBytes: 30 * 1024 ** 2,
          eventLoopLagP99Ms: 1.5,
          processCpuCores: 0.01
        },
        routes: [{ method: "GET", route: "/health", statusCode: "200", ratePerSec: 0.2 }],
        series: [
          {
            timestamp: "2026-12-06T12:00:00.000Z",
            ts: 1765022400,
            requestRatePerSec: 1.25,
            errorRatePercent: 0,
            latencyP95Ms: 11.4
          }
        ]
      }),
      getMonitoringTargets: async () => ({
        status: "connected",
        connected: true,
        state: "active",
        summary: { total: 2, up: 2, down: 0, unknown: 0 },
        targets: [
          {
            job: "nexops-backend-metrics",
            instance: "10.244.0.15:9091",
            namespace: "nexops",
            health: "up",
            lastScrapeDurationMs: 7.4
          }
        ]
      }),
      getMonitoringAlerts: async () => ({
        status: "connected",
        connected: true,
        summary: { total: 1, firing: 1, actionableFiring: 0, pending: 0 },
        alerts: [
          {
            name: "Watchdog",
            state: "firing",
            severity: "none",
            namespace: "monitoring",
            summary: "Dead man switch",
            activeAt: "2026-12-06T10:00:00.000Z",
            isWatchdog: true
          }
        ],
        ruleGroups: [{ name: "nexops.backend.api", rulesCount: 2 }]
      })
    });

    render(
      <MemoryRouter initialEntries={["/monitoring"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("Prometheus v3.16.0")).toBeInTheDocument();
    expect(screen.getAllByText("22.4%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("48.5%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("24/24 Pods")).toBeInTheDocument();
    expect(screen.getByText("nexops-backend-metrics")).toBeInTheDocument();
    expect(screen.getByText("nexops-local-control-plane")).toBeInTheDocument();
    expect(screen.getAllByText("Watchdog").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Terraform modules, LocalStack status, sanitized plan summary, and AWS guardrails on Infrastructure page", async () => {
    mockStandardApi({
      getInfrastructure: async () => ({
        environment: "development",
        terraform: {
          status: "configured",
          phase: 9,
          cliAvailable: true,
          version: "1.17.3",
          configFilesCount: 24,
          stateFilesCount: 0,
          modules: [
            {
              name: "networking",
              present: true,
              status: "available",
              tfFilesCount: 3,
              localstackSupported: true,
              note: "Supported for LocalStack Community planning."
            },
            {
              name: "ecr",
              present: true,
              status: "available",
              tfFilesCount: 3,
              localstackSupported: false,
              note: "Validated offline in dev only; ECR is unsupported in LocalStack Community."
            },
            {
              name: "iam",
              present: true,
              status: "available",
              tfFilesCount: 3,
              localstackSupported: true,
              note: "Supported for LocalStack Community planning."
            },
            {
              name: "compute",
              present: true,
              status: "available",
              tfFilesCount: 3,
              localstackSupported: true,
              note: "Supported for LocalStack Community planning."
            }
          ],
          planSummary: {
            status: "available",
            environment: "localstack",
            target: "LocalStack Community",
            generatedAt: "2026-12-08T05:18:41Z",
            terraformVersion: "1.17.3",
            skippedModules: ["ecr"],
            counts: { add: 23, change: 0, destroy: 0, total: 23 },
            resources: [
              {
                address: "module.networking.aws_vpc.main",
                module: "networking",
                type: "aws_vpc",
                name: "main",
                actions: ["create"]
              }
            ]
          }
        },
        localstack: {
          status: "available",
          connected: true,
          version: "4.4.0",
          services: { ec2: "available", iam: "available", sts: "available" },
          ecrSupported: false
        },
        aws: {
          status: "not_configured",
          connected: false,
          provisioningAllowed: false,
          stsCheckEnabled: false,
          region: null
        },
        resources: [
          {
            id: "infra-1",
            resourceName: "nexops-ls-vpc",
            resourceType: "aws_vpc",
            provider: "terraform",
            environment: "development",
            region: "us-east-1",
            status: "planned"
          }
        ]
      })
    });

    render(
      <MemoryRouter initialEntries={["/infrastructure"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("Terraform v1.17.3")).toBeInTheDocument();
    expect(screen.getByText("v4.4.0")).toBeInTheDocument();
    expect(screen.getByText("+23")).toBeInTheDocument();
    expect(screen.getByText("module.networking.aws_vpc.main")).toBeInTheDocument();
    expect(screen.getByText("nexops-ls-vpc")).toBeInTheDocument();
    expect(screen.getByText("LocalStack Community ECR Limitation")).toBeInTheDocument();
    expect(screen.getAllByText("Not Provisioned").length).toBeGreaterThanOrEqual(1);
  });

  it("renders Docker Engine unavailable banner cleanly without containers", async () => {
    mockStandardApi({
      getDocker: async () => ({
        status: "unavailable",
        connected: false,
        reason: "Docker socket not found at /var/run/docker.sock.",
        engine: null,
        summary: {
          totalContainers: 0,
          runningContainers: 0,
          stoppedContainers: 0,
          totalImages: 0
        },
        containers: [],
        images: []
      })
    });

    render(
      <MemoryRouter initialEntries={["/docker"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("Docker Engine Unavailable")).toBeInTheDocument();
    expect(screen.getByText("No Containers Observed")).toBeInTheDocument();
  });

  it("renders persisted CI/CD pipeline runs and stages on Pipelines page", async () => {
    mockStandardApi({
      getPipelines: async () => ({
        githubActions: {
          status: "connected",
          connected: true,
          repo: "Rev0nix/nexops",
          runs: []
        },
        storage: { status: "up", connected: true },
        items: [
          {
            id: "run-1",
            pipelineName: "nexops-ci",
            branch: "main",
            commitSha: "635722e",
            status: "succeeded",
            triggerType: "pull_request",
            createdAt: "2026-12-08T05:00:00Z",
            stages: [
              { id: "st-1", stageName: "lint", stageOrder: 1, status: "succeeded", durationMs: 1200 },
              { id: "st-2", stageName: "trivy", stageOrder: 2, status: "succeeded", durationMs: 4100 }
            ]
          }
        ]
      })
    });

    render(
      <MemoryRouter initialEntries={["/pipelines"]}>
        <App />
      </MemoryRouter>
    );

    expect(await screen.findByText("nexops-ci")).toBeInTheDocument();
    expect(screen.getByText("No GitHub Actions Runs Found")).toBeInTheDocument();
    expect(screen.getByText("635722e")).toBeInTheDocument();
    expect(screen.getByText("lint")).toBeInTheDocument();
    expect(screen.getByText("trivy")).toBeInTheDocument();
  });

  it("renders live GitHub Actions runs on Pipelines page even when local DB runs are empty", async () => {
    mockStandardApi({
      getPipelines: async () => ({
        githubActions: {
          status: "connected",
          connected: true,
          repo: "Rev0nix/nexops",
          reason: null,
          runs: [
            {
              id: "48441476211",
              name: "NexOps CI",
              branch: "main",
              commitSha: "2212c48",
              status: "completed",
              conclusion: "success",
              createdAt: "2026-12-10T00:38:11Z",
              updatedAt: "2026-12-10T00:40:27Z",
              url: "https://github.com/Rev0nix/nexops/actions/runs/48441476211"
            }
          ]
        },
        storage: { status: "up", connected: true },
        items: []
      })
    });

    render(
      <MemoryRouter initialEntries={["/pipelines"]}>
        <App />
      </MemoryRouter>
    );

    const runLink = await screen.findByRole("link", { name: /NexOps CI/i });
    expect(runLink).toHaveAttribute(
      "href",
      "https://github.com/Rev0nix/nexops/actions/runs/48441476211"
    );
    expect(runLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("2212c48")).toBeInTheDocument();
    expect(screen.getByText("Completed")).toBeInTheDocument();
    expect(screen.getByText("Success")).toBeInTheDocument();
    expect(screen.getByText("No Local Pipeline Executions Recorded")).toBeInTheDocument();
  });

  it("rejects untrusted, non-HTTPS, malformed, and unexpected-path GitHub workflow URLs", async () => {
    mockStandardApi({
      getPipelines: async () => ({
        githubActions: {
          status: "connected",
          connected: true,
          repo: "Rev0nix/nexops",
          reason: null,
          runs: [
            {
              id: "1",
              name: "Valid Run",
              branch: "main",
              commitSha: "2212c48",
              status: "completed",
              conclusion: "success",
              createdAt: "2026-12-10T00:38:11Z",
              url: "https://github.com/Rev0nix/nexops/actions/runs/100"
            },
            {
              id: "2",
              name: "Insecure HTTP Run",
              branch: "main",
              commitSha: "2212c48",
              status: "completed",
              conclusion: "success",
              createdAt: "2026-12-10T00:38:11Z",
              url: "http://github.com/Rev0nix/nexops/actions/runs/101"
            },
            {
              id: "3",
              name: "External Host Run",
              branch: "main",
              commitSha: "2212c48",
              status: "completed",
              conclusion: "success",
              createdAt: "2026-12-10T00:38:11Z",
              url: "https://evil.example.com/Rev0nix/nexops/actions/runs/102"
            },
            {
              id: "4",
              name: "Malformed URL Run",
              branch: "main",
              commitSha: "2212c48",
              status: "completed",
              conclusion: "success",
              createdAt: "2026-12-10T00:38:11Z",
              url: "javascript:alert(1)"
            },
            {
              id: "5",
              name: "Unexpected Path Run",
              branch: "main",
              commitSha: "2212c48",
              status: "completed",
              conclusion: "success",
              createdAt: "2026-12-10T00:38:11Z",
              url: "https://github.com/Rev0nix/nexops/settings/secrets"
            },
            {
              id: "6",
              name: "Different Repo Run",
              branch: "main",
              commitSha: "2212c48",
              status: "completed",
              conclusion: "success",
              createdAt: "2026-12-10T00:38:11Z",
              url: "https://github.com/other-org/other-repo/actions/runs/103"
            }
          ]
        },
        storage: { status: "up", connected: true },
        items: []
      })
    });

    render(
      <MemoryRouter initialEntries={["/pipelines"]}>
        <App />
      </MemoryRouter>
    );

    const validLink = await screen.findByRole("link", { name: /Valid Run/i });
    expect(validLink).toHaveAttribute("href", "https://github.com/Rev0nix/nexops/actions/runs/100");
    expect(validLink).toHaveAttribute("rel", "noopener noreferrer");

    for (const rejectedLabel of [
      "Insecure HTTP Run",
      "External Host Run",
      "Malformed URL Run",
      "Unexpected Path Run",
      "Different Repo Run"
    ]) {
      expect(screen.getByText(rejectedLabel)).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: new RegExp(rejectedLabel, "i") })).not.toBeInTheDocument();
    }
  });

  it("distinguishes unavailable GitHub Actions integration and handles loading/error states on Pipelines page", async () => {
    const user = userEvent.setup();
    let attempt = 0;

    mockStandardApi({
      getPipelines: async () => {
        attempt += 1;
        if (attempt === 1) {
          throw new Error("Pipelines endpoint timeout");
        }
        return {
          githubActions: {
            status: "unavailable",
            connected: false,
            repo: "Rev0nix/nexops",
            reason: "GitHub API returned HTTP 403",
            runs: []
          },
          storage: { status: "up", connected: true },
          items: []
        };
      }
    });

    render(
      <MemoryRouter initialEntries={["/pipelines"]}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText("Loading CI/CD pipelines...")).toBeInTheDocument();
    expect(await screen.findByText("Pipelines endpoint timeout")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("GitHub Actions Unavailable")).toBeInTheDocument();
    expect(screen.getAllByText("GitHub API returned HTTP 403").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("No GitHub Actions Runs Found")).not.toBeInTheDocument();
    expect(screen.getByText("No Local Pipeline Executions Recorded")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /record pipeline run/i }));
    expect(screen.getByPlaceholderText("Pipeline name")).toHaveValue("nexops-ci");
  });
});
