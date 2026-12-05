import { describe, expect, it } from "vitest";
import { getKubernetesOverview } from "../src/services/kubernetesService.js";

describe("Kubernetes Service Adapter", () => {
  it("returns not_connected when disabled and outside cluster", async () => {
    const res = await getKubernetesOverview({
      enabled: false,
      inCluster: false,
      namespace: "nexops"
    });
    expect(res.status).toBe("not_connected");
    expect(res.connected).toBe(false);
    expect(res.pods).toEqual([]);
  });

  it("maps live cluster nodes, namespaces, pods, deployments, and services", async () => {
    const mockFetcher = async (path) => {
      if (path === "/version") {
        return { gitVersion: "v1.33.0", platform: "linux/amd64" };
      }
      if (path === "/api/v1/nodes") {
        return {
          items: [
            {
              metadata: { name: "nexops-local-control-plane" },
              status: {
                conditions: [{ type: "Ready", status: "True" }],
                nodeInfo: { kubeletVersion: "v1.33.0", osImage: "Debian", architecture: "amd64" },
                capacity: { cpu: "8", memory: "14Gi" }
              }
            }
          ]
        };
      }
      if (path === "/api/v1/namespaces") {
        return {
          items: [{ metadata: { name: "nexops" }, status: { phase: "Active" } }]
        };
      }
      if (path.endsWith("/pods")) {
        return {
          items: [
            {
              metadata: { name: "nexops-backend-1", namespace: "nexops" },
              spec: {
                nodeName: "nexops-local-control-plane",
                containers: [{ name: "backend", resources: { requests: { cpu: "100m" } } }]
              },
              status: {
                phase: "Running",
                podIP: "10.244.0.5",
                containerStatuses: [{ ready: true, restartCount: 1 }]
              }
            }
          ]
        };
      }
      if (path.endsWith("/deployments")) {
        return {
          items: [
            {
              metadata: { name: "nexops-backend", namespace: "nexops" },
              spec: { replicas: 1 },
              status: { readyReplicas: 1, availableReplicas: 1, updatedReplicas: 1 }
            }
          ]
        };
      }
      if (path.endsWith("/services")) {
        return {
          items: [
            {
              metadata: { name: "backend", namespace: "nexops" },
              spec: {
                type: "NodePort",
                clusterIP: "10.96.0.10",
                ports: [{ port: 4000, targetPort: 4000, nodePort: 30081, protocol: "TCP" }]
              }
            }
          ]
        };
      }
      return { items: [] };
    };

    const res = await getKubernetesOverview({
      enabled: true,
      namespace: "nexops",
      fetcher: mockFetcher
    });

    expect(res.status).toBe("connected");
    expect(res.connected).toBe(true);
    expect(res.cluster.gitVersion).toBe("v1.33.0");
    expect(res.summary).toEqual({
      nodes: 1,
      namespaces: 1,
      pods: 1,
      deployments: 1,
      services: 1
    });
    expect(res.pods[0]).toMatchObject({
      name: "nexops-backend-1",
      ready: "1/1",
      allReady: true,
      restarts: 1
    });
    expect(res.deployments[0].status).toBe("healthy");
  });

  it("returns not_connected cleanly when Kubernetes API throws", async () => {
    const res = await getKubernetesOverview({
      enabled: true,
      namespace: "nexops",
      fetcher: async () => {
        throw new Error("ECONNREFUSED");
      }
    });
    expect(res.status).toBe("not_connected");
    expect(res.connected).toBe(false);
    expect(res.reason).toContain("ECONNREFUSED");
  });
});
