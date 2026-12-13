import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { DB } from './db';
import type { Role } from '../src/types';
import { HttpError } from './util';

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

export const SESSION_DAYS = 7;
export const MIN_PASSWORD = 10;
const COOKIE = 'sid';

const scryptAsync = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key))));

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, keyHex] = stored.split(':');
  if (!saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

let dummy: Promise<string> | undefined;
/** Hash to compare against when the email is unknown, so a miss takes as long as a hit. */
export const dummyHash = (): Promise<string> => (dummy ??= hashPassword('not-a-real-password'));

export function passwordProblem(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) return `Use a password of at least ${MIN_PASSWORD} characters.`;
  if (password.length > 200) return 'That password is too long.';
  return null;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function createSession(db: DB, userId: number, now = Date.now()): { token: string; maxAgeSeconds: number } {
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, now + SESSION_DAYS * 86_400_000);
  return { token, maxAgeSeconds: SESSION_DAYS * 86_400 };
}

export function destroySession(db: DB, token: string): void {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(sha256(token));
}

export function destroyUserSessions(db: DB, userId: number): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export const sessionToken = (cookieHeader: string | undefined) => readCookie(cookieHeader, COOKIE);

export function cookieHeader(token: string, maxAgeSeconds: number, secure: boolean): string {
  return `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure ? '; Secure' : ''}`;
}

export const clearCookieHeader = (secure: boolean): string => `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;

/** Loads the signed-in user for the request, if the session is valid and the account is still active. */
export const loadUser =
  (db: DB): RequestHandler =>
  (req, _res, next) => {
    const token = sessionToken(req.headers.cookie);
    if (token) {
      const row = db
        .prepare(
          `SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
           WHERE s.id = ? AND s.expires_at > ? AND u.active = 1`,
        )
        .get(sha256(token), Date.now()) as unknown as SessionUser | undefined;
      if (row) req.user = { id: row.id, email: row.email, name: row.name, role: row.role };
    }
    next();
  };

/** Requires a signed-in user, and one of the given roles when any are listed. */
export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Sign in to continue.'));
    if (roles.length > 0 && !roles.includes(req.user.role)) return next(new HttpError(403, 'Your role cannot do that.'));
    next();
  };
