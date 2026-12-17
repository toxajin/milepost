import { requestPlan } from './data';
import type { DriveRequest } from '../../api/src/demo/routes';
export type Estimate =
  | { status: 'ok'; km: number; minutes: number; whole: number }
  | { status: 'loading' | 'limit' | 'unavailable' | 'disabled' };

export async function drive(route: DriveRequest, signal: AbortSignal): Promise<Estimate> {
  try {
    const res = await requestPlan(route, signal);
    if (res.status === 429) return { status: 'limit' };
    const result = await res.json();
    if (res.ok && result.status === 'disabled') return { status: 'disabled' };
    if (
      !res.ok ||
      result.status !== 'ok' ||
      !Number.isSafeInteger(result.metres) ||
      result.metres < 1 ||
      result.metres > 1000000 ||
      !Number.isSafeInteger(result.minutes) ||
      result.minutes < 1
    )
      throw Error();
    return {
      status: 'ok',
      km: result.metres / 1000,
      minutes: result.minutes,
      whole: Math.max(1, Math.round(result.metres / 1000)),
    };
  } catch {
    return { status: 'unavailable' };
  }
}
