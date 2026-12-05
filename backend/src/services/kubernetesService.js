import fs from "node:fs";
import https from "node:https";
import { config } from "../config/env.js";

const IN_CLUSTER_TOKEN_PATH = "/var/run/secrets/kubernetes.io/serviceaccount/token";
const IN_CLUSTER_CA_PATH = "/var/run/secrets/kubernetes.io/serviceaccount/ca.crt";
const IN_CLUSTER_NS_PATH = "/var/run/secrets/kubernetes.io/serviceaccount/namespace";

function createKubeHttpFetcher({ baseUrl, token, ca }) {
  const target = new URL(baseUrl);
  const agent = new https.Agent({
    ...(ca ? { ca } : {}),
    keepAlive: false
  });

  return function fetchKubeJson(requestPath, timeoutMs = 2500) {
    return new Promise((resolve, reject) => {
      const req = https.request(
        {
          hostname: target.hostname,
          port: target.port || 443,
          path: requestPath,
          method: "GET",
          agent,
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          }
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (chunk) => {
            body += chunk;
          });
          res.on("end", () => {
            if (res.statusCode === 403) {
              return resolve({ __forbidden: true });
            }
            if (res.statusCode >= 400) {
              return reject(
                new Error(`Kubernetes API ${requestPath} returned HTTP ${res.statusCode}`)
              );
            }
            try {
              resolve(JSON.parse(body));
            } catch (err) {
              reject(new Error(`Invalid JSON from Kubernetes API: ${err.message}`));
            }
          });
        }
      );

      req.setTimeout(timeoutMs, () => {
        req.destroy(new Error(`Kubernetes API request timed out (${requestPath})`));
      });
      req.on("error", reject);
      req.end();
    });
  };
}

function emptyKubeResponse({ mode, namespace, reason, status = "not_connected" }) {
  return {
    status,
    connected: false,
    mode,
    namespace,
    reason,
    cluster: null,
    summary: {
      nodes: 0,
      namespaces: 0,
      pods: 0,
      deployments: 0,
      services: 0
    },
    nodes: [],
    namespaces: [],
    pods: [],
    deployments: [],
    services: []
  };
}

function mapPod(pod) {
  const containerStatuses = pod.status?.containerStatuses || [];
  const totalContainers = pod.spec?.containers?.length || containerStatuses.length;
  const readyContainers = containerStatuses.filter((c) => c.ready).length;
  const restarts = containerStatuses.reduce(
    (sum, c) => sum + (c.restartCount || 0),
    0
  );

  const resources = (pod.spec?.containers || []).map((c) => ({
    container: c.name,
    requests: c.resources?.requests || null,
    limits: c.resources?.limits || null
  }));

  return {
    name: pod.metadata?.name || "",
    namespace: pod.metadata?.namespace || "",
    phase: pod.status?.phase || "Unknown",
    ready: `${readyContainers}/${totalContainers}`,
    allReady: totalContainers > 0 && readyContainers === totalContainers,
    restarts,
    nodeName: pod.spec?.nodeName || null,
    podIP: pod.status?.podIP || null,
    createdAt: pod.metadata?.creationTimestamp || null,
    resources
  };
}

function mapDeployment(dep) {
  const desired = dep.spec?.replicas ?? 0;
  const ready = dep.status?.readyReplicas ?? 0;
  return {
    name: dep.metadata?.name || "",
    namespace: dep.metadata?.namespace || "",
    replicas: desired,
    readyReplicas: ready,
    availableReplicas: dep.status?.availableReplicas ?? 0,
    updatedReplicas: dep.status?.updatedReplicas ?? 0,
    status: ready >= desired && desired > 0 ? "healthy" : "in_progress",
    createdAt: dep.metadata?.creationTimestamp || null
  };
}

function mapService(svc) {
  return {
    name: svc.metadata?.name || "",
    namespace: svc.metadata?.namespace || "",
    type: svc.spec?.type || "ClusterIP",
    clusterIP: svc.spec?.clusterIP || null,
    ports: (svc.spec?.ports || []).map((p) => ({
      name: p.name || null,
      port: p.port,
      targetPort: p.targetPort,
      nodePort: p.nodePort || null,
      protocol: p.protocol || "TCP"
    }))
  };
}

function mapNode(node) {
  const readyCond = (node.status?.conditions || []).find((c) => c.type === "Ready");
  const info = node.status?.nodeInfo || {};
  return {
    name: node.metadata?.name || "",
    status: readyCond?.status === "True" ? "ready" : "not_ready",
    kubeletVersion: info.kubeletVersion || null,
    osImage: info.osImage || null,
    architecture: info.architecture || null,
    cpuCapacity: node.status?.capacity?.cpu || null,
    memoryCapacity: node.status?.capacity?.memory || null
  };
}

export async function getKubernetesOverview(options = {}) {
  const enabled = options.enabled ?? config.KUBE_ENABLED;
  const inCluster =
    options.inCluster ?? fs.existsSync(IN_CLUSTER_TOKEN_PATH);

  const defaultNamespace =
    inCluster && fs.existsSync(IN_CLUSTER_NS_PATH)
      ? fs.readFileSync(IN_CLUSTER_NS_PATH, "utf8").trim()
      : config.KUBE_NAMESPACE;
  const namespace = options.namespace ?? defaultNamespace;

  if (!enabled && !inCluster && !options.fetcher) {
    return emptyKubeResponse({
      mode: "none",
      namespace,
      reason:
        "Kubernetes cluster integration is not connected (KUBE_ENABLED=false and not running inside a cluster)."
    });
  }

  let fetcher = options.fetcher;
  let mode = options.fetcher ? "custom" : inCluster ? "in-cluster" : "external";

  if (!fetcher) {
    if (inCluster && process.env.KUBERNETES_SERVICE_HOST) {
      const token = fs.readFileSync(IN_CLUSTER_TOKEN_PATH, "utf8").trim();
      const ca = fs.existsSync(IN_CLUSTER_CA_PATH)
        ? fs.readFileSync(IN_CLUSTER_CA_PATH)
        : undefined;
      const host = process.env.KUBERNETES_SERVICE_HOST;
      const port = process.env.KUBERNETES_SERVICE_PORT || "443";
      fetcher = createKubeHttpFetcher({
        baseUrl: `https://${host}:${port}`,
        token,
        ca
      });
    } else if (process.env.KUBE_API_URL && process.env.KUBE_TOKEN) {
      fetcher = createKubeHttpFetcher({
        baseUrl: process.env.KUBE_API_URL,
        token: process.env.KUBE_TOKEN
      });
    } else {
      return emptyKubeResponse({
        mode: "none",
        namespace,
        reason:
          "Kubernetes API credentials not available (no in-cluster ServiceAccount token or KUBE_API_URL/KUBE_TOKEN configured)."
      });
    }
  }

  try {
    const [versionData, nodesData, nsData, podsData, deploymentsData, servicesData] =
      await Promise.all([
        fetcher("/version"),
        fetcher("/api/v1/nodes"),
        fetcher("/api/v1/namespaces"),
        fetcher(`/api/v1/namespaces/${encodeURIComponent(namespace)}/pods`),
        fetcher(`/apis/apps/v1/namespaces/${encodeURIComponent(namespace)}/deployments`),
        fetcher(`/api/v1/namespaces/${encodeURIComponent(namespace)}/services`)
      ]);

    const nodes = nodesData?.__forbidden
      ? []
      : (nodesData?.items || []).map(mapNode);
    const namespaces = nsData?.__forbidden
      ? []
      : (nsData?.items || []).map((ns) => ({
          name: ns.metadata?.name || "",
          status: ns.status?.phase || "Active",
          createdAt: ns.metadata?.creationTimestamp || null
        }));
    const pods = (podsData?.items || []).map(mapPod);
    const deployments = (deploymentsData?.items || []).map(mapDeployment);
    const services = (servicesData?.items || []).map(mapService);

    return {
      status: "connected",
      connected: true,
      mode,
      namespace,
      reason: null,
      cluster: {
        gitVersion: versionData?.gitVersion || null,
        platform: versionData?.platform || null
      },
      summary: {
        nodes: nodes.length,
        namespaces: namespaces.length,
        pods: pods.length,
        deployments: deployments.length,
        services: services.length
      },
      nodes,
      namespaces,
      pods,
      deployments,
      services
    };
  } catch (err) {
    return emptyKubeResponse({
      mode,
      namespace,
      reason: `Unable to query Kubernetes API: ${err.message}`
    });
  }
}
