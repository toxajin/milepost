import type { DriveRequest } from '../../api/src/demo/routes';
export async function requestPlan(route: DriveRequest, signal: AbortSignal) {
  const opts = { signal, cache: 'no-store', credentials: 'omit', redirect: 'error' } as const;
  const health = await fetch('/api/routes/status', opts);
  if (!health.ok || (await health.json()).available !== true)
    return Response.json({ status: 'disabled' });
  return fetch('/api/routes/compare', {
    ...opts,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Milepost-Check': 'route' },
    body: JSON.stringify(typeof route === 'string' ? { route } : route),
  });
}
export const isWalkthrough = false;
export async function api(path: string, body?: object, status?: (code: number) => void) {
  const res = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : { cache: 'no-store' },
  );
  const value = await res.json().catch(() => null);
  if (!res.ok || !value)
    throw new Error(value?.message || 'API unavailable. Check that Nest is running.');
  status?.(res.status);
  return value;
}
