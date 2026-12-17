import { useEffect, useState } from 'react';
import { type Feed, fallback, readTraffic, type WindowName } from './traffic';

type Result = { data?: Feed; error?: boolean; loading?: boolean };
export function useTraffic(active: boolean) {
  const [period, setPeriod] = useState<WindowName>('trip');
  const [store, setStore] = useState<Partial<Record<WindowName, Result>>>({ trip: {}, latest: {} });
  const [attempt, setAttempt] = useState(0);
  const [radius, setRadius] = useState(1);
  const [selected, select] = useState('');
  function refresh() {
    setAttempt((n) => n + 1);
  }
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    let ignore = false;
    const timer = window.setTimeout(() => controller.abort(), 7500);
    const update = (value: Result) =>
      setStore((old) => ({
        trip: old.trip,
        latest: old.latest,
        [period]: { ...old[period], ...value },
      }));
    update({ loading: true, error: false });
    readTraffic(period, controller.signal)
      .then((data) => {
        if (!ignore) update({ data, loading: false });
      })
      .catch(() => {
        if (!ignore) update({ loading: false, error: true });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      ignore = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [active, period, attempt]);
  const { data, error, loading } = store[period] ?? {};
  const feed = data ?? (period === 'trip' && error ? fallback : undefined);
  const reports = (feed?.reports ?? []).filter((report) => radius === 0 || report.km <= radius);
  return {
    radius,
    setRadius,
    period,
    refresh,
    setPeriod,
    select,
    loading,
    error,
    reports,
    feed,
    chosen: reports.find((r) => r.key === selected) ?? reports[0],
  };
}
export type TrafficState = ReturnType<typeof useTraffic>;
