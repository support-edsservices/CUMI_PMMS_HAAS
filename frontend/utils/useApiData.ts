import { useEffect, useState } from "react";
import { apiFetch } from "@/utils/apiClient";

// The optimizer updates today's readings every 5 minutes
const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

async function fetchJson<T>(path: string): Promise<T> {
  const res = await apiFetch(path);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data.detail === "string" ? data.detail : "Failed to load data."
    );
  }
  return data;
}

/**
 * Loads a backend path, again whenever the path changes, and every 5 minutes.
 * Pass null while the inputs are incomplete.
 */
export function useApiData<T>(path: string | null) {
  // The path is kept with its answer, so data of another period is never shown
  const [loaded, setLoaded] = useState<{ path: string; data: T } | null>(null);
  const [failed, setFailed] = useState<{
    path: string;
    message: string;
  } | null>(null);

  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    if (!path) return;
    let isCurrent = true;

    const load = () => {
      fetchJson<T>(path)
        .then((data) => {
          if (!isCurrent) return;
          setLoaded({ path, data });
          setFailed(null);
        })
        .catch((err) => {
          if (!isCurrent) return;
          setFailed({
            path,
            message: err instanceof Error ? err.message : "Failed to load data.",
          });
        });
    };

    load();
    const timer = window.setInterval(load, REFRESH_INTERVAL_MS);
    return () => {
      isCurrent = false;
      window.clearInterval(timer);
    };
  }, [path, reloadCount]);

  const data = loaded && loaded.path === path ? loaded.data : null;
  const error = failed && failed.path === path ? failed.message : null;
  return {
    data,
    lastData: loaded?.data ?? null, // Still set while another path is loading
    error,
    isLoading: path !== null && data === null && error === null,
    reload: () => setReloadCount((n) => n + 1),
  };
}
