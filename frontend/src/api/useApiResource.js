import { useCallback, useEffect, useState } from "react";
import { useApiStatus } from "../context/ApiStatusContext.jsx";

export function useApiResource(fetcher, deps = []) {
  const { refreshTick } = useApiStatus();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetcher({ signal });
        if (!signal?.aborted) {
          setData(result);
        }
      } catch (err) {
        if (!signal?.aborted && err?.code !== "ABORTED") {
          setError(err);
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, refreshTick]);

  const reload = useCallback(() => {
    const controller = new AbortController();
    load(controller.signal);
  }, [load]);

  return { data, loading, error, reload };
}
