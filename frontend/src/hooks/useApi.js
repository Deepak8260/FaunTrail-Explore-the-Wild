import { useEffect, useEffectEvent, useState } from 'react';

// Runs an async loader whenever `deps` change (or reload() is called) and exposes { data, error, loading, reload }.
// - Stale responses are ignored and in-flight requests are cancelled when inputs change or the component unmounts.
// - "loading" is derived (the stored result belongs to a different request), so it is correct on the very first render.
export function useApi(loader, deps) {
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: null });
  const key = JSON.stringify([deps, tick]);
  const load = useEffectEvent((signal) => loader(signal));

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ key, data, error: null }); },
      (error) => { if (!controller.signal.aborted && error?.code !== 'CANCELED') setResult({ key, data: null, error }); }
    );
    return () => controller.abort();
  }, [key]);

  const current = result.key === key;
  return {
    data: current ? result.data : null,
    error: current ? result.error : null,
    loading: !current,
    reload: () => setTick((t) => t + 1),
  };
}
