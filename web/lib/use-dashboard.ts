import { useCallback, useEffect, useRef, useState } from 'react';
import { api, isWalkthrough, type Data } from './data';

// Keep each open view in sync with the database. User actions have priority
// over background reads, and an active review keeps its original change number.
export function useDashboard(paused: boolean, initialError: (message: string) => void) {
  const [data, setData] = useState<Data | null>(null);
  const revision = useRef(0);
  const reload = useCallback(async () => {
    const request = ++revision.current;
    const result = (await api('dashboard')) as Data;
    if (request === revision.current) setData(result);
    return result;
  }, []);

  useEffect(() => {
    reload().catch((error) => initialError(error.message));
  }, [reload, initialError]);

  useEffect(() => {
    if (isWalkthrough || !data || paused) return;
    let disposed = false;
    let reading = false;
    const check = async () => {
      if (document.hidden || reading || document.querySelector('dialog[open], [data-reviewing]')) return;
      reading = true;
      const request = revision.current;
      try {
        const next = (await api('dashboard')) as Data;
        if (disposed || request !== revision.current || document.querySelector('dialog[open], [data-reviewing]')) return;
        setData((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      } catch {
        // A build or a worker restart can briefly interrupt the API.
        // Keep the last good view. Explicit writes still report failures.
      } finally {
        reading = false;
      }
    };
    const timer = window.setInterval(check, 3000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [!!data, paused]);
  return { data, reload };
}
