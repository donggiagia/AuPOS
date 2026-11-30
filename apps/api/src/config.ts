import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import dotenv from 'dotenv';

// npm workspaces execute with apps/api as cwd; also read the repository root .env.
dotenv.config({ path: path.resolve(process.cwd(), '../../.env'), quiet: true });

export interface Config {
  databaseUrl: string;
  secret: string;
  port: number;
  origin: string;
  secureCookies: boolean;
  sessionHours: number;
  quoteHours: number;
  webDist: string;
}
export function loadConfig(): Config {
  const secret = process.env.APP_SECRET ?? '';
  if (secret.length < 32 || secret.startsWith('REPLACE_'))
    throw new Error('APP_SECRET must contain at least 32 characters. Run the setup script first.');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  const production = process.env.NODE_ENV === 'production';
  return {
    databaseUrl: process.env.DATABASE_URL,
    secret,
    port: Number(process.env.PORT ?? 3100),
    origin: process.env.APP_ORIGIN ?? 'http://localhost:3100',
    secureCookies:
      process.env.COOKIE_SECURE === 'true' || (production && process.env.COOKIE_SECURE !== 'false'),
    sessionHours: 168,
    quoteHours: 72,
    webDist: process.env.WEB_DIST ?? path.resolve(process.cwd(), '../web/dist'),
  };
}
