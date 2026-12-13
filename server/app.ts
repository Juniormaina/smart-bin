import express, { type ErrorRequestHandler } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { DB } from './db';
import { loadUser } from './auth';
import { HttpError, Limiter } from './util';
import { authRoutes } from './routes/auth';
import { dataRoutes } from './routes/data';
import { collectionRoutes } from './routes/collections';
import { publicRoutes } from './routes/public';

export interface Ctx {
  db: DB;
  secureCookies: boolean;
  loginLimiter: Limiter;
  ipLoginLimiter: Limiter;
  publicReportLimiter: Limiter;
}

export interface AppOptions {
  /** Folder with the built frontend. When it exists, the server also serves the website. */
  staticDir?: string;
  secureCookies?: boolean;
  trustProxy?: boolean;
}

export function createApp(db: DB, options: AppOptions = {}) {
  const ctx: Ctx = {
    db,
    secureCookies: options.secureCookies ?? false,
    // Failed sign-ins only: 8 per person-and-address, 40 per address, per 15 minutes.
    loginLimiter: new Limiter(8, 15 * 60_000),
    ipLoginLimiter: new Limiter(40, 15 * 60_000),
    publicReportLimiter: new Limiter(5, 60 * 60_000),
  };

  const app = express();
  app.disable('x-powered-by');
  if (options.trustProxy) app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  // Photo uploads are large; everything else is small. The larger parser must come first.
  app.use('/api/collections/:id/complete', express.json({ limit: '10mb' }));
  app.use('/api', express.json({ limit: '100kb' }));

  /**
   * Cookies are SameSite=Lax already. This also refuses a write whose Origin header names another site, which covers
   * browsers and setups where that is not enough.
   */
  app.use('/api', (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (origin) {
      let host = '';
      try {
        host = new URL(origin).host;
      } catch { /* malformed origin is refused below */ }
      if (host !== req.headers.host) return next(new HttpError(403, 'Cross-site requests are not allowed.'));
    }
    next();
  });

  app.use('/api', loadUser(db));
  app.use('/api', publicRoutes(ctx), authRoutes(ctx), dataRoutes(ctx), collectionRoutes(ctx));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found.')));

  const staticDir = options.staticDir;
  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    const type = (err as { type?: string }).type;
    if (type === 'entity.too.large') return void res.status(413).json({ error: 'That request is too large.' });
    if (type === 'entity.parse.failed') return void res.status(400).json({ error: 'The request was not valid JSON.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  };
  app.use(onError);
  return app;
}
