import fs from "node:fs";
import http from "node:http";
import { config } from "../config/env.js";

function queryDockerSocket(socketPath, requestPath, timeoutMs = 1500) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath,
        path: requestPath,
        method: "GET"
      },
      (res) => {
        let raw = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          raw += chunk;
        });
        res.on("end", () => {
          if (res.statusCode >= 400) {
            return reject(
              new Error(`Docker Engine returned HTTP ${res.statusCode}`)
            );
          }
          try {
            resolve(JSON.parse(raw));
          } catch (parseError) {
            reject(new Error(`Invalid JSON from Docker Engine: ${parseError.message}`));
          }
        });
      }
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error("Docker Engine request timed out"));
    });

    req.on("error", reject);
    req.end();
  });
}

export async function getDockerOverview(options = {}) {
  const enabled = options.enabled ?? config.DOCKER_ENABLED;
  const socketPath = options.socketPath ?? config.DOCKER_SOCKET_PATH;
  const fetcher = options.fetcher ?? queryDockerSocket;

  if (!enabled) {
    return {
      status: "disabled",
      connected: false,
      socketPath,
      reason: "Docker integration is disabled via DOCKER_ENABLED=false.",
      engine: null,
      summary: {
        totalContainers: 0,
        runningContainers: 0,
        stoppedContainers: 0,
        totalImages: 0
      },
      containers: [],
      images: []
    };
  }

  if (!socketPath || !fs.existsSync(socketPath)) {
    return {
      status: "unavailable",
      connected: false,
      socketPath: socketPath || null,
      reason: `Docker socket not found at ${socketPath || "(unset)"}.`,
      engine: null,
      summary: {
        totalContainers: 0,
        runningContainers: 0,
        stoppedContainers: 0,
        totalImages: 0
      },
      containers: [],
      images: []
    };
  }

  try {
    const [info, rawContainers, rawImages] = await Promise.all([
      fetcher(socketPath, "/info"),
      fetcher(socketPath, "/containers/json?all=1"),
      fetcher(socketPath, "/images/json")
    ]);

    const containers = (rawContainers || []).map((c) => {
      const healthMatch = (c.Status || "").match(/\((healthy|unhealthy|starting)\)/i);
      return {
        id: (c.Id || "").slice(0, 12),
        name: (c.Names?.[0] || "").replace(/^\//, ""),
        image: c.Image,
        state: c.State,
        status: c.Status,
        health: healthMatch ? healthMatch[1].toLowerCase() : "none",
        createdAt: c.Created ? new Date(c.Created * 1000).toISOString() : null,
        ports: (c.Ports || []).map((p) => ({
          privatePort: p.PrivatePort,
          publicPort: p.PublicPort || null,
          type: p.Type
        }))
      };
    });

    const images = (rawImages || []).map((img) => ({
      id: (img.Id || "").replace(/^sha256:/, "").slice(0, 12),
      tags: img.RepoTags || ["<none>:<none>"],
      sizeBytes: img.Size || 0,
      createdAt: img.Created ? new Date(img.Created * 1000).toISOString() : null
    }));

    const runningContainers = containers.filter((c) => c.state === "running").length;

    return {
      status: "connected",
      connected: true,
      socketPath,
      reason: null,
      engine: {
        serverVersion: info?.ServerVersion || null,
        operatingSystem: info?.OperatingSystem || null,
        architecture: info?.Architecture || null,
        containersTotal: info?.Containers ?? containers.length,
        containersRunning: info?.ContainersRunning ?? runningContainers
      },
      summary: {
        totalContainers: containers.length,
        runningContainers,
        stoppedContainers: containers.length - runningContainers,
        totalImages: images.length
      },
      containers,
      images
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      socketPath,
      reason: `Unable to query Docker Engine: ${err.message}`,
      engine: null,
      summary: {
        totalContainers: 0,
        runningContainers: 0,
        stoppedContainers: 0,
        totalImages: 0
      },
      containers: [],
      images: []
    };
  }
}
