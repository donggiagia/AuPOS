import pg from 'pg';
import type { Request, Response } from 'express';
import type { Auth } from './auth.js';
import type { Db } from './db.js';
interface Change {
  tenantId: string;
  branchId: string | null;
  type: string;
}
interface Subscriber {
  auth: Auth;
  branchId: string;
  res: Response;
  cleanup: () => void;
}
export class EventHub {
  private client: pg.Client | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private subscribers = new Set<Subscriber>();
  private stopped = false;
  constructor(
    private databaseUrl: string,
    private pool: Db
  ) {}
  async start() {
    if (this.stopped) return;
    const client = new pg.Client({
      connectionString: this.databaseUrl,
      connectionTimeoutMillis: 5000,
      application_name: 'pos-au-events',
    });
    this.client = client;
    client.on('notification', (msg) => {
      try {
        const event = JSON.parse(msg.payload ?? '') as Change;
        for (const s of this.subscribers)
          if (s.auth.user.tenantId === event.tenantId && (!event.branchId || s.branchId === event.branchId)) {
            if (Date.now() >= s.auth.expiresAt) {
              s.cleanup();
              s.res.end();
              continue;
            }
            if (s.res.writableLength > 65536) {
              s.cleanup();
              s.res.end();
              continue;
            }
            s.res.write(
              `event: change\ndata: ${JSON.stringify({ type: event.type, branchId: event.branchId })}\n\n`
            );
          }
      } catch {
        /* Ignore malformed/foreign payloads; clients also refresh periodically. */
      }
    });
    let disconnected = false;
    const reconnect = () => {
      if (disconnected || this.stopped) return;
      disconnected = true;
      client.end().catch(() => {});
      this.retry = setTimeout(() => {
        void this.start();
      }, 1500);
      this.retry.unref();
    };
    client.on('error', reconnect);
    client.on('end', reconnect);
    try {
      await client.connect();
      await client.query('LISTEN pos_changes');
    } catch (error) {
      console.error('Realtime listener unavailable; retry scheduled.', (error as Error).message);
      reconnect();
    }
  }
  subscribe(req: Request, res: Response, auth: Auth, branchId: string) {
    res
      .status(200)
      .set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
    res.flushHeaders();
    res.write(`event: ready\ndata: ${JSON.stringify({ branchId })}\n\n`);
    let closed = false,
      checking = false;
    const sub: Subscriber = { auth, branchId, res, cleanup: () => {} };
    const heartbeat = setInterval(async () => {
      if (closed || checking) return;
      checking = true;
      try {
        if (Date.now() >= auth.expiresAt) {
          sub.cleanup();
          res.end();
          return;
        }
        const valid = await this.pool.query(
          `SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id JOIN memberships m ON m.user_id=u.id
          WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active=true AND m.branch_id=$2`,
          [auth.sessionHash, branchId]
        );
        if (!valid.rowCount) {
          sub.cleanup();
          res.end();
          return;
        }
        res.write(': heartbeat\n\n');
      } catch {
        sub.cleanup();
        res.end();
      } finally {
        checking = false;
      }
    }, 15000);
    heartbeat.unref();
    sub.cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      this.subscribers.delete(sub);
    };
    this.subscribers.add(sub);
    res.on('close', sub.cleanup);
    req.on('error', sub.cleanup);
  }
  async stop() {
    this.stopped = true;
    if (this.retry) clearTimeout(this.retry);
    for (const s of this.subscribers) {
      s.cleanup();
      s.res.end();
    }
    await this.client?.end().catch(() => {});
  }
}
