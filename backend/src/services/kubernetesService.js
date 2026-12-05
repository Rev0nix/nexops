import fs from "node:fs";
import { config } from "../config/env.js";

const IN_CLUSTER_TOKEN_PATH = "/var/run/secrets/kubernetes.io/serviceaccount/token";

export async function getKubernetesOverview(options = {}) {
  const enabled = options.enabled ?? config.KUBE_ENABLED;
  const namespace = options.namespace ?? config.KUBE_NAMESPACE;
  const inCluster = fs.existsSync(IN_CLUSTER_TOKEN_PATH);

  if (!enabled && !inCluster) {
    return {
      status: "not_connected",
      connected: false,
      mode: "none",
      namespace,
      reason:
        "Kubernetes cluster integration is not connected (KUBE_ENABLED=false and not running inside a cluster). Local kind deployment is scheduled for Phase 6.",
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

  return {
    status: "not_connected",
    connected: false,
    mode: inCluster ? "in-cluster" : "kubeconfig",
    namespace,
    reason:
      "Kubernetes API client adapter will be activated alongside kind manifests in Phase 6.",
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
