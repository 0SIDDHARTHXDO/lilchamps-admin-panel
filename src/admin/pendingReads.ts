import type { Client, Method } from './common';
import type { Session } from '../shared/model';

// Join concurrent reads only. Drop both success and failure on settlement; a
// revisit, retry, or another signed-in identity must always contact the server.
export function pendingReads() {
  const pending = new Map<string, Promise<unknown>>();
  return {
    get<T>(key: string, fetch: () => Promise<T>): Promise<T> {
      const existing = pending.get(key);
      if (existing) return existing as Promise<T>;
      const result = fetch().finally(() => {
        if (pending.get(key) === result) pending.delete(key);
      });
      pending.set(key, result);
      return result;
    },
    clear() { pending.clear(); }
  };
}

type Access = { desk: number; session: Session | null };
export function deskClient(desk: number, current: () => Access, reads: ReturnType<typeof pendingReads>,
  request: <T>(path: string, method: Method, data: unknown, csrf: string, blob?: boolean) => Promise<T>,
  onError: (error: unknown) => void): Client {
  return async <T,>(path: string, method: Method = 'GET', data?: unknown, blob?: boolean) => {
    const scope = current();
    if (!scope.session || scope.desk !== desk) throw Error('This staff session has ended.');
    const csrf = scope.session.csrf;
    const send = () => request<T>(path, method, data, csrf, blob);
    if (method !== 'GET') reads.clear();
    try {
      const result = method === 'GET' && !blob ? await reads.get(path, send) : await send();
      if (scope !== current()) throw Error('This staff session has changed.');
      return result;
    } catch (e) {
      if (scope === current()) onError(e);
      throw e;
    } finally {
      if (scope === current() && method !== 'GET') reads.clear();
    }
  };
}
