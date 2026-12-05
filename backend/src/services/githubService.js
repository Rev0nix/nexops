import { config } from "../config/env.js";

export async function fetchGitHubPipelineRuns(options = {}) {
  const repo = options.repo ?? config.GITHUB_REPO;
  const token = options.token ?? config.GITHUB_TOKEN;

  if (!repo) {
    return {
      status: "not_configured",
      connected: false,
      repo: null,
      reason: "GITHUB_REPO is not set.",
      runs: []
    };
  }

  if (config.NODE_ENV === "test" && !options.allowInTest) {
    return {
      status: "unavailable",
      connected: false,
      repo,
      reason: "External GitHub API polling is skipped in test mode.",
      runs: []
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "cloudops-platform-backend"
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(
      `https://api.github.com/repos/${repo}/actions/runs?per_page=10`,
      { headers, signal: controller.signal }
    );
    clearTimeout(timer);

    if (!res.ok) {
      return {
        status: "unavailable",
        connected: false,
        repo,
        reason:
          res.status === 404
            ? `Repository ${repo} is not yet published or accessible on GitHub.`
            : `GitHub API returned HTTP ${res.status}`,
        runs: []
      };
    }

    const data = await res.json();
    const runs = (data.workflow_runs || []).map((run) => ({
      id: String(run.id),
      name: run.name,
      branch: run.head_branch,
      commitSha: (run.head_sha || "").slice(0, 7),
      status: run.status,
      conclusion: run.conclusion,
      createdAt: run.created_at,
      updatedAt: run.updated_at,
      url: run.html_url
    }));

    return {
      status: "connected",
      connected: true,
      repo,
      reason: null,
      runs
    };
  } catch (err) {
    return {
      status: "unavailable",
      connected: false,
      repo,
      reason: `GitHub API request failed: ${err.message}`,
      runs: []
    };
  }
}
