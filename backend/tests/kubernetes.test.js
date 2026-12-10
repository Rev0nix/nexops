import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getKubernetesOverview } from "../src/services/kubernetesService.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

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
                type: "ClusterIP",
                clusterIP: "10.96.0.10",
                ports: [{ port: 4000, targetPort: 4000, protocol: "TCP" }]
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

  it("keeps backend internal (ClusterIP :4000) with restrictive NetworkPolicy in Helm and Kustomize manifests", () => {
    const helmValues = fs.readFileSync(path.join(REPO_ROOT, "helm/nexops/values.yaml"), "utf8");
    const helmNetPol = fs.readFileSync(
      path.join(REPO_ROOT, "helm/nexops/templates/networkpolicy.yaml"),
      "utf8"
    );
    const helmNginx = fs.readFileSync(
      path.join(REPO_ROOT, "helm/nexops/templates/nginx-configmap.yaml"),
      "utf8"
    );
    const k8sBackendSvc = fs.readFileSync(
      path.join(REPO_ROOT, "k8s/base/backend-service.yaml"),
      "utf8"
    );
    const k8sNetPol = fs.readFileSync(
      path.join(REPO_ROOT, "k8s/base/networkpolicy.yaml"),
      "utf8"
    );
    const kindConfig = fs.readFileSync(path.join(REPO_ROOT, "k8s/kind-config.yaml"), "utf8");

    expect(helmValues).toMatch(/backend:\s*\n[\s\S]*?type:\s*ClusterIP[\s\S]*?port:\s*4000/);
    expect(helmValues).toMatch(/metricsPort:\s*9091/);
    expect(helmValues).toMatch(/networkPolicy:\s*\n\s*enabled:\s*true/);
    expect(helmValues).toMatch(/frontend:\s*\n[\s\S]*?type:\s*NodePort[\s\S]*?nodePort:\s*30080/);
    expect(helmValues).not.toContain("30081");

    expect(k8sBackendSvc).toMatch(/type:\s*ClusterIP/);
    expect(k8sBackendSvc).toMatch(/port:\s*4000/);
    expect(k8sBackendSvc).not.toContain("30081");

    expect(kindConfig).toContain("30080");
    expect(kindConfig).not.toContain("30081");

    expect(helmNetPol).toContain("app.kubernetes.io/name: frontend");
    expect(helmNetPol).toContain("kubernetes.io/metadata.name: monitoring");
    expect(k8sNetPol).toContain("app.kubernetes.io/name: frontend");
    expect(k8sNetPol).toContain("kubernetes.io/metadata.name: monitoring");

    expect(helmNginx).toContain("location /api/");
    expect(helmNginx).toContain("location = /health");
    expect(helmNginx).toContain("location = /ready");
    expect(helmNginx).not.toContain("30081");
  });

  it("preserves security headers on /assets/ and deduplicates proxy headers in Compose and Helm Nginx configs", () => {
    const composeNginx = fs.readFileSync(path.join(REPO_ROOT, "frontend/nginx.conf"), "utf8");
    const helmNginx = fs.readFileSync(
      path.join(REPO_ROOT, "helm/nexops/templates/nginx-configmap.yaml"),
      "utf8"
    );

    for (const conf of [composeNginx, helmNginx]) {
      const assetsMatch = conf.match(/location \/assets\/ \{([\s\S]*?)\n\s*\}/);
      expect(assetsMatch).not.toBeNull();
      const assetsBlock = assetsMatch[1];

      expect(assetsBlock).toContain('Cache-Control "public, max-age=31536000, immutable" always');
      expect(assetsBlock).not.toContain("expires 1y");
      expect(assetsBlock).toContain('X-Frame-Options "SAMEORIGIN" always');
      expect(assetsBlock).toContain('X-Content-Type-Options "nosniff" always');
      expect(assetsBlock).toContain('Referrer-Policy "strict-origin-when-cross-origin" always');
      expect(assetsBlock).toContain("Permissions-Policy");
      expect(assetsBlock).toContain("Content-Security-Policy");

      for (const proxyLoc of ["location /api/", "location = /health", "location = /ready"]) {
        const proxyMatch = conf.match(new RegExp(`${proxyLoc} \\{([\\s\\S]*?)\\n\\s*\\}`));
        expect(proxyMatch).not.toBeNull();
        expect(proxyMatch[1]).toContain("proxy_hide_header Content-Security-Policy");
        expect(proxyMatch[1]).toContain("proxy_hide_header Referrer-Policy");
        expect(proxyMatch[1]).toContain("proxy_hide_header X-Content-Type-Options");
        expect(proxyMatch[1]).toContain("proxy_hide_header X-Frame-Options");
      }
    }
  });
});
