import { useEffect, useState } from 'react';

/** Isolated loading/error state: a slower card never holds up its siblings. */
export function useDashboardResource<T>(load: () => Promise<T>, fallback: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    load().then((value) => {
      if (active) setData(value);
    }).catch((e) => {
      if (active) setError(e.response?.data?.message || fallback);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [load, fallback, attempt]);

  return { data, loading, error, retry: () => setAttempt((n) => n + 1) };
}
