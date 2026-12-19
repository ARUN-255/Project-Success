import { useCallback, useEffect, useRef, useState } from "react";

export type QueryState<T> = {
  data: T | null;
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
};

export function useQuery<T>(
  fetcher: () => Promise<T>,
  deps: readonly unknown[],
  enabled = true
): QueryState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<Error | null>(null);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  const depsKey = JSON.stringify(deps);

  const run = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetcherRef.current();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Request failed"));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (depsKey.length >= 0) {
      void run();
    }
  }, [run, depsKey]);

  return { data, loading, error, refetch: run };
}
