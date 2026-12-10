const REPO_SLUG_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SAFE_SEGMENT_RE = /^[A-Za-z0-9_.-]+$/;
const RUN_ID_RE = /^\d+$/;

/**
 * Validates a GitHub Actions workflow run URL and returns the normalized URL string
 * or null if it fails HTTPS, host, credentials, path, or configured-repo checks.
 */
export function getSafeGitHubWorkflowRunUrl(rawUrl, configuredRepo) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (parsed.hostname.toLowerCase() !== "github.com") return null;
  if (parsed.username || parsed.password) return null;

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length !== 5) return null;

  const [owner, repo, section, resource, runId] = segments;
  if (!SAFE_SEGMENT_RE.test(owner) || !SAFE_SEGMENT_RE.test(repo)) return null;
  if (section !== "actions" || resource !== "runs" || !RUN_ID_RE.test(runId)) {
    return null;
  }

  if (typeof configuredRepo === "string" && REPO_SLUG_RE.test(configuredRepo.trim())) {
    if (`${owner}/${repo}`.toLowerCase() !== configuredRepo.trim().toLowerCase()) {
      return null;
    }
  }

  return parsed.toString();
}
