import type { NextFunction, Request, RequestHandler, Response } from 'express';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const bad = (message: string) => new HttpError(400, message);

/** Wraps an async handler so a thrown error reaches the error middleware. */
export const ah =
  (fn: (req: Request, res: Response, next: NextFunction) => unknown | Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

/** Removes control characters (keeping newlines) so stored text is safe to show and export. */
// eslint-disable-next-line no-control-regex
export const cleanText = (s: string): string => s.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();

export function str(v: unknown, name: string, max = 200, min = 1): string {
  if (typeof v !== 'string') throw bad(`${name} is required.`);
  const s = cleanText(v);
  if (s.length < min) throw bad(`${name} is required.`);
  if (s.length > max) throw bad(`${name} is too long (most ${max} characters).`);
  return s;
}

export function optStr(v: unknown, name: string, max = 500): string {
  if (v === undefined || v === null || v === '') return '';
  return str(v, name, max, 0);
}

export function num(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw bad(`${name} must be a number between ${min} and ${max}.`);
  return v;
}

export function oneOf<T extends string>(v: unknown, name: string, list: readonly T[]): T {
  if (typeof v !== 'string' || !(list as readonly string[]).includes(v)) throw bad(`${name} must be one of: ${list.join(', ')}.`);
  return v as T;
}

export const isEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 254;

export function isoDate(v: unknown, name: string): string {
  if (typeof v !== 'string' || Number.isNaN(new Date(v).getTime())) throw bad(`${name} must be a date.`);
  return new Date(v).toISOString();
}

/** Sliding-window limiter kept in memory. Good enough for one server process. */
export class Limiter {
  private hits = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}

  /** Returns true when the action is allowed, and counts it. */
  take(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.prune(now);
    return true;
  }

  /** Counts without recording, for "only failures count" limits. */
  blocked(key: string, now = Date.now()): boolean {
    return (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs).length >= this.max;
  }

  reset(key: string): void {
    this.hits.delete(key);
  }

  private prune(now: number): void {
    for (const [k, v] of this.hits) if (v.every((t) => now - t >= this.windowMs)) this.hits.delete(k);
  }
}
