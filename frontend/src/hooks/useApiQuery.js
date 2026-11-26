// =====================================================
// frontend/src/hooks/useApiQuery.js
// Loads data from the API for a page.
//   const { data, error, loading, reload } = useApiQuery(fetcher, { keepPrevious: true });
// "fetcher" is a function (signal) => promise. Keep its identity
// stable (module-level function or useCallback), otherwise the page
// would reload in a loop.
// keepPrevious: while a new request is running, "data" still holds the
// previous answer (useful for tabs and pagination).
// The request is cancelled when the page is left.
// =====================================================

import { useCallback, useEffect, useState } from "react";

export function useApiQuery(fetcher, { keepPrevious = false } = {}) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ fetcher: null, version: -1, data: null, error: null });

  useEffect(() => {
    const controller = new AbortController();

    fetcher(controller.signal)
      .then((data) => setResult({ fetcher, version, data, error: null }))
      .catch((error) => {
        if (error?.name === "AbortError") return; // page left: nothing to show
        setResult({ fetcher, version, data: null, error });
      });

    return () => controller.abort();
  }, [fetcher, version]);

  const sameRequest = result.fetcher === fetcher;
  // We are loading until the answer matches the current request
  const loading = !sameRequest || result.version !== version;
  const reload = useCallback(() => setVersion((current) => current + 1), []);

  return {
    data: sameRequest || keepPrevious ? result.data : null,
    error: loading ? null : result.error,
    loading,
    reload,
  };
}