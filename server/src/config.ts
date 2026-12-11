// Server configuration from environment variables (see docs/SPEC.md "Environment variables").
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Config {
  port: number;
  host: string;
  botToken: string | null;
  webappUrl: string | null;
  /** may be filled later from getMe when BOT_TOKEN is set */
  botUsername: string | null;
  appShortName: string | null;
  sessionSecret: string;
  databasePath: string;
  devAuth: boolean;
  webhookUrl: string | null;
  staticDir: string;
  version: string;
}

const here = path.dirname(fileURLToPath(import.meta.url));
/** server package root (…/server) */
export const SERVER_ROOT = path.resolve(here, '..');
export const REPO_ROOT = path.resolve(SERVER_ROOT, '..');

function str(v: string | undefined): string | null {
  const t = v?.trim();
  return t ? t : null;
}

function readVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(SERVER_ROOT, 'package.json'), 'utf8')) as { version?: string };
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const botToken = str(env.BOT_TOKEN);
  const port = parseInt(env.PORT ?? '', 10);
  const sessionSecret =
    str(env.SESSION_SECRET) ??
    (botToken
      ? crypto.createHmac('sha256', 'shohmat-session').update(botToken).digest('hex')
      : crypto.randomBytes(32).toString('hex'));
  let webappUrl = str(env.WEBAPP_URL);
  if (webappUrl) webappUrl = webappUrl.replace(/\/+$/, '');
  return {
    port: Number.isFinite(port) && port >= 0 ? port : 8080,
    host: str(env.HOST) ?? '0.0.0.0',
    botToken,
    webappUrl,
    botUsername: str(env.BOT_USERNAME)?.replace(/^@/, '') ?? null,
    appShortName: str(env.APP_SHORT_NAME),
    sessionSecret,
    databasePath: str(env.DATABASE_PATH) ?? './data/shohmat.db',
    devAuth: env.DEV_AUTH === '1' || env.DEV_AUTH === 'true',
    webhookUrl: str(env.WEBHOOK_URL)?.replace(/\/+$/, '') ?? null,
    staticDir: path.resolve(SERVER_ROOT, str(env.STATIC_DIR) ?? '../web/dist'),
    version: readVersion(),
  };
}

/** Share link for a deep-link payload (c_<id>, g_<id>, u_<id>). */
export function shareLink(cfg: Pick<Config, 'botUsername' | 'appShortName' | 'webappUrl'>, payload: string): string | null {
  if (cfg.botUsername) {
    if (cfg.appShortName) return `https://t.me/${cfg.botUsername}/${cfg.appShortName}?startapp=${payload}`;
    return `https://t.me/${cfg.botUsername}?start=${payload}`;
  }
  if (cfg.webappUrl) return `${cfg.webappUrl}/#/start/${payload}`;
  return null;
}
