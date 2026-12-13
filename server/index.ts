import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './app';
import { openDb } from './db';

const dataDir = path.resolve(process.env.DATA_DIR ?? 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = openDb(path.join(dataDir, 'smart-bin.sqlite'));

const production = process.env.NODE_ENV === 'production';
const app = createApp(db, {
  staticDir: path.resolve('dist'),
  // Set SECURE_COOKIES=0 only for plain-http testing of a production build.
  secureCookies: production && process.env.SECURE_COOKIES !== '0',
  trustProxy: process.env.TRUST_PROXY === '1',
});

const port = Number(process.env.PORT ?? (production ? 3000 : 3001));
app.listen(port, () => console.log(`Smart Bin server on http://localhost:${port} (data in ${dataDir})`));
