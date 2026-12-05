import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../api/endpoints.js";

const ApiStatusContext = createContext({
  health: null,
  ready: null,
  status: "checking",
  refreshTick: 0,
  triggerRefresh: () => {}
});

export function ApiStatusProvider({ children }) {
  const [health, setHealth] = useState(null);
  const [ready, setReady] = useState(null);
  const [status, setStatus] = useState("checking");
  const [refreshTick, setRefreshTick] = useState(0);

  const checkHealth = useCallback(async (signal) => {
    try {
      const h = await api.getHealth({ signal });
      if (signal?.aborted) return;
      setHealth(h);

      try {
        const r = await api.getReady({ signal });
        if (!signal?.aborted) {
          setReady(r);
          setStatus("connected");
        }
      } catch (readyErr) {
        if (!signal?.aborted) {
          setReady({
            status: "not_ready",
            mode: "postgresql",
            checks: {
              api: { status: "up", connected: true },
              database: {
                status: "unavailable",
                connected: false,
                message: readyErr?.message
              }
            }
          });
          setStatus(readyErr?.status === 503 ? "degraded" : "connected");
        }
      }
    } catch {
      if (!signal?.aborted) {
        setStatus("disconnected");
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    checkHealth(controller.signal);
    return () => controller.abort();
  }, [checkHealth, refreshTick]);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  return (
    <ApiStatusContext.Provider
      value={{ health, ready, status, refreshTick, triggerRefresh }}
    >
      {children}
    </ApiStatusContext.Provider>
  );
}

export function useApiStatus() {
  return useContext(ApiStatusContext);
}
