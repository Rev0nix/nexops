const DEFAULT_API_BASE_URL = "http://localhost:4000/api/v1";
const DEFAULT_TIMEOUT_MS = 8000;

export function getApiBaseUrl() {
  return (import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL).replace(/\/$/, "");
}

export function getServerOrigin() {
  const apiBase = getApiBaseUrl();
  return apiBase.replace(/\/api\/v1$/, "");
}

export class ApiError extends Error {
  constructor(message, { status = 0, code = "API_ERROR", details = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function requestJson(url, options = {}) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, validate, ...fetchOptions } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      throw new ApiError("Request cancelled", { code: "ABORTED" });
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers: {
        Accept: "application/json",
        ...(fetchOptions.body ? { "Content-Type": "application/json" } : {}),
        ...fetchOptions.headers
      },
      signal: controller.signal
    });

    const contentType = response.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");
    const payload = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      const apiErr = payload?.error;
      throw new ApiError(
        apiErr?.message || `Request failed with HTTP ${response.status}`,
        {
          status: response.status,
          code: apiErr?.code || `HTTP_${response.status}`,
          details: apiErr?.details || null
        }
      );
    }

    if (typeof validate === "function" && !validate(payload)) {
      throw new ApiError("Unexpected API response shape", {
        status: response.status,
        code: "INVALID_RESPONSE"
      });
    }

    return payload;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err?.name === "AbortError") {
      throw new ApiError("Request timed out or was cancelled", {
        code: "TIMEOUT"
      });
    }
    throw new ApiError(
      err?.message || "Unable to reach CloudOps backend API",
      { code: "NETWORK_ERROR" }
    );
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
